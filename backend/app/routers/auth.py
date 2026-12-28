"""ثبت‌نام/ورود با شماره موبایل + OTP.

ورود: سیستم نقش کاربر را خودش تشخیص می‌دهد (اپراتور نمی‌تواند مشتری شود).
ثبت‌نام اپراتور: فرم کامل + مدارک اجباری.
"""
from __future__ import annotations

import asyncio
import logging
import time

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.security import create_access_token, get_current_user, staff_permissions
from app.database import get_db
from app.models.documents import OperatorDocument
from app.models.user import AccountStatus, User, UserRole
from app.services.cache import security_cache as cache
from app.auth_protocol import read_challenge, verify_challenge
from app.services.sms import otp_resend_cooldown_seconds, send_otp_sms
from app.services.uploads import save_upload

logger = logging.getLogger("afagh.auth")

router = APIRouter(prefix="/api/auth", tags=["auth"])
DIGIT_TRANSLATION = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


class RequestOtp(BaseModel):
    phone: str = Field(min_length=10, max_length=15)


class VerifyOtp(BaseModel):
    phone: str = Field(min_length=10, max_length=15)
    code: str = Field(max_length=16, repr=False)
    # فقط برای کاربر جدید: اگر شماره در سیستم نباشد مشتری ساخته می‌شود.
    # اپراتور حتماً باید از فرم ثبت‌نام اپراتور ثبت‌نام کند.
    full_name: str = Field(default="", max_length=120)


class OperatorSignup(BaseModel):
    fullName: str
    nationalId: str
    address: str
    postalCode: str


def normalize_phone(phone: str) -> str:
    p = phone.translate(DIGIT_TRANSLATION).strip().replace(" ", "").replace("-", "")
    if p.startswith("+98"):
        p = "0" + p[3:]
    if p.startswith("98") and len(p) == 12:
        p = "0" + p[2:]
    return p


def _validate_iranian_mobile(phone: str) -> None:
    if len(phone) != 11 or not phone.startswith("09") or not phone.isascii() or not phone.isdigit():
        raise HTTPException(400, "شماره موبایل معتبر نیست؛ شماره را با قالب 09xxxxxxxxx وارد کنید")


@router.post("/request-otp")
async def request_otp(body: RequestOtp, db: AsyncSession = Depends(get_db)):
    phone = normalize_phone(body.phone)
    _validate_iranian_mobile(phone)
    logger.info("📥 درخواست OTP  phone=%s", phone)
    if await cache.incr("auth-send-budget:global", ttl=60) > 300:
        raise HTTPException(429, "تعداد درخواست‌ها بیش از حد مجاز است", headers={"Retry-After": "60"})
    if await cache.incr(f"auth-send-budget:{phone}", ttl=900) > 10:
        raise HTTPException(429, "تعداد درخواست‌ها بیش از حد مجاز است", headers={"Retry-After": "900"})
    cooldown_seconds = await otp_resend_cooldown_seconds(db)
    cooldown_key = f"otp-resend:{phone}"
    deadline = str(int(time.time()) + cooldown_seconds)
    reserved = await cache.set_if_absent(
        cooldown_key, deadline, ttl=cooldown_seconds
    )
    if not reserved:
        try:
            retry_after = max(1, int(float(await cache.get(cooldown_key) or "0") - time.time()))
        except (TypeError, ValueError):
            retry_after = cooldown_seconds
        logger.warning("⚠️ درخواست مجدد OTP زودتر از موعد برای %s", phone)
        raise HTTPException(
            status_code=429,
            detail=f"برای ارسال دوباره کد، {retry_after} ثانیه صبر کنید",
            headers={"Retry-After": str(retry_after)},
        )

    try:
        ok, code, test_mode = await send_otp_sms(db, phone)
    except Exception:
        await cache.delete(cooldown_key)
        raise
    if not ok:
        # خطای سرویس پیامک نباید شماره را برای ۱۸۰ ثانیه قفل کند.
        await cache.delete(cooldown_key)
        # پیام واقعی سرویس (مثلاً موجودی ناکافی یا رمز اشتباه) به کاربر نشان داده می‌شود
        raise HTTPException(status_code=502, detail="ارسال پیامک ناموفق بود؛ کمی بعد دوباره تلاش کنید")

    # شروع بازه پس از پذیرش موفق پیامک باشد، نه از زمان شروع تماس سرویس.
    await cache.set(
        cooldown_key,
        str(int(time.time()) + cooldown_seconds),
        ttl=cooldown_seconds,
    )

    resp = {"ok": True, "resendAfter": cooldown_seconds}
    # کد در حالت آزمایشی یا در زمان فعال شدن حالت پشتیبان پیامک برگردانده می‌شود
    if test_mode:
        resp["devCode"] = code
    return resp


