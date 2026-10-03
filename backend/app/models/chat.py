from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


class Conversation(Base, TimestampMixin):
    """چت اختصاصی هر سفارش - غیرقابل حذف"""

    __tablename__ = "conversations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), unique=True
    )
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    operator_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))

    is_closed: Mapped[bool] = mapped_column(Boolean, default=False)

    order = relationship("Order", lazy="selectin")


class Message(Base, TimestampMixin):
    """پیام - هرگز حذف/ویرایش نمی‌شود"""

    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), index=True
    )
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    body: Mapped[str] = mapped_column(Text, default="")
    # عنوان پیام (مثلاً برچسب قلم بانک مدارک) که بالای متن نمایش داده می‌شود
    title: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    # توضیح کوتاه منبع/دسته (مثلاً «بانک مدارک · اطلاعات هویتی»)
    meta: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    file_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    kind: Mapped[str] = mapped_column(String(20), default="text")  # text|file|system
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
