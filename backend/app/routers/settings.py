"""تنظیمات کلان سیستم — بخش عمومی (کمیسیون، عنوان سایت) و بخش مدیر (ویرایش)."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission
from app.database import get_db
from app.models.settings import SystemSetting
from app.services.sms import (
    DEFAULT_JOB_ALERT_END_TIME,
    DEFAULT_JOB_ALERT_START_TIME,
    _generate_otp,
    _get_setting,
    _on_off,
    debug_otp_mode,
    disable_debug_otp_mode,
    enable_debug_otp_mode,
    new_jobs_pattern_body_id,
    pattern_body_id,
)

router = APIRouter(prefix="/api/settings", tags=["settings"])

# تنظیماتی که مقدارشان هرگز نباید به مرورگر برگردد
SENSITIVE_SETTINGS = {
    "melipayamak_api_key",
    "webpush_vapid_private_key",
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
    scenario: Literal["otp", "new_jobs"] = "otp"
    sampleCount: int = Field(default=5, ge=1, le=10000)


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
    if body.key == "melipayamak_api_mode" and body.value not in {"legacy", "console"}:
        raise HTTPException(400, "نوع اتصال ملی‌پیامک نامعتبر است")
    if body.key == "melipayamak_api_key":
        body.value = body.value.strip()
        if len(body.value.encode("utf-8")) > 256 or body.value.startswith("enc:v1:"):
            raise HTTPException(400, "مقدار API Key معتبر نیست")
    if body.key in {"sms_new_job_start_time", "sms_new_job_end_time"}:
        try:
            from datetime import datetime

            datetime.strptime(body.value, "%H:%M")
        except ValueError:
            raise HTTPException(400, "ساعت باید با قالب ۲۴ساعته مثل 08:30 وارد شود")
    if body.key == "sms_otp_resend_minutes":
        try:
            minutes = int(body.value)
        except ValueError:
            raise HTTPException(400, "فاصله ارسال OTP باید عدد دقیقه باشد")
        if not 1 <= minutes <= 60:
            raise HTTPException(400, "فاصله ارسال OTP باید بین ۱ تا ۶۰ دقیقه باشد")

    row = await db.scalar(select(SystemSetting).where(SystemSetting.key == body.key))
    if body.key.lower() in SENSITIVE_SETTINGS and not body.value.strip():
        if row is not None and row.value:
            return {"ok": True, "kept": True}
    from app.core.setting_secrets import encrypt_setting
    stored_value = encrypt_setting(body.key, body.value)
    if row is None:
        row = SystemSetting(key=body.key, value=stored_value)
        db.add(row)
    else:
        row.value = stored_value
    await db.commit()

    # با روشن‌شدن سرویس پیامک، حالت آزمایشی ورود خودکار خاموش می‌شود؛
    # دیگر لازم نیست کسی با کد ثابت وارد شود.
    debug_disabled = False
    debug_enabled = False
    if body.key == "melipayamak_enabled" and _on_off(body.value):
        debug_disabled = await disable_debug_otp_mode(db)
    elif body.key == "melipayamak_enabled":
        debug_enabled = await enable_debug_otp_mode(db)

    return {
        "ok": True,
        "debugModeDisabled": debug_disabled,
        "debugModeEnabled": debug_enabled,
    }


@router.get("/sms/melipayamak/status")
async def melipayamak_status(
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """وضعیت فعلی سرویس ملی پیامک (برای پنل مدیریت)."""
    enabled = _on_off(await _get_setting(db, "melipayamak_enabled"))
    return {
        "enabled": enabled,
        "debugMode": await debug_otp_mode(db),
        "user": bool(await _get_setting(db, "melipayamak_user")),
        "sender": bool(await _get_setting(db, "melipayamak_sender")),
        "hasApiKey": bool(await _get_setting(db, "melipayamak_api_key")),
        "otpBodyId": await pattern_body_id(db),
        "jobBodyId": await new_jobs_pattern_body_id(db),
        "jobIntervalMinutes": (await _get_setting(db, "sms_new_job_interval_minutes")) or "60",
        "jobMinCount": (await _get_setting(db, "sms_new_job_min_count")) or "1",
        "jobStartTime": (await _get_setting(db, "sms_new_job_start_time")) or DEFAULT_JOB_ALERT_START_TIME,
        "jobEndTime": (await _get_setting(db, "sms_new_job_end_time")) or DEFAULT_JOB_ALERT_END_TIME,
        "jobAlertsEnabled": _on_off(await _get_setting(db, "sms_new_job_alert")),
    }


@router.post("/sms/melipayamak/test")
async def melipayamak_test(
    body: TestSmsIn,
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    """ارسال پیامک آزمایشی — فقط ادمین.

    برای تست، لازم نیست سرویس از قبل «فعال» باشد (وگرنه برای اولین بار
    نمی‌شد تست کرد)، ولی تنظیمات باید کامل باشد تا دقیقاً همان مسیری که در
    عمل استفاده می‌شود آزمایش شود.

    scenario: otp | new_jobs; sends through the selected approved bodyId.
    """
    from app.services.sms import (
        _melipayamak_config,
        _meli_config_error,
        new_jobs_pattern_body_id,
        pattern_body_id,
        send_melipayamak_pattern,
    )

    target = (body.phone or "").strip().replace(" ", "").replace("-", "")
    if not target.startswith("09") or len(target) != 11 or not target.isdigit():
        raise HTTPException(400, "شماره موبایل معتبر نیست")

    cfg = await _melipayamak_config(db)
    scenario = body.scenario
    problem = _meli_config_error(cfg, need_sender=False)
    if problem:
        raise HTTPException(400, f"تنظیمات کامل نیست: {problem}")

    if scenario == "new_jobs":
        body_id = await new_jobs_pattern_body_id(db)
        variables = [str(body.sampleCount)]
    else:
        body_id = await pattern_body_id(db)
        variables = [_generate_otp()]
    if not body_id.isdigit():
        raise HTTPException(400, "کد الگوی این پیام معتبر یا تنظیم نشده است")
    ok, msg = await send_melipayamak_pattern(
        db, target, variables, body_id=body_id
    )
    if not ok:
        raise HTTPException(400, f"ارسال نشد: {msg}")

    # اولین ارسال موفق یعنی سرویس واقعاً کار می‌کند؛ حالت آزمایشی ورود را
    # خاموش می‌کنیم تا از این پس کد فقط با پیامک واقعی برسد.
    debug_disabled = False
    if _on_off(await _get_setting(db, "melipayamak_enabled")):
        debug_disabled = await disable_debug_otp_mode(db)

    return {
        "ok": True,
        "scenario": scenario,
        "bodyId": body_id,
        "sampleCount": body.sampleCount if scenario == "new_jobs" else None,
        "debugModeDisabled": debug_disabled,
    }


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
