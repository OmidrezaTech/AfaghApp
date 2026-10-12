from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


class Invoice(Base, TimestampMixin):
    """فاکتور چنداقلامی - مجموع آیتم‌ها + کمیسیون"""

    __tablename__ = "invoices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    amount: Mapped[int] = mapped_column(BigInteger)  # جمع کل
    commission: Mapped[int] = mapped_column(BigInteger, default=0)
    operator_amount: Mapped[Optional[int]] = mapped_column(BigInteger, default=0)
    note: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(20), default="issued")  # issued|paid|cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    items = relationship(
        "InvoiceItem", back_populates="invoice", cascade="all, delete-orphan",
        lazy="selectin",
    )


class InvoiceItem(Base):
    """آیتم فاکتور - منتسب به یک زیرخدمت نرخنامه (یا آیتم دستی)."""

    __tablename__ = "invoice_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    invoice_id: Mapped[int] = mapped_column(
        ForeignKey("invoices.id", ondelete="CASCADE"), index=True
    )
    service_item_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("service_items.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(300))
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    unit_price: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    note: Mapped[str] = mapped_column(String(500), default="")  # توضیح اپراتور برای این زیرخدمت

    invoice = relationship("Invoice", back_populates="items")


class PaymentReceipt(Base, TimestampMixin):
    """رسید کارت‌به‌کارت آپلود شده توسط مشتری"""

    __tablename__ = "payment_receipts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    invoice_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("invoices.id", ondelete="SET NULL"), nullable=True
    )
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    file_url: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending|approved|rejected
    reviewed_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)


class Transaction(Base, TimestampMixin):
    """هر گردش مالی - کیف پول مشتری/اپراتور/موسسه/پلتفرم"""

    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    order_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("orders.id", ondelete="SET NULL"), nullable=True
    )
    # escrow | commission | operator_credit | institute_credit | settlement
    kind: Mapped[str] = mapped_column(String(30))
    amount: Mapped[int] = mapped_column(BigInteger)
    description: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class WalletCharge(Base, TimestampMixin):
    """درخواست شارژ کیف پول مشتری (یا هر نقش) - کارت‌به‌کارت + رسید → تایید ادمین.

    status: pending | approved | rejected

    مبلغی که کاربر اعلام کرده ممکن است با مبلغ واقعی واریزی فرق داشته باشد؛ ادمین
    می‌تواند `amount` را اصلاح کند. مبلغ اولیه در `original_amount` حفظ می‌شود
    (۰ یعنی هنوز اصلاح نشده و مقدار `amount` همان مبلغ اعلامی کاربر است).
    """

    __tablename__ = "wallet_charges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    # مبلغ اعلامی کاربر (پس از اصلاح ادمین دست‌نخورده می‌ماند) - ۰ = اصلاح نشده
    original_amount: Mapped[int] = mapped_column(BigInteger, default=0)
    amount_edited_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    receipt_file: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20), default="pending")
    reviewed_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    transaction_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class Settlement(Base, TimestampMixin):
    """درخواست تسویه اپراتور/موسسه"""

    __tablename__ = "settlements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    amount: Mapped[int] = mapped_column(BigInteger)
    sheba: Mapped[str] = mapped_column(String(26))
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending|paid|rejected
    reviewed_by: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
