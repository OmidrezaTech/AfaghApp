"""راه‌اندازی یک‌باره مالک و پیامک در اولین اجرای برنامه."""
from __future__ import annotations

import logging
import secrets
import time
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.core.setting_secrets import encrypt_setting
from app.models.settings import SystemSetting
from app.models.user import AccountStatus, User, UserRole
from app.services.cache import cache
from app.services.sms import (
    is_melipayamak_active,
    otp_resend_cooldown_seconds,
    send_otp_sms,
)

router = APIRouter(prefix="/api/setup", tags=["first-run setup"])
logger = logging.getLogger("afagh.setup")
class BeginSetup(BaseModel):
    phone: str = Field(min_length=10, max_length=15)
    firstName: str = Field(min_length=2, max_length=60)
    lastName: str = Field(min_length=2, max_length=60)
    smsUser: str = ""
    smsApiKey: str = ""
    smsSender: str = ""
    otpBodyId: str = "378438"
    testMode: bool = True


class CompleteSetup(BaseModel):
    phone: str
    code: str
    firstName: str
    lastName: str
    password: str | None = None


async def _setup_required(db: AsyncSession) -> bool:
    marker = await db.get(SystemSetting, "first_run_setup_complete")
    if marker is not None:
        return marker.value.strip().lower() not in {"true", "1", "yes", "on"}
    admin = await db.scalar(select(User.id).where(User.role == UserRole.ADMIN).limit(1))
    return admin is None


async def _setting(db: AsyncSession, key: str, value: str) -> None:
    value = encrypt_setting(key, value)
    row = await db.get(SystemSetting, key)
    if row is None:
        db.add(SystemSetting(key=key, value=value, is_public=False))
    else:
        row.value = value


async def _authorize(db: AsyncSession, origin: str | None) -> None:
    if not await _setup_required(db):
        raise HTTPException(409, "راه‌اندازی قبلاً تکمیل شده است")

    # Allow first-run setup from the configured HTTPS site as well as local
    # development. Do not trust Host/X-Forwarded-Host: compare the browser's
    # Origin against the explicit CORS allowlist instead.
    parsed_origin = urlparse(origin or "")
    origin_host = (parsed_origin.hostname or "").lower().rstrip(".")
    local_hosts = {"localhost", "127.0.0.1", "::1"}
    is_local_origin = origin_host in local_hosts and parsed_origin.scheme in {"http", "https"}

    allowed_https_origins = set()
    for configured_origin in settings.CORS_ORIGINS.split(","):
        parsed_allowed = urlparse(configured_origin.strip())
        if parsed_allowed.scheme == "https" and parsed_allowed.hostname:
            allowed_https_origins.add(
                (parsed_allowed.scheme, parsed_allowed.hostname.lower().rstrip("."), parsed_allowed.port)
            )

    origin_key = (parsed_origin.scheme, origin_host, parsed_origin.port)
    if not is_local_origin and origin_key not in allowed_https_origins:
        raise HTTPException(
            403,
            "برای راه‌اندازی اولیه از نشانی امن و اصلی سامانه (https) استفاده کنید",
        )


def _normalize_phone(phone: str) -> str:
    digits = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    phone = phone.translate(digits).strip().replace(" ", "").replace("-", "")
    if phone.startswith("+98"):
        phone = "0" + phone[3:]
    if phone.startswith("98") and len(phone) == 12:
        phone = "0" + phone[2:]
    if len(phone) != 11 or not phone.startswith("09") or not phone.isascii() or not phone.isdigit():
        raise HTTPException(400, "شماره موبایل معتبر نیست")
    return phone


@router.get("/status")
async def setup_status(db: AsyncSession = Depends(get_db)):
    required = await _setup_required(db)
    return {"setupRequired": required}


