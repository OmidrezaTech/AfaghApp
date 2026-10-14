"""پرداخت سفارش — فقط از کیف پول.

مسیر کارت‌به‌کارت سفارش به‌طور کامل حذف شده است؛ شارژ کیف پول (کارت‌به‌کارت +
رسید) در ماژول wallet باقی مانده است.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission
from app.database import get_db
from app.models.order import Order, OrderStatus
from app.models.payment import PaymentReceipt
from app.models.user import User
from app.services import notify, wallet

router = APIRouter(prefix="/api/payments", tags=["payments"])


class ReviewIn(BaseModel):
    approve: bool
    note: str = ""


@router.post("/receipts/{receipt_id}/review")
async def review_receipt(
    receipt_id: int,
    body: ReviewIn,
    admin: User = Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    """بررسی رسید کارت‌به‌کارت (فقط برای رسیدهای قدیمی که قبل از حذف این مسیر ثبت شده‌اند)."""
    receipt = await db.get(PaymentReceipt, receipt_id)
    if receipt is None:
        raise HTTPException(404, "رسید یافت نشد")
    if receipt.status != "pending":
        raise HTTPException(400, "این رسید قبلاً بررسی شده است")

    order = await db.get(Order, receipt.order_id)
    receipt.reviewed_by = admin.id
    receipt.review_note = body.note

    if body.approve:
        receipt.status = "approved"
        if order and order.status == OrderStatus.INVOICED:
            order.status = OrderStatus.PAID
            await wallet.add_transaction(
                db, None, order.id, "escrow", order.amount, "واریز تاییدشده مشتری (صندوق)"
            )
            await db.commit()
            await notify.emit_order_status(order.id, "paid")
            await notify.emit_to_user(order.customer_id, "order:paid", {"orderId": order.id})
            if order.operator_id:
                await notify.emit_to_user(
                    order.operator_id, "order:paid", {"orderId": order.id}
                )
    else:
        receipt.status = "rejected"
        await db.commit()

    return {"ok": True, "status": receipt.status}