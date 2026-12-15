"""مدل‌های خدمت و نرخنامه: ServiceType (نوع خدمت) + ServiceItem (زیرخدمت با قیمت)."""
from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


class ServiceType(Base, TimestampMixin):
    """نوع خدمت - فقط توسط مالک (ادمین) مدیریت می‌شود."""

    __tablename__ = "service_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    items = relationship(
        "ServiceItem", back_populates="service_type", cascade="all, delete-orphan",
        lazy="selectin",
    )


class ServiceItem(Base, TimestampMixin):
    """زیرخدمت (آیتم نرخنامه) - قیمت پایه هر کار."""

    __tablename__ = "service_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    service_type_id: Mapped[int] = mapped_column(
        ForeignKey("service_types.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    base_price: Mapped[int] = mapped_column(Integer, default=0)  # تومان
    description: Mapped[str] = mapped_column(String(500), default="")
    cover_image: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    service_type = relationship("ServiceType", back_populates="items")
