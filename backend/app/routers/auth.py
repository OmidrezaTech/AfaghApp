"""ثبت‌نام/ورود با شماره موبایل + OTP.

ورود: سیستم نقش کاربر را خودش تشخیص می‌دهد (اپراتور نمی‌تواند مشتری شود).
ثبت‌نام اپراتور: فرم کامل + مدارک اجباری.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.security import create_access_token, get_current_user, staff_permissions
from app.database import get_db
from app.models.documents import OperatorDocument
from app.models.user import AccountStatus, User, UserRole
from app.services.cache import cache
from app.services.sms import send_otp_sms
from app.services.uploads import save_upload

logger = logging.getLogger("afagh.auth")

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RequestOtp(BaseModel):
    phone: str = Field(min_length=10, max_length=15)


class VerifyOtp(BaseModel):
    phone: str
    code: str
    # فقط برای کاربر جدید: اگر شماره در سیستم نباشد مشتری ساخته می‌شود.
    # اپراتور حتماً باید از فرم ثبت‌نام اپراتور ثبت‌نام کند.
    full_name: str = ""


class OperatorSignup(BaseModel):
    fullName: str
    nationalId: str
    address: str
    postalCode: str
    instituteName: str = ""  # اگر خالی باشد اپراتور آزاد است


def normalize_phone(phone: str) -> str:
    p = phone.strip().replace(" ", "").replace("-", "")
    if p.startswith("+98"):
        p = "0" + p[3:]
    if p.startswith("98") and len(p) == 12:
        p = "0" + p[2:]
    return p


@router.post("/request-otp")
async def request_otp(body: RequestOtp, db: AsyncSession = Depends(get_db)):
    phone = normalize_phone(body.phone)
    logger.info("📥 درخواست OTP  phone=%s", phone)
    if not settings.DEBUG:
        hits = await cache.incr(f"otp-rl:{phone}", ttl=60)
        if hits > 3:
            logger.warning("⚠️ rate-limit OTP برای %s", phone)
            raise HTTPException(status_code=429, detail="تعداد درخواست زیاد است، بعداً تلاش کنید")

    ok, code = await send_otp_sms(db, phone)
    if not ok:
        raise HTTPException(status_code=500, detail="ارسال پیامک ناموفق بود")

    resp = {"ok": True}
    if settings.DEBUG or settings.SMS_PROVIDER == "mock":
        resp["devCode"] = code
    return resp


@router.post("/verify-otp")
async def verify_otp(body: VerifyOtp, db: AsyncSession = Depends(get_db)):
    """ورود - نقش خودکار تشخیص داده می‌شود.

    - شماره موجود: با همان نقش قبلی وارد می‌شود (اپراتور/موسسه/مشتری/ادمین/پشتیبان)
    - شماره جدید: فقط مشتری ساخته می‌شود. برای اپراتور باید از /register-operator استفاده شود.
    """
    phone = normalize_phone(body.phone)
    saved = await cache.get(f"otp:{phone}")
    if not saved or saved != body.code.strip():
        logger.warning("❌ کد اشتباه  phone=%s", phone)
        raise HTTPException(status_code=400, detail="کد تایید نامعتبر یا منقضی است")

    await cache.set(f"otp:{phone}", "-", ttl=60)  # مصرف یک‌بارمصرف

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
    else:
        if body.full_name.strip():
            user.full_name = body.full_name.strip()

    token = create_access_token(user)
    logger.info("✅ ورود موفق  phone=%s  role=%s  new=%s", phone, user.role.value, created)
    return {
        "token": token,
        "user": _user_dict(user),
        "created": created,
        "needsAdminApproval": user.status == AccountStatus.PENDING,
    }


@router.post("/register-operator")
async def register_operator(
    otpToken: str = Form(...),
    fullName: str = Form(...),
    nationalId: str = Form(...),
    address: str = Form(...),
    postalCode: str = Form(...),
    instituteName: str = Form(""),
    ownershipDoc: UploadFile = File(...),       # اجاره‌نامه یا سند مالکیت (اجباری)
    nationalCard: UploadFile = File(...),        # کارت ملی (اجباری)
    technicalDocs: list[UploadFile] = File(default=[]),  # مدارک فنی/سابقه (حداقل یکی، چندتایی)
    db: AsyncSession = Depends(get_db),
):
    """ثبت‌نام اپراتور/موسسه با فرم و مدارک.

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

    # نقش هدف
    is_institute = bool(instituteName.strip())
    new_role = UserRole.INSTITUTE_MANAGER if is_institute else UserRole.OPERATOR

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

    # موسسه
    if is_institute:
        from app.models.user import Institute

        inst = Institute(name=instituteName.strip(), manager_id=user.id, status=AccountStatus.PENDING)
        db.add(inst)
        await db.flush()
        user.institute_id = inst.id

    await db.commit()
    await db.refresh(user)

    token = create_access_token(user)
    logger.info("📝 ثبت‌نام %s  phone=%s  institute=%s", new_role.value, user.phone, bool(is_institute))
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
