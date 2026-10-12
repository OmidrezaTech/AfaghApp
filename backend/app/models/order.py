from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


class OrderStatus(str, enum.Enum):
    CREATED = "created"                     # ثبت شد
    ACCEPTED = "accepted"                   # اپراتور قبول کرد
    INVOICED = "invoiced"                   # فاکتور صادر شد
    PAID = "paid"                           # پرداخت تایید شد (پول در صندوق)
    IN_PROGRESS = "in_progress"             # در حال انجام
    DELIVERED = "delivered"                 # تحویل داده شد
    COMPLETED = "completed"                 # تکمیل شد (تایید نهایی + آزادسازی)
    DISPUTED = "disputed"                   # شکایت ثبت شده
    CANCELLED = "cancelled"


class Order(Base, TimestampMixin):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    operator_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # نوع خدمت انتخابی مشتری (از نرخنامه ادمین) - اختیاری تا کار سفارشی هم قابل ثبت باشد
    service_type_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("service_types.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(200), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    location: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    attachment_file: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    status: Mapped[OrderStatus] = mapped_column(
        Enum(OrderStatus), default=OrderStatus.CREATED, index=True
    )

    # مالی (جمع کل فاکتور)
    amount: Mapped[int] = mapped_column(BigInteger, default=0)        # مبلغ فاکتور
    commission: Mapped[int] = mapped_column(BigInteger, default=0)    # سهم پلتفرم
    operator_amount: Mapped[int] = mapped_column(BigInteger, default=0)  # خالص اپراتور
    # امتیاز مشتری به اپراتور — نیم‌امتیاز هم پذیرفته می‌شود (۰٫۵ تا ۵)
    rating: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    # امتیاز اپراتور به مشتری (نیم‌امتیاز هم پذیرفته می‌شود) + نظر کوتاه
    customer_rating: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    customer_rating_comment: Mapped[str] = mapped_column(String(500), default="")

    # اپراتور مربوط به موسسه؟
    institute_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("institutes.id", ondelete="SET NULL"), nullable=True
    )

    customer = relationship("User", foreign_keys=[customer_id], lazy="selectin")
    operator = relationship("User", foreign_keys=[operator_id], lazy="selectin")
    service_type = relationship("ServiceType", lazy="selectin")


class OrderStatusLog(Base):
    __tablename__ = "order_status_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    from_status: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    to_status: Mapped[str] = mapped_column(String(30))
    by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class OrderReject(Base):
    """رد کردن درخواست توسط اپراتور/مدیر موسسه.

    سفارش ردشده فقط از صفِ همان کاربر پنهان می‌شود؛ سایر اپراتورها همچنان آن را می‌بینند.
    """

    __tablename__ = "order_rejects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (UniqueConstraint("order_id", "user_id", name="uq_order_reject"),)