@router.post("/verify-otp")
async def verify_otp(body: VerifyOtp, db: AsyncSession = Depends(get_db)):
    """ورود - نقش خودکار تشخیص داده می‌شود.

    - شماره موجود: با همان نقش قبلی وارد می‌شود (اپراتور/موسسه/مشتری/ادمین/پشتیبان)
    - شماره جدید: فقط مشتری ساخته می‌شود. برای اپراتور باید از /register-operator استفاده شود.
    """
    phone = normalize_phone(body.phone)
    _validate_iranian_mobile(phone)
    code = body.code.translate(DIGIT_TRANSLATION).strip()
    if len(code) != 5 or not code.isascii() or not code.isdigit():
        raise HTTPException(400, "کد تایید باید ۵ رقم باشد")
    key = f"otp-v2:{phone}"
    raw = await cache.get(key)
    challenge = read_challenge(raw)
    if not challenge:
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی است")
    if await cache.incr(f"auth-attempt:{phone}:{challenge['nonce']}", ttl=settings.OTP_EXPIRE_SECONDS) > 5:
        raise HTTPException(429, "تعداد تلاش‌ها بیش از حد مجاز است؛ کد جدید درخواست کنید")
    if not verify_challenge(challenge, settings.JWT_SECRET, "login", phone, code):
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی است")
    if not await cache.compare_delete(key, raw):
        raise HTTPException(400, "کد تایید نامعتبر یا منقضی است")

    user = await db.scalar(select(User).where(User.phone == phone))

    created = False
    if user is None:
        user = User(
            phone=phone,
            full_name=body.full_name.strip() or "کاربر " + phone[-4:],
            role=UserRole.CUSTOMER,
            status=AccountStatus.ACTIVE,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        created = True
    elif user.status == AccountStatus.SUSPENDED:
        raise HTTPException(403, "حساب کاربری فعال نیست")

    token = create_access_token(user)
    logger.info("✅ ورود موفق  phone=%s  role=%s  new=%s", phone, user.role.value, created)
    return {
        "token": token,
        "user": _user_dict(user),
        "created": created,
        "needsAdminApproval": user.status == AccountStatus.PENDING,
    }


class LoginPassword(BaseModel):
    phone: str = Field(min_length=10, max_length=15)
    password: str = Field(max_length=1024, repr=False)


@router.get("/check-user")
async def check_user(phone: str, db: AsyncSession = Depends(get_db)):
    p = normalize_phone(phone)
    _validate_iranian_mobile(p)
    if await cache.incr("auth-check-user:global", ttl=60) > 300:
        raise HTTPException(429, "تعداد درخواست‌ها بیش از حد مجاز است", headers={"Retry-After": "60"})
    user = (await db.execute(select(User.id, User.password_hash).where(User.phone == p))).one_or_none()
    return {
        "exists": user is not None,
        "hasPassword": bool(user and user.password_hash),
        # Do not expose a user's privilege level before authentication.
    }


@router.post("/login-password")
async def login_password(body: LoginPassword, db: AsyncSession = Depends(get_db)):
    phone = normalize_phone(body.phone)
    _validate_iranian_mobile(phone)
    if await cache.incr("auth-password-budget:global", ttl=60) > 120:
        raise HTTPException(429, "تعداد تلاش‌ها بیش از حد مجاز است", headers={"Retry-After": "60"})
    if await cache.incr(f"auth-password-budget:{phone}", ttl=900) > 8:
        raise HTTPException(429, "تعداد تلاش‌ها بیش از حد مجاز است؛ بعداً تلاش کنید", headers={"Retry-After": "900"})
    user = await db.scalar(select(User).where(User.phone == phone))
    from app.core.security import verify_password
    # Always hash for valid-sized credentials, including nonexistent accounts.
    from app.passwords import DUMMY_PASSWORD_HASH
    stored = user.password_hash if user and user.password_hash else DUMMY_PASSWORD_HASH
    correct = await asyncio.to_thread(verify_password, body.password, stored)
    if not user or not user.password_hash or not correct:
        raise HTTPException(400, "شماره یا رمز عبور اشتباه است")
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب کاربری فعال نیست")
    await cache.delete(f"auth-password-budget:{phone}")

    token = create_access_token(user)
    logger.info("✅ ورود موفق با رمز عبور  phone=%s  role=%s", phone, user.role.value)
    return {
        "token": token,
        "user": _user_dict(user),
        "created": False,
        "needsAdminApproval": user.status == AccountStatus.PENDING,
    }


@router.post("/register-operator", include_in_schema=False)
async def register_operator(
    otpToken: str = Form(...),
    fullName: str = Form(...),
    nationalId: str = Form(...),
    address: str = Form(...),
    postalCode: str = Form(...),
    ownershipDoc: UploadFile = File(...),       # اجاره‌نامه یا سند مالکیت (اجباری)
    nationalCard: UploadFile = File(...),        # کارت ملی (اجباری)
    technicalDocs: list[UploadFile] = File(default=[]),  # مدارک فنی/سابقه (حداقل یکی، چندتایی)
    db: AsyncSession = Depends(get_db),
):
    """ثبت‌نام اپراتور با فرم و مدارک (تاسیس موسسه فقط از پروفایل انجام می‌شود).

    otpToken: توکن دریافتی از verify-otp (ثبت‌نام روی همان شماره‌ای است که OTP گرفته).
    """
    # اعتبارسنجی توکن OTP (بدون ساخت کاربر مشتری)
    try:
        from app.core.security import decode_token

        payload = decode_token(otpToken)
        user_id = int(payload["sub"])
    except Exception:  # noqa
        raise HTTPException(401, "نشست نامعتبر - دوباره کد تایید بگیرید")

    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(401, "کاربر یافت نشد")

    if len(nationalId.strip()) != 10 or not nationalId.strip().isdigit():
        raise HTTPException(400, "کد ملی باید ۱۰ رقم باشد")
    if not postalCode.strip().isdigit() or len(postalCode.strip()) < 4:
        raise HTTPException(400, "کد پستی معتبر نیست")
    if not address.strip():
        raise HTTPException(400, "آدرس الزامی است")

    # نقش همیشه اپراتور؛ تاسیس موسسه فقط از پروفایل انجام می‌شود
    new_role = UserRole.OPERATOR

    if user.role != UserRole.CUSTOMER:
        raise HTTPException(400, "این شماره قبلاً با نقش دیگری ثبت شده است")

    # مدارک اجباری
    ownership_url = await save_upload(ownershipDoc, subdir="operators/ownership")
    card_url = await save_upload(nationalCard, subdir="operators/id-cards")
    if not technicalDocs or all(not f or not f.filename for f in technicalDocs):
        raise HTTPException(400, "حداقل یک مدرک فنی/سابقه کار الزامی است")

    user.full_name = fullName.strip()
    user.national_id = nationalId.strip()
    user.address = address.strip()
    user.postal_code = postalCode.strip()
    user.national_card_file = card_url
    user.role = new_role
    user.status = AccountStatus.PENDING  # در انتظار تایید ادمین

    # مدرک مالکیت
    db.add(
        OperatorDocument(
            user_id=user.id,
            doc_type="ownership",
            file_url=ownership_url,
            file_name=ownershipDoc.filename or "",
            note="اجاره‌نامه/سند مالکیت",
        )
    )
    # مدارک فنی/سابقه (چندتایی)
    for f in technicalDocs:
        if f and f.filename:
            url = await save_upload(f, subdir="operators/technical")
            db.add(
                OperatorDocument(
                    user_id=user.id,
                    doc_type="technical",
                    file_url=url,
                    file_name=f.filename,
                    note="مدرک فنی/سابقه کار",
                )
            )

    await db.commit()
    await db.refresh(user)

    token = create_access_token(user)
    logger.info("📝 ثبت‌نام %s  phone=%s", new_role.value, user.phone)
    return {
        "token": token,
        "user": _user_dict(user),
        "needsAdminApproval": True,
    }


@router.get("/me")
async def me(user: User = Depends(get_current_user)):
    return _user_dict(user)


def _user_dict(user: User) -> dict:
    return {
        "id": user.id,
        "phone": user.phone,
        "fullName": user.full_name,
        "role": user.role.value,
        "status": user.status.value,
        "isOnline": user.is_online,
        "avgRating": round(user.avg_rating or 0, 2),
        "ratingCount": user.rating_count,
        "instituteId": user.institute_id,
        "sheba": user.sheba,
        "nationalId": user.national_id,
        "address": user.address,
        "postalCode": user.postal_code,
        "avatarUrl": user.avatar_file,
        "permissions": staff_permissions(user),
    }
