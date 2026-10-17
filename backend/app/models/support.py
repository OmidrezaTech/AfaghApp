from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


# مدل‌های تیکت حذف شدند - جایگزین: SupportConversation / SupportMessage


class SupportConversation(Base, TimestampMixin):
    """گفتگوی پشتیبانی هر کاربر با تیم پشتیبانی/مالک - جایگزین تیکت."""

    __tablename__ = "support_conversations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    # open | answered | closed
    status: Mapped[str] = mapped_column(String(15), default="open")


class SupportMessage(Base, TimestampMixin):
    """پیام چت پشتیبانی - هرگز حذف/ویرایش نمی‌شود."""

    __tablename__ = "support_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("support_conversations.id", ondelete="CASCADE"), index=True
    )
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # user | staff
    sender_role: Mapped[str] = mapped_column(String(10), default="user")
    body: Mapped[str] = mapped_column(Text, default="")
    file_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    read_by_staff: Mapped[bool] = mapped_column(Boolean, default=False)


class SupportRequest(Base, TimestampMixin):
    """A separately titled support conversation opened by a user."""

    __tablename__ = "support_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    status: Mapped[str] = mapped_column(String(15), default="open")


class SupportRequestMessage(Base, TimestampMixin):
    """Messages belonging to one titled support request."""

    __tablename__ = "support_request_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("support_requests.id", ondelete="CASCADE"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    sender_role: Mapped[str] = mapped_column(String(10), default="user")
    body: Mapped[str] = mapped_column(Text, default="")
    file_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    read_by_staff: Mapped[bool] = mapped_column(Boolean, default=False)


class ComplaintStatus(str, enum.Enum):
    OPEN = "open"
    UNDER_REVIEW = "under_review"
    RESOLVED = "resolved"
    REJECTED = "rejected"


class Complaint(Base, TimestampMixin):
    """شکایت مشتری علیه اپراتور یا بالعکس"""

    __tablename__ = "complaints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    filed_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    against_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[ComplaintStatus] = mapped_column(
        Enum(ComplaintStatus), default=ComplaintStatus.OPEN
    )
    resolved_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # دفاعیه طرف مقابل (اپراتور یا موسسه) — فقط یک‌بار ثبت می‌شود و پس از آن قفل است
    defense_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    defense_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    defense_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class ComplaintItemVerdict(Base):
    """رأی داور به یک قلم فاکتور.

    داوری بر اساس فاکتور است: ممکن است از ۴ قلم، ۳ قلم درست انجام شده باشد و
    فقط یکی مورد شکایت باشد. برای هر قلم یک ردیف جداگانه ثبت می‌شود تا مشخص
    باشد کدام بخش از مبلغ به اپراتور تعلق دارد و کدام به مشتری برمی‌گردد.

    verdict: ok (درست انجام شده) | disputed (مورد شکایت)
    operator_percent: درصدی از مبلغ همان قلم که به اپراتور می‌رسد (۰ تا ۱۰۰)
    """

    __tablename__ = "complaint_item_verdicts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    complaint_id: Mapped[int] = mapped_column(
        ForeignKey("complaints.id", ondelete="CASCADE"), index=True
    )
    invoice_item_id: Mapped[int] = mapped_column(
        ForeignKey("invoice_items.id", ondelete="CASCADE")
    )
    verdict: Mapped[str] = mapped_column(String(20), default="ok")  # ok | disputed
    operator_percent: Mapped[int] = mapped_column(Integer, default=100)
    # مبالغ نهایی همان قلم (برای تسویه)
    operator_share: Mapped[int] = mapped_column(Integer, default=0)
    customer_share: Mapped[int] = mapped_column(Integer, default=0)
    note: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Dispute(Base, TimestampMixin):
    """داوری پشتیبان/ادمین روی یک سفارشِ در اختلاف"""

    __tablename__ = "disputes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    complaint_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("complaints.id", ondelete="SET NULL"), nullable=True
    )
    opened_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    verdict: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # refund_customer | release_operator | split — مقدار کوتاه؛ مبالغ تقسیم‌شده
    # در complaint_item_verdicts ذخیره می‌شوند، نه در این ستون
    outcome: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    decided_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
