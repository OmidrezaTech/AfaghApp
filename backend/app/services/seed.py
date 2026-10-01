"""مقادیر اولیه: تنظیمات کلان، نوع خدمات + نرخنامه نمونه، ادمین پیش‌فرض."""
from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.services import ServiceItem, ServiceType
from app.models.settings import SystemSetting
from app.models.user import AccountStatus, User, UserRole

logger = logging.getLogger("afagh.seed")

DEFAULT_SETTINGS: list[tuple[str, str, str, bool]] = [
    ("operator_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون اپراتور آزاد", True),
    ("institute_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون موسسه", True),
    ("admin_card_number", settings.ADMIN_CARD_NUMBER, "شماره کارت ادمین (کارت‌به‌کارت)", True),
    ("admin_card_holder", settings.ADMIN_CARD_HOLDER, "نام صاحب کارت", True),
    ("admin_sheba", settings.ADMIN_SHEBA, "شماره شبا تسویه (غیرفعال - نمایشی)", True),
    ("support_phone", "021-0000000", "تلفن پشتیبانی", True),
    ("app_title", "آفاق‌اپ", "عنوان سایت", True),
]

# نرخنامه نمونه - مالک می‌تواند از پنل ادمین ویرایش/حذف/اضافه کند
SAMPLE_SERVICES: list[tuple[str, list[tuple[str, int]]]] = [
    ("امور مالیاتی", [("استعلام مالیاتی", 150000), ("تنظیم اظهارنامه", 800000)]),
    ("امور خودرو", [("استعلام خلافی", 150000), ("تعویض پلاک", 500000)]),
    ("ثبت شرکت", [("ثبت شرکت جدید", 2500000), ("تغییرات ثبتی", 900000)]),
]


async def seed_defaults(db: AsyncSession) -> None:
    # تنظیمات
    for key, value, label, is_public in DEFAULT_SETTINGS:
        existing = await db.scalar(select(SystemSetting).where(SystemSetting.key == key))
        if existing is None:
            db.add(SystemSetting(key=key, value=value, label=label, is_public=is_public))

    # نرخنامه نمونه (اگر خالی باشد)
    has_types = await db.scalar(select(ServiceType).limit(1))
    if has_types is None:
        for sort, (tname, items) in enumerate(SAMPLE_SERVICES):
            t = ServiceType(name=tname, sort_order=sort, is_active=True)
            db.add(t)
            await db.flush()
            for isort, (iname, price) in enumerate(items):
                db.add(ServiceItem(service_type_id=t.id, name=iname, base_price=price, sort_order=isort))
        logger.info("نرخنامه نمونه ساخته شد")

    # ادمین پیش‌فرض
    admin = await db.scalar(select(User).where(User.role == UserRole.ADMIN))
    if admin is None:
        db.add(
            User(
                phone="09120000000",
                full_name="مدیر سیستم",
                role=UserRole.ADMIN,
                status=AccountStatus.ACTIVE,
            )
        )

    await db.commit()
    logger.info("✅ Seed انجام شد")
