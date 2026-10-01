"""رسید کارت‌به‌کارت مشتری و تایید ادمین."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_admin, get_current_user
from app.database import get_db
from app.models.order import Order, OrderStatus
from app.models.payment import PaymentReceipt, Transaction
from app.models.user import User, UserRole
from app.services import notify, wallet
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/payments", tags=["payments"])


@router.post("/orders/{order_id}/receipt")
async def upload_receipt(
    order_id: int,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if order.customer_id != user.id:
        raise HTTPException(403, "فقط مشتری سفارش")
    if order.status not in (OrderStatus.INVOICED, OrderStatus.PAID):
        raise HTTPException(400, "در این مرحله رسیدی برای پرداخت وجود ندارد")

    url = await save_upload(file, subdir=f"receipts/{order_id}")
    receipt = PaymentReceipt(
        order_id=order.id, uploaded_by=user.id, file_url=url, status="pending"
    )
    db.add(receipt)
    await db.commit()
    await db.refresh(receipt)

    await notify.emit_to_staff("receipt:new", {"orderId": order.id, "receiptId": receipt.id})
    return {"ok": True, "receiptId": receipt.id, "fileUrl": url}


@router.get("/receipts/pending")
async def pending_receipts(admin: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    rows = (
        (
            await db.execute(
                select(PaymentReceipt)
                .where(PaymentReceipt.status == "pending")
                .order_by(PaymentReceipt.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    out = []
    for r in rows:
        out.append(
            {
                "id": r.id,
                "orderId": r.order_id,
                "fileUrl": r.file_url,
                "status": r.status,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
        )
    return out


class ReviewIn(BaseModel):
    approve: bool
    note: str = ""


@router.post("/receipts/{receipt_id}/review")
async def review_receipt(
    receipt_id: int,
    body: ReviewIn,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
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
            # ثبت پول در صندوق امانی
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
