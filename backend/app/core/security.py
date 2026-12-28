from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.passwords import hash_password, verify_password
from app.core.permissions import (
    ALL_PERMISSION_KEYS,
    PERMISSION_GROUPS,
    normalize_permissions,
)
from app.database import get_db
from app.models.user import AccountStatus, User, UserRole

# برچسب فارسی هر دسترسی، برای پیام خطای ۴۰۳
PERMISSION_LABELS: dict[str, str] = {
    item["key"]: item["label"]
    for group in PERMISSION_GROUPS
    for item in group["items"]
}

bearer_scheme = HTTPBearer(
    auto_error=False,
    bearerFormat="JWT",
    description="در Swagger فقط مقدار token را وارد کنید. اپ موبایل آن را با قالب Bearer <token> می‌فرستد.",
)


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        "sub": str(user.id),
        "role": user.role.value,
        "status": user.status.value,
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM], options={"require_exp": True, "require_iat": True, "require_sub": True})
    except JWTError:
        raise HTTPException(status_code=401, detail="نشست شما منقضی شده است")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=401, detail="ابتدا وارد شوید")
    payload = decode_token(credentials.credentials)
    try:
        user_id = int(payload["sub"])
        if user_id <= 0:
            raise ValueError
    except (ValueError, KeyError, TypeError):
        raise HTTPException(401, "نشست نامعتبر است")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="کاربر یافت نشد")
    if user.status == AccountStatus.SUSPENDED:
        raise HTTPException(status_code=403, detail="حساب شما غیرفعال است")
    return user


def require_roles(*roles: UserRole):
    async def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="دسترسی مجاز نیست")
        return user

    return checker


async def get_current_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="فقط ادمین")
    return user


async def get_current_staff(user: User = Depends(get_current_user)) -> User:
    """مالک (ادمین) یا کارمند"""
    if user.role not in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(status_code=403, detail="فقط کارمندان به این بخش دسترسی دارند")
    return user


# کلیدها از کاتالوگ مرکزی می‌آیند تا بک‌اند و فرانت‌اند همیشه هم‌خوان بمانند.
STAFF_PERMISSIONS = set(ALL_PERMISSION_KEYS)


def staff_permissions(user: User) -> dict:
    """دسترسی‌های کارمند از permissions_json — مالک (ادمین) همیشه همه را دارد.

    دادهٔ قدیمی با مهاجرت کلیدهای منسوخ خوانده می‌شود تا دسترسیِ قبلاً داده‌شده
    بی‌صدا از بین نرود.
    """
    if user.role == UserRole.ADMIN:
        return {k: True for k in ALL_PERMISSION_KEYS}
    if user.role != UserRole.SUPPORT:
        return {}
    import json

    try:
        raw = json.loads(user.permissions_json or "{}")
    except Exception:  # noqa
        raw = {}
    migrated = normalize_permissions(raw)
    return {k: bool(migrated.get(k, False)) for k in ALL_PERMISSION_KEYS}


def require_permission(perm: str):
    """وابسته به نقش: ادمین همیشه، کارمند در صورت داشتن دسترسی.

    پیام خطا نام همان بخش را می‌آورد تا کارمند بداند دقیقاً چه چیزی را ندارد.
    """
    label = PERMISSION_LABELS.get(perm, perm)

    async def checker(user: User = Depends(get_current_staff)) -> User:
        perms = staff_permissions(user)
        if not perms.get(perm, False):
            raise HTTPException(
                status_code=403,
                detail=f"دسترسی «{label}» برای شما فعال نیست",
            )
        return user

    return checker


def generate_otp() -> str:
    return f"{secrets.randbelow(100000):05d}"
