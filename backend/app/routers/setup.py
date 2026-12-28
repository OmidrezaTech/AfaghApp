"""راه‌اندازی یک‌باره مالک و پیامک در اولین اجرای برنامه."""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.sms_protocol import valid_body_id
from app.setup_protocol import (
    trusted_setup_origin, valid_owner_password_hash, verify_owner_password, owner_password_version,
)
from app.auth_protocol import make_challenge, read_challenge, verify_challenge
from app.database import get_db
from app.core.setting_secrets import encrypt_setting
from app.models.settings import SystemSetting
from app.models.user import AccountStatus, User, UserRole
from app.services.cache import security_cache as cache
from app.services.sms import (
    _generate_otp,
    _meli_config_error,
    send_melipayamak_pattern,
    otp_resend_cooldown_seconds,
)

router = APIRouter(prefix="/api/setup", tags=["first-run setup"])
logger = logging.getLogger("afagh.setup")
class BeginSetup(BaseModel):
    phone: str = Field(min_length=10, max_length=15)
    firstName: str = Field(min_length=2, max_length=60)
    lastName: str = Field(min_length=2, max_length=60)
    smsApiMode: Literal["legacy", "console"] = "legacy"
    smsUser: str = Field(default="", max_length=128)
    smsApiKey: str = Field(default="", max_length=256, repr=False)
    smsSender: str = Field(default="", max_length=32)
    otpBodyId: str = Field(default="378438", max_length=10)
    testMode: bool = False
    password: str | None = Field(default=None, max_length=1024, repr=False)


class CompleteSetup(BaseModel):
    phone: str = Field(min_length=10, max_length=15)
    code: str = Field(max_length=16, repr=False)
    firstName: str = Field(min_length=2, max_length=60)
    lastName: str = Field(min_length=2, max_length=60)
    password: str | None = Field(default=None, max_length=1024, repr=False)


async def _setup_required(db: AsyncSession) -> bool:
    marker = await db.get(SystemSetting, "first_run_setup_complete")
    if marker is not None and marker.value.strip().lower() in {"true", "1", "yes", "on"}:
        return False
    admin = await db.scalar(select(User.id).where(User.role == UserRole.ADMIN).limit(1))
    return admin is None


async def _setting(db: AsyncSession, key: str, value: str) -> None:
    value = encrypt_setting(key, value)
    row = await db.get(SystemSetting, key)
    if row is None:
        db.add(SystemSetting(key=key, value=value, is_public=False))
    else:
        row.value = value


def _configured_owner_hash() -> str:
    return settings.SETUP_OWNER_PASSWORD_HASH.get_secret_value()


def _setup_access_allowed() -> bool:
    return not settings.PRODUCTION or valid_owner_password_hash(_configured_owner_hash())


