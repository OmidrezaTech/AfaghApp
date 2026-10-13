"""تنظیمات کلان سیستم — بخش عمومی (کمیسیون، عنوان سایت) و بخش مدیر (ویرایش)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_admin, require_permission
from app.database import get_db
from app.models.settings import SystemSetting
from app.services.sms import (
    DEFAULT_OTP_PATTERN,
    DEFAULT_PATTERN_TITLE,
    _generate_otp,
    _get_setting,
    _on_off,
    otp_mode,
    pattern_body_id,
    render_otp_text,
)

router = APIRouter(prefix="/api/settings", tags=["settings"])

# تنظیماتی که مقدارشان هرگز نباید به مرورگر برگردد
SENSITIVE_SETTINGS = {
    "melipayamak_password",
    "melipayamak_api_key",
    "jwt_secret",
    "api_key",
    "password",
}


@router.get("")
async def public_settings(db: AsyncSession = Depends(get_db)):
    rows = (
        (await db.execute(select(SystemSetting).where(SystemSetting.is_public == True)))  # noqa: E712
        .scalars()
        .all()
    )
    return {r.key: {"value": r.value, "label": r.label} for r in rows}


@router.get("/all")
async def all_settings(
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """همه تنظیمات (شامل خصوصی) — فقط مدیر.

    مقادیر حساس (رمزها) هرگز به مرورگر برنمی‌گردد؛ فقط اینکه پر شده‌اند یا نه.
    """
    rows = (await db.execute(select(SystemSetting))).scalars().all()
    result: dict[str, dict] = {}
    for r in rows:
        secret = SENSITIVE_SETTINGS.intersection({r.key.lower()})
        result[r.key] = {
            "value": "" if secret else r.value,
            "label": r.label,
            "isPublic": r.is_public,
            "hasValue": bool(r.value),
            "isSecret": bool(secret),
        }
    return result


class UpdateSetting(BaseModel):
    key: str
    value: str


class TestSmsIn(BaseModel):
    """درخواست ارسال پیامک آزمایشی."""

    phone: str
    mode: str = "text"  # text | otp


@router.post("")
async def update_setting(
    body: UpdateSetting,
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """ذخیره تنظیم.

    اگر مقدار ارسالی خالی باشد ولی تنظیم حساس از قبل مقدار داشته باشد، مقدار
    قبلی حفظ می‌شود — تا پنل با رمزِ نمایش‌داده‌نشده، رمز واقعی را پاک نکند.
    """
    row = await db.scalar(select(SystemSetting).where(SystemSetting.key == body.key))
    if body.key.lower() in SENSITIVE_SETTINGS and not body.value.strip():
        if row is not None and row.value:
            return {"ok": True, "kept": True}
    if row is None:
        row = SystemSetting(key=body.key, value=body.value)
        db.add(row)
    else:
        row.value = body.value
    await db.commit()
    return {"ok": True}


@router.get("/sms/melipayamak/status")
async def melipayamak_status(
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """وضعیت فعلی سرویس ملی پیامک (برای پنل مدیریت)."""
    enabled = _on_off(await _get_setting(db, "melipayamak_enabled"))
    return {
        "enabled": enabled,
        "user": bool(await _get_setting(db, "melipayamak_user")),
        "sender": bool(await _get_setting(db, "melipayamak_sender")),
        "hasPassword": bool(await _get_setting(db, "melipayamak_password")),
        "hasApiKey": bool(await _get_setting(db, "melipayamak_api_key")),
        "otpMode": await otp_mode(db),
        "otpPattern": (await _get_setting(db, "sms_otp_pattern"))
        or DEFAULT_OTP_PATTERN,
        "patternBodyId": await pattern_body_id(db),
        "patternTitle": (await _get_setting(db, "melipayamak_pattern_title"))
        or DEFAULT_PATTERN_TITLE,
    }


@router.post("/sms/melipayamak/test")
async def melipayamak_test(
    body: TestSmsIn,
    admin=Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """ارسال پیامک آزمایشی — فقط ادمین.

    برای تست، لازم نیست سرویس از قبل «فعال» باشد (وگرنه برای اولین بار
    نمی‌شد تست کرد)، ولی تنظیمات باید کامل باشد تا دقیقاً همان مسیری که در
    عمل استفاده می‌شود آزمایش شود.

    mode: text (متن آزاد) | otp (متد اختصاصی) | pattern (وب‌سرویس خدماتی/الگو)
    """
    from app.services.sms import (
        _melipayamak_config,
        _meli_config_error,
        otp_mode,
        pattern_body_id,
        send_melipayamak,
        send_melipayamak_otp,
        send_melipayamak_pattern,
    )

    target = (body.phone or "").strip().replace(" ", "").replace("-", "")
    if not target.startswith("09") or len(target) != 11 or not target.isdigit():
        raise HTTPException(400, "شماره موبایل معتبر نیست")

    cfg = await _melipayamak_config(db)
    mode = body.mode if body.mode in ("text", "otp", "pattern") else await otp_mode(db)
    # الگوی خدماتی شماره فرستنده نمی‌خواهد (از خط خدماتی اشتراکی می‌رود)
    problem = _meli_config_error(cfg, need_sender=(mode != "pattern"))
    if problem:
        raise HTTPException(400, f"تنظیمات کامل نیست: {problem}")

    code = _generate_otp()
    if mode == "pattern":
        ok, msg = await send_melipayamak_pattern(db, target, [code])
    elif mode == "otp":
        ok, msg = await send_melipayamak_otp(db, target, code)
    else:
        ok, msg = await send_melipayamak(db, target, await render_otp_text(db, code))
    if not ok:
        raise HTTPException(400, f"ارسال نشد: {msg}")
    return {
        "ok": True,
        "mode": mode,
        "bodyId": (await pattern_body_id(db)) if mode == "pattern" else None,
    }


@router.get("/sms/melipayamak/otp-preview")
async def melipayamak_otp_preview(
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """پیش‌نمایش متن پیامک کد ورود با پترن فعلی."""
    from app.services.sms import render_otp_text

    return {"text": await render_otp_text(db, "12345")}


@router.get("/sms/melipayamak/credit")
async def melipayamak_credit(
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """موجودی حساب پیامک."""
    from app.services.sms import check_connection

    return await check_connection(db)


@router.get("/sms/melipayamak/numbers")
async def melipayamak_numbers(
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """شماره‌های مجاز کاربر — کمک به انتخاب شماره فرستنده."""
    from app.services.sms import list_sender_numbers

    return await list_sender_numbers(db)
