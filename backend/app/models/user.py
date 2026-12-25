from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import BigInteger, Boolean, DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


class UserRole(str, enum.Enum):
    CUSTOMER = "customer"
    OPERATOR = "operator"          # اپراتور آزاد
    INSTITUTE_MANAGER = "institute_manager"  # مدیر موسسه
    SUPPORT = "support"            # پشتیبان
    ADMIN = "admin"                # ادمین/مالک


class AccountStatus(str, enum.Enum):
    PENDING = "pending"            # در انتظار تایید ادمین
    ACTIVE = "active"
    SUSPENDED = "suspended"
    REJECTED = "rejected"


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    phone: Mapped[str] = mapped_column(String(15), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120), default="")
    national_id: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # کد ملی
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), default=UserRole.CUSTOMER)
    status: Mapped[AccountStatus] = mapped_column(
        Enum(AccountStatus), default=AccountStatus.PENDING
    )
    is_online: Mapped[bool] = mapped_column(Boolean, default=False)
    avg_rating: Mapped[float] = mapped_column(Float, default=0.0)
    rating_count: Mapped[int] = mapped_column(Integer, default=0)

    # مشخصات شخصی (پروفایل)
    address: Mapped[str] = mapped_column(String(500), default="")
    postal_code: Mapped[str] = mapped_column(String(20), default="")
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    birth_date: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # 1370/01/01

    # برای اپراتورها / موسسه‌ها
    national_card_file: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    sheba: Mapped[Optional[str]] = mapped_column(String(26), nullable=True)

    # موسسه: پول همه به این کیف پول واریز می‌شود
    institute_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("institutes.id", ondelete="SET NULL"), nullable=True
    )

    # عکس پروفایل / لوگو
    avatar_file: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # دسترسی‌های کارمند (پشتیبانی) - JSON
    permissions_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)


class Institute(Base, TimestampMixin):
    __tablename__ = "institutes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(150))
    license_file: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # جواز کسب
    manager_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[AccountStatus] = mapped_column(
        Enum(AccountStatus), default=AccountStatus.PENDING
    )
    sheba: Mapped[Optional[str]] = mapped_column(String(26), nullable=True)
    # --- فرم تاسیس ---
    founded_at: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)      # تاریخ تاسیس (شمسی YYYY/MM/DD)
    owners_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)           # لیست اسامی مالکیت
    capacity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)           # ظرفیت اپراتور
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)           # معرفی موسسه
    ownership_doc_file: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)  # سند مالکیت/اجاره‌نامه


class OperatorProfile(Base, TimestampMixin):
    __tablename__ = "operator_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    bio: Mapped[str] = mapped_column(String(500), default="")
    total_jobs: Mapped[int] = mapped_column(Integer, default=0)
    total_income: Mapped[int] = mapped_column(BigInteger, default=0)
    monthly_income: Mapped[int] = mapped_column(BigInteger, default=0)
