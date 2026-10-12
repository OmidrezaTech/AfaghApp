"""کارت‌های بانکی برای واریز به کیف پول.

چند کارت مستقل نگه‌داری می‌شود تا اگر یک کارت به مشکل بخورد (مسدودی/خرابی)
واریز روی کارت دیگری انجام شود. هر کارت مشخصات و وضعیت خودش را دارد و فقط
کارت‌های فعال به کاربران نمایش داده می‌شوند.
"""
from __future__ import annotations

from typing import Optional

from sqlalchemy import Boolean, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.base import TimestampMixin


class DepositCard(Base, TimestampMixin):
    """یک کارت بانکی برای شارژ کیف پول."""

    __tablename__ = "deposit_cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # عنوانی که کاربر می‌بیند (مثلاً «کارت اصلی»)
    title: Mapped[str] = mapped_column(String(120), default="کارت")
    # شماره ۱۶ رقمی کارت
    card_number: Mapped[str] = mapped_column(String(20), index=True)
    # نام صاحب کارت
    holder: Mapped[str] = mapped_column(String(120), default="")
    # شبا (اختیاری)
    sheba: Mapped[Optional[str]] = mapped_column(String(26), nullable=True)
    # نام بانک
    bank_name: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    # توضیح اختیاری برای کاربر (مثلاً «برای واریز بیش از ۱۰ میلیون»)
    note: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    # فقط کارت‌های فعال به کاربر نمایش داده می‌شوند
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    # ترتیب نمایش
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    @property
    def masked_number(self) -> str:
        """شماره کارت با چهار رقم آخر، برای نمایش در جاهای غیرحساس."""
        n = "".join(ch for ch in self.card_number if ch.isdigit())
        if len(n) < 8:
            return n
        return f"{n[:-4]}{'*' * 4}{n[-4:]}"