"""بانک مدارک مشتری — فرم‌های اطلاعاتی و فایل‌ها برای استفاده‌ی دوباره."""
from __future__ import annotations

from typing import Optional

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.base import TimestampMixin


class VaultItem(Base, TimestampMixin):
    """یک قلم در بانک مدارک مشتری.

    دو نوع قلم وجود دارد و با «مقدار خالی بودن فایل» از هم تفکیک می‌شوند:
      - info: فیلد اطلاعاتی (مثل «کد ملی» = ...) که داخل گروه دسته‌بندی می‌شود
      - file: فایل مدرک (مثل «تصویر کارت ملی») که برای اپراتور ارسال می‌شود
    """

    __tablename__ = "vault_items"
    __table_args__ = (Index("ix_vault_user_group", "user_id", "group_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # صاحب بانک (مشتری)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # گروه/دسته‌ی نمایشی: «اطلاعات هویتی»، «اطلاعات بانکی»، «مدارک» و...
    group_name: Mapped[str] = mapped_column(String(60), default="عمومی", index=True)
    # برچسب فیلد یا نام فایل
    label: Mapped[str] = mapped_column(String(120))
    # مقدار فیلد اطلاعاتی
    value: Mapped[str] = mapped_column(Text, default="")
    # فایل مدرک (اختیاری)
    file_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # آیا این قلم برای اپراتور ارسال شده است (آخرین وضعیت اشتراک)
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False, index=True)

    @property
    def kind(self) -> str:
        return "file" if self.file_url else "info"