async def _authorize(db: AsyncSession, request: Request, password: str | None) -> None:
    if not await _setup_required(db):
        raise HTTPException(409, "راه‌اندازی قبلاً تکمیل شده است")
    if not trusted_setup_origin(request.headers.get("origin"), settings.CORS_ORIGINS, allow_local=not settings.PRODUCTION):
        raise HTTPException(403, "برای راه‌اندازی اولیه از نشانی امن و اصلی سامانه (https) استفاده کنید")
    if not settings.PRODUCTION:
        return
    if not _setup_access_allowed():
        raise HTTPException(403, "رمز مدیر هنوز روی سرور تعیین نشده است؛ راه‌اندازی را از ترمینال سرور آماده کنید")
    await db.rollback()  # do not occupy a DB connection during password hashing
    # Bound expensive password verification and brute-force attempts globally;
    # no fixed client IP, forwarded header or browser setup token is trusted.
    if await cache.incr("setup-owner-auth:global", ttl=60) > 30:
        raise HTTPException(429, "تعداد تلاش‌های راه‌اندازی بیش از حد مجاز است", headers={"Retry-After": "60"})
    if not await asyncio.to_thread(verify_owner_password, password, _configured_owner_hash()):
        raise HTTPException(403, "رمز عبور پنل مدیریت باید با رمزی که هنگام استقرار روی سرور تعیین کردید یکسان باشد")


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
async def setup_status(response: Response, db: AsyncSession = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    required = await _setup_required(db)
    return {"setupRequired": required, "production": settings.PRODUCTION, "setupAccessAllowed": required and _setup_access_allowed(), "testModeAllowed": not settings.PRODUCTION and (settings.DEBUG or settings.ALLOW_TEST_OTP)}


@router.post("/request-otp")
async def request_setup_otp(
    body: BeginSetup,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    await _authorize(db, request, body.password)
    phone = _normalize_phone(body.phone)
    if len(body.firstName.strip()) < 2 or len(body.lastName.strip()) < 2:
        raise HTTPException(400, "نام و نام خانوادگی مالک را کامل وارد کنید")
    if body.testMode and (settings.PRODUCTION or not (settings.DEBUG or settings.ALLOW_TEST_OTP)):
        raise HTTPException(403, "حالت تست پیامک در این محیط مجاز نیست")
    cfg = {
        "mode": body.smsApiMode,
        "user": body.smsUser.strip() if body.smsApiMode == "legacy" else "",
        "api_key": body.smsApiKey.strip(),
        "sender": body.smsSender.strip(),
    }
    body_id = body.otpBodyId.strip()
    if not body.testMode:
        if len(cfg["api_key"].encode("utf-8")) > 256 or cfg["api_key"].startswith("enc:v1:"):
            raise HTTPException(400, "مقدار API Key معتبر نیست")
        problem = _meli_config_error(cfg, need_sender=False)
        if problem:
            raise HTTPException(400, problem)
        if not valid_body_id(body_id):
            raise HTTPException(400, "شناسه الگوی OTP باید عدد مثبت و تأییدشده باشد")

    # Stage the encrypted credential until this exact setup OTP is verified.
    # Failed sends and cooldown responses must not overwrite live settings.
    config_values = {
        "melipayamak_api_mode": cfg["mode"],
        "melipayamak_user": cfg["user"],
        "melipayamak_api_key": encrypt_setting("melipayamak_api_key", cfg["api_key"]) if not body.testMode else "",
        "melipayamak_sender": cfg["sender"],
        "melipayamak_otp_body_id": body_id or "378438",
        "melipayamak_enabled": "false" if body.testMode else "true",
        "sms_debug_mode": "true" if body.testMode else "false",
    }

    # Limit even failed upstream requests, while permitting quick correction of a rejected key.
    if await cache.incr("setup-requests:global", ttl=60) > 30:
        raise HTTPException(429, "تعداد درخواست‌های راه‌اندازی بیش از حد مجاز است", headers={"Retry-After": "60"})
    if await cache.incr(f"setup-requests:{phone}", ttl=900) > 10:
        raise HTTPException(429, "تعداد درخواست‌های راه‌اندازی بیش از حد مجاز است", headers={"Retry-After": "900"})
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
    await db.rollback()  # release the read transaction before network I/O
    code = settings.DEBUG_FIXED_OTP if body.testMode else _generate_otp()
    if not body.testMode:
        try:
            ok, message = await send_melipayamak_pattern(
                db, phone, [code], body_id=body_id, config=cfg,
            )
        except Exception:
            await cache.delete(cooldown_key)
            logger.error("Initial setup SMS transport failed")
            raise HTTPException(502, "ارتباط با سرویس پیامک ناموفق بود")
        if not ok:
            await cache.delete(cooldown_key)
            raise HTTPException(502, f"ارسال OTP انجام نشد: {message}")
    await cache.set(
        f"setup-challenge-v3:{phone}",
        make_challenge(settings.JWT_SECRET, "setup", phone, code, config=config_values, owner_version=owner_password_version(_configured_owner_hash())),
        ttl=settings.OTP_EXPIRE_SECONDS,
    )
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
    await _authorize(db, request, body.password)
    phone = _normalize_phone(body.phone)
    if len(body.firstName.strip()) < 2 or len(body.lastName.strip()) < 2:
        raise HTTPException(400, "نام و نام خانوادگی مالک را کامل وارد کنید")
    owner_full_name = f"{body.firstName.strip()} {body.lastName.strip()}".strip()
    minimum = 12 if settings.PRODUCTION else 6
    if settings.PRODUCTION and body.password is None:
        raise HTTPException(400, "برای ورود اضطراری مدیر رمز عبور الزامی است")
    if body.password is not None and (len(body.password) < minimum or len(body.password.encode("utf-8")) > 1024 or not body.password.strip()):
        raise HTTPException(400, f"رمز عبور باید حداقل {minimum} کاراکتر و حداکثر ۱۰۲۴ بایت باشد")
    code = body.code.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")).strip()
    challenge_key = f"setup-challenge-v3:{phone}"
    raw = await cache.get(challenge_key)
    challenge = read_challenge(raw)
    if not challenge or (settings.PRODUCTION and challenge.get("owner_version") != owner_password_version(_configured_owner_hash())):
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی شده است")
    attempts_key = f"setup-attempts:{phone}:{challenge['nonce']}"
    if await cache.incr(attempts_key, ttl=settings.OTP_EXPIRE_SECONDS) > 5:
        raise HTTPException(429, "تعداد تلاش‌های تایید بیش از حد مجاز است؛ کد جدید درخواست کنید")
    if not verify_challenge(challenge, settings.JWT_SECRET, "setup", phone, code):
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی شده است")

    setup_marker = await db.scalar(
        select(SystemSetting)
        .where(SystemSetting.key == "first_run_setup_complete")
        .with_for_update()
    )
    if setup_marker is not None and setup_marker.value.strip().lower() in {"true", "1", "yes", "on"}:
        raise HTTPException(409, "راه‌اندازی قبلاً تکمیل شده است")

    # Never demote an existing administrator; an installation with an owner is closed.
    if await db.scalar(select(User.id).where(User.role == UserRole.ADMIN).limit(1)) is not None:
        raise HTTPException(409, "راه‌اندازی قبلاً تکمیل شده است")
    if not await cache.compare_delete(challenge_key, raw):
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی شده است")
    user = await db.scalar(select(User).where(User.phone == phone).with_for_update())
    from app.core.security import hash_password
    if user is None:
        user = User(phone=phone, full_name=owner_full_name, role=UserRole.ADMIN, status=AccountStatus.ACTIVE)
        if body.password is not None:
            user.password_hash = await asyncio.to_thread(hash_password, body.password)
        db.add(user)
    else:
        user.full_name = owner_full_name
        user.role = UserRole.ADMIN
        user.status = AccountStatus.ACTIVE
        if body.password is not None:
            user.password_hash = await asyncio.to_thread(hash_password, body.password)
    for key, value in challenge["config"].items():
        await _setting(db, key, value)
    await _setting(db, "first_run_setup_complete", "true")
    await db.commit()
    logger.info("First-run setup completed; owner account created")
    return {"ok": True, "message": "راه‌اندازی تکمیل شد؛ اکنون با شماره مالک وارد شوید."}
