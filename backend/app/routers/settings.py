"""تنظیمات کلان سیستم — بخش عمومی (کمیسیون، عنوان سایت) و بخش مدیر (ویرایش)."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission, get_current_admin
from app.config import settings
from app.sms_protocol import valid_body_id, valid_console_key, valid_legacy_key
from app.database import get_db
from app.models.settings import SystemSetting
from app.models.user import UserRole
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
    "melipayamak_password",
    "setup_token",
    "setup_owner_password_hash",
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
    return {r.key: {"value": r.value, "label": r.label} for r in rows if r.key.lower() not in SENSITIVE_SETTINGS}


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
    key: str = Field(min_length=1, max_length=100)
    value: str = Field(max_length=8192, repr=False)


SMS_SETTING_KEYS = {
    "melipayamak_api_mode", "melipayamak_user", "melipayamak_api_key", "melipayamak_sender",
    "melipayamak_otp_body_id", "sms_otp_resend_minutes", "melipayamak_job_body_id",
    "sms_new_job_alert", "sms_new_job_interval_minutes", "sms_new_job_min_count",
    "sms_new_job_start_time", "sms_new_job_end_time", "melipayamak_enabled",
}


class UpdateSmsSettings(BaseModel):
    values: dict[str, str] = Field(min_length=1, max_length=len(SMS_SETTING_KEYS))


class TestSmsIn(BaseModel):
    """درخواست ارسال پیامک آزمایشی."""

    phone: str
    scenario: Literal["otp", "new_jobs"] = "otp"
    sampleCount: int = Field(default=5, ge=1, le=10000)


def _validate_setting(body: UpdateSetting) -> None:
    if body.key.lower() in {"first_run_setup_complete", "setup_token", "setup_owner_password_hash", "jwt_secret", "melipayamak_password"}:
        raise HTTPException(403, "تغییر این تنظیم از پنل مجاز نیست")
    if body.key.lower() == "sms_debug_mode" and settings.PRODUCTION and _on_off(body.value):
        raise HTTPException(403, "کد ثابت OTP در سرور عملیاتی مجاز نیست")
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

    if body.key in {"melipayamak_otp_body_id", "melipayamak_job_body_id"}:
        body.value = body.value.strip()
        if body.value and not valid_body_id(body.value):
            raise HTTPException(400, "شناسه الگوی پیامک معتبر نیست")
    if body.key in {"sms_new_job_interval_minutes", "sms_new_job_min_count"}:
        maximum = 10080 if body.key == "sms_new_job_interval_minutes" else 10000
        if not body.value.isascii() or not body.value.isdigit() or len(body.value) > 5 or not 1 <= int(body.value) <= maximum:
            raise HTTPException(400, "مقدار تنظیم اعلان خارج از محدوده است")


async def _write_settings(db: AsyncSession, updates: list[UpdateSetting], *, verify_sms=False):
    from app.core.setting_secrets import encrypt_setting, decrypt_setting

    # Validate all inputs before any writes; serialize competing configuration edits.
    for update in updates:
        _validate_setting(update)
    await db.scalar(select(SystemSetting).where(SystemSetting.key == "first_run_setup_complete").with_for_update())
    keys = [update.key for update in updates]
    read_keys = set(keys) | {"sms_debug_mode"}
    if verify_sms:
        read_keys |= SMS_SETTING_KEYS
    rows = (await db.execute(select(SystemSetting).where(SystemSetting.key.in_(read_keys)).order_by(SystemSetting.key).with_for_update())).scalars().all()
    existing = {row.key: row for row in rows}
    effective = {row.key: row.value for row in rows}
    kept = False
    for update in updates:
        if update.key.lower() in SENSITIVE_SETTINGS and not update.value.strip() and effective.get(update.key):
            kept = True
            continue
        effective[update.key] = encrypt_setting(update.key, update.value)

    if verify_sms:
        previous_mode = (existing["melipayamak_api_mode"].value or "legacy") if "melipayamak_api_mode" in existing else "legacy"
        mode = effective.get("melipayamak_api_mode") or "legacy"
        if mode != previous_mode and not any(update.key == "melipayamak_api_key" and update.value.strip() for update in updates):
            raise HTTPException(400, "با تغییر نوع اتصال، API Key همان وب‌سرویس یا کنسول را دوباره وارد کنید")
    if verify_sms and _on_off(effective.get("melipayamak_enabled")):
        mode = effective.get("melipayamak_api_mode") or "legacy"
        key = decrypt_setting("melipayamak_api_key", effective.get("melipayamak_api_key"))
        if not key or (mode == "console" and not valid_console_key(key)) or (mode == "legacy" and (not valid_legacy_key(key) or not effective.get("melipayamak_user", "").strip())):
            raise HTTPException(400, "نام کاربری و API Key متناسب با نوع اتصال ملی‌پیامک را بررسی کنید")
        if not valid_body_id(effective.get("melipayamak_otp_body_id") or "378438"):
            raise HTTPException(400, "شناسه الگوی OTP معتبر نیست")

    debug_disabled = False
    debug_enabled = False
    if "melipayamak_enabled" in keys:
        previous = _on_off(effective.get("sms_debug_mode"))
        allow_debug = not settings.PRODUCTION and (settings.DEBUG or settings.ALLOW_TEST_OTP)
        new_debug = allow_debug and not _on_off(effective.get("melipayamak_enabled"))
        effective["sms_debug_mode"] = "true" if new_debug else "false"
        keys.append("sms_debug_mode")
        debug_disabled = previous and not new_debug
        debug_enabled = new_debug and not previous

    for key in set(keys):
        if key in existing:
            existing[key].value = effective[key]
            if key.lower() in SENSITIVE_SETTINGS:
                existing[key].is_public = False
        else:
            db.add(SystemSetting(key=key, value=effective[key], is_public=False))
    await db.commit()
    return {"ok": True, "kept": kept, "debugModeDisabled": debug_disabled, "debugModeEnabled": debug_enabled}


@router.post("")
async def update_setting(body: UpdateSetting, admin=Depends(require_permission("settings")), db: AsyncSession = Depends(get_db)):
    if body.key.lower().startswith(("melipayamak_", "sms_")) and admin.role != UserRole.ADMIN:
        raise HTTPException(403, "تغییر درگاه پیامک فقط برای مالک سامانه مجاز است")
    return await _write_settings(db, [body])


@router.post("/sms/melipayamak/config")
async def update_sms_settings(body: UpdateSmsSettings, admin=Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    if not set(body.values).issubset(SMS_SETTING_KEYS):
        raise HTTPException(400, "تنظیم نامعتبر در درخواست پیامک")
    if any(len(value) > 256 for value in body.values.values()):
        raise HTTPException(400, "مقدار تنظیم پیامک بیش از حد طولانی است")
    return await _write_settings(db, [UpdateSetting(key=key, value=value) for key, value in body.values.items()], verify_sms=True)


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
    admin=Depends(get_current_admin),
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

    from app.services.cache import security_cache
    if await security_cache.incr(f"sms-admin-test:{admin.id}", ttl=60) > 5:
        raise HTTPException(429, "تعداد تست پیامک بیش از حد مجاز است", headers={"Retry-After": "60"})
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