@router.post("/request-otp")
async def request_setup_otp(
    body: BeginSetup,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    await _authorize(db, request.headers.get("origin"))
    phone = _normalize_phone(body.phone)
    if len(body.firstName.strip()) < 2 or len(body.lastName.strip()) < 2:
        raise HTTPException(400, "نام و نام خانوادگی مالک را کامل وارد کنید")
    if not body.testMode and (not body.smsUser.strip() or not body.smsApiKey.strip()):
        raise HTTPException(400, "برای ارسال واقعی، نام کاربری و API Key لازم است")

    # تنظیمات خصوصی در دیتابیس می‌مانند و API آن‌ها را هرگز بازنمی‌گرداند.
    config_values = {
        "melipayamak_user": body.smsUser.strip(),
        "melipayamak_api_key": body.smsApiKey.strip(),
        "melipayamak_sender": body.smsSender.strip(),
        "melipayamak_otp_body_id": body.otpBodyId.strip() or "378438",
        "melipayamak_enabled": "false" if body.testMode else "true",
        "sms_debug_mode": "true" if body.testMode else "false",
    }
    for key, value in config_values.items():
        await _setting(db, key, value)
    await db.commit()

    cooldown_key = f"setup-otp:{phone}"
    cooldown_seconds = await otp_resend_cooldown_seconds(db)
    deadline = str(int(time.time()) + cooldown_seconds)
    if not await cache.set_if_absent(cooldown_key, deadline, ttl=cooldown_seconds):
        try:
            retry_after = max(1, int(float(await cache.get(cooldown_key) or "0") - time.time()))
        except (TypeError, ValueError):
            retry_after = cooldown_seconds
        raise HTTPException(
            429,
            f"برای درخواست دوباره کد، {retry_after} ثانیه صبر کنید",
            headers={"Retry-After": str(retry_after)},
        )
    ok, code = await send_otp_sms(db, phone)
    if not ok:
        await cache.delete(cooldown_key)
        raise HTTPException(502, f"ارسال OTP انجام نشد: {code}")
    response = {"ok": True, "resendAfter": cooldown_seconds, "testMode": body.testMode}
    if body.testMode:
        response["devCode"] = code
    logger.info("Initial setup OTP requested (test_mode=%s)", body.testMode)
    return response


@router.post("/complete")
async def complete_setup(
    body: CompleteSetup,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    await _authorize(db, request.headers.get("origin"))
    phone = _normalize_phone(body.phone)
    if len(body.firstName.strip()) < 2 or len(body.lastName.strip()) < 2:
        raise HTTPException(400, "نام و نام خانوادگی مالک را کامل وارد کنید")
    owner_full_name = f"{body.firstName.strip()} {body.lastName.strip()}".strip()
    code = body.code.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")).strip()
    saved = await cache.get(f"otp:{phone}")
    if not code.isdigit() or not saved or not secrets.compare_digest(str(saved), code):
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی شده است")
    await cache.delete(f"otp:{phone}")

    setup_marker = await db.scalar(
        select(SystemSetting)
        .where(SystemSetting.key == "first_run_setup_complete")
        .with_for_update()
    )
    if setup_marker is not None and setup_marker.value.strip().lower() in {"true", "1", "yes", "on"}:
        raise HTTPException(409, "راه‌اندازی قبلاً تکمیل شده است")

    user = await db.scalar(select(User).where(User.phone == phone).with_for_update())
    existing_admins = (
        await db.execute(select(User).where(User.role == UserRole.ADMIN).with_for_update())
    ).scalars().all()
    for old_admin in existing_admins:
        if user is None or old_admin.id != user.id:
            old_admin.role = UserRole.CUSTOMER
    from app.core.security import hash_password
    if user is None:
        user = User(phone=phone, full_name=owner_full_name, role=UserRole.ADMIN, status=AccountStatus.ACTIVE)
        if body.password and body.password.strip():
            user.password_hash = hash_password(body.password.strip())
        db.add(user)
    else:
        user.full_name = owner_full_name
        user.role = UserRole.ADMIN
        user.status = AccountStatus.ACTIVE
        if body.password and body.password.strip():
            user.password_hash = hash_password(body.password.strip())
    await _setting(db, "first_run_setup_complete", "true")
    if await is_melipayamak_active(db):
        await _setting(db, "sms_debug_mode", "false")
    await db.commit()
    logger.info("First-run setup completed; owner account created")
    return {"ok": True, "message": "راه‌اندازی تکمیل شد؛ اکنون با شماره مالک وارد شوید."}
