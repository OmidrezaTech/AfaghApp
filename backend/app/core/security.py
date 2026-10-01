from __future__ import annotations

import random

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models.user import AccountStatus, User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def create_access_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "role": user.role.value,
        "status": user.status.value,
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="نشست شما منقضی شده است")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=401, detail="ابتدا وارد شوید")
    payload = decode_token(credentials.credentials)
    user_id = int(payload.get("sub", 0))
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
    """ادمین یا پشتیبان"""
    if user.role not in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(status_code=403, detail="فقط تیم پشتیبانی")
    return user


STAFF_PERMISSIONS = {
    "users",       # مشاهده کاربران
    "orders",      # مشاهده سفارش‌ها
    "finance",     # بخش مالی (رسیدها/تسویه/شارژ کیف پول)
    "services",    # نرخنامه خدمات
    "support",     # چت پشتیبانی
    "tickets",
    "complaints",  # شکایات و داوری
    "settings",    # تنظیمات (مالک)
}


def staff_permissions(user: User) -> dict:
    """دسترسی‌های پشتیبان از permissions_json - ادمین (مالک) همیشه همه را دارد."""
    if user.role == UserRole.ADMIN:
        return {k: True for k in STAFF_PERMISSIONS}
    if user.role != UserRole.SUPPORT:
        return {}
    import json

    try:
        raw = json.loads(user.permissions_json or "{}")
    except Exception:  # noqa
        raw = {}
    return {k: bool(raw.get(k, False)) for k in STAFF_PERMISSIONS}


def require_permission(perm: str):
    """وابسته به نقش: ادمین همیشه، پشتیبان در صورت داشتن دسترسی."""

    async def checker(user: User = Depends(get_current_staff)) -> User:
        perms = staff_permissions(user)
        if not perms.get(perm, False):
            raise HTTPException(status_code=403, detail="دسترسی لازم را ندارید")
        return user

    return checker


def generate_otp() -> str:
    return f"{random.randint(0, 99999):05d}"
