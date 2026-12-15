"""چت اختصاصی سفارش - پیام‌ها فقط اضافه می‌شوند و حذف نمی‌شوند."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.chat import Conversation, Message
from app.models.mobile_operation import MobileOperationReceipt
from app.models.order import Order, OrderStatus
from app.models.user import User, UserRole
from app.services import notify
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/orders/{order_id}/chat", tags=["chat"])


async def _is_chat_locked(order_id: int, db: AsyncSession) -> bool:
    """بعد از شکایت یا پایان کار، تاریخچه خواندنی است و ارسال بسته می‌شود."""
    from app.models.support import Complaint, ComplaintStatus

    if order_id is None:
        return False
    order_status = await db.scalar(select(Order.status).where(Order.id == order_id))
    if order_status in (OrderStatus.DELIVERED, OrderStatus.COMPLETED, OrderStatus.DISPUTED):
        return True
    open_complaint = await db.scalar(
        select(Complaint.id).where(
            Complaint.order_id == order_id,
            Complaint.status.in_((ComplaintStatus.OPEN, ComplaintStatus.UNDER_REVIEW)),
        ).limit(1)
    )
    return open_complaint is not None


async def _get_conversation(order_id: int, user: User, db: AsyncSession) -> Conversation:
    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    is_party = user.id in (order.customer_id, order.operator_id)
    is_institute_manager = (
        user.role == UserRole.INSTITUTE_MANAGER
        and order.institute_id is not None
        and order.institute_id == user.institute_id
    )
    is_staff = user.role in (UserRole.ADMIN, UserRole.SUPPORT)
    if not (is_party or is_institute_manager or is_staff):
        raise HTTPException(403, "دسترسی مجاز نیست")
    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order_id))
    if conv is None:
        raise HTTPException(404, "اپراتور هنوز سفارش را قبول نکرده است")
    return conv


def _can_send(user: User, conv: Conversation) -> bool:
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        return False  # staff فقط خواندنی
    return user.id in (conv.customer_id, conv.operator_id)


@router.get("")
async def get_messages(order_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    conv = await _get_conversation(order_id, user, db)
    rows = (
        (
            await db.execute(
                select(Message).where(Message.conversation_id == conv.id).order_by(Message.id)
            )
        )
        .scalars()
        .all()
    )
    return [_msg_dict(m) for m in rows]


@router.post("")
async def send_message(
    order_id: int,
    body: str = Form(""),
    title: str = Form(""),
    meta: str = Form(""),
    file: UploadFile | None = File(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_conversation(order_id, user, db)
    return await _send_message(conv, user, db, body=body, title=title, meta=meta, file=file)


async def _send_message(
    conv: Conversation,
    user: User,
    db: AsyncSession,
    *,
    body: str,
    title: str = "",
    meta: str = "",
    file: UploadFile | None = None,
    receipt: MobileOperationReceipt | None = None,
):
    if not _can_send(user, conv):
        raise HTTPException(403, "ارسال پیام فقط برای طرفین سفارش")

    # با ثبت شکایت، گفتگو قفل می‌شود تا مدارک همان سکوت ثبت‌شده در پرونده بماند
    # و طرفین به صفحه شکایت هدایت شوند. قفل تا وقتی شکایت باز است باقی می‌ماند،
    # حتی اگر داور وضعیت سفارش را عوض کند.
    if await _is_chat_locked(conv.order_id, db):
        raise HTTPException(
            409, "به‌دلیل وضعیت سفارش یا ثبت شکایت، ارسال پیام در این گفتگو بسته شده است"
        )

    if not body.strip() and file is None:
        raise HTTPException(400, "پیام خالی است")

    file_url = file_name = None
    if file is not None:
        file_url = await save_upload(file, subdir=f"chat/{conv.order_id}")
        file_name = file.filename

    msg = Message(
        conversation_id=conv.id,
        sender_id=user.id,
        body=body.strip(),
        title=(title or "").strip()[:160] or None,
        meta=(meta or "").strip()[:160] or None,
        file_url=file_url,
        file_name=file_name,
        kind="file" if file else "text",
    )
    db.add(msg)
    if receipt is not None:
        await db.flush()
        receipt.entity_id = msg.id
    await db.commit()
    await db.refresh(msg)

    data = _msg_dict(msg)
    await notify.emit_message_new(conv.order_id, data, [conv.customer_id, conv.operator_id])
    return data


def _msg_dict(m: Message) -> dict:
    payload = None
    if m.data:
        try:
            payload = json.loads(m.data)
        except (TypeError, ValueError):
            payload = None
    return {
        "id": m.id,
        "conversationId": m.conversation_id,
        "senderId": m.sender_id,
        "body": m.body,
        "title": m.title,
        "meta": m.meta,
        "fileUrl": m.file_url,
        "fileName": m.file_name,
        "kind": m.kind,
        # داده ساختاریافته پیام سیستمی (اقلام فاکتور، مبلغ پرداخت و...)
        "data": payload,
        "reviewStatus": m.review_status or "none",
        "reviewNote": m.review_note,
        "reviewedAt": m.reviewed_at.isoformat() if m.reviewed_at else None,
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }


# ---------- ریویو مدرک ضمیمه‌شده توسط اپراتور ----------


class ReviewDoc(BaseModel):
    approve: bool
    note: str = ""


@router.post("/{message_id}/review")
async def review_document(
    order_id: int,
    message_id: int,
    body: ReviewDoc,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """تایید یا رد مدرکی که مشتری از بانک مدارک برای این سفارش فرستاده است.

    فقط اپراتورِ همین سفارش (یا مدیر موسسه‌ای که همین سفارش به آن وابسته است)
    می‌تواند مدرک را بررسی کند؛ فرستنده و کاربران دیگر دسترسی ندارند.
    """
    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")

    is_operator = order.operator_id == user.id
    is_institute_manager = (
        user.role == UserRole.INSTITUTE_MANAGER
        and order.institute_id is not None
        and order.institute_id == user.institute_id
    )
    if not (is_operator or is_institute_manager):
        raise HTTPException(403, "فقط اپراتور سفارش می‌تواند مدرک را بررسی کند")

    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order_id))
    if conv is None:
        raise HTTPException(404, "گفتگوی این سفارش هنوز شروع نشده است")

    msg = await db.get(Message, message_id)
    if msg is None or msg.conversation_id != conv.id:
        raise HTTPException(404, "مدرک یافت نشد")

    # فقط فایل‌های ضمیمه‌شده از بانک مدارک ریویو می‌شوند (متن‌ها نیازی ندارند)
    if not msg.file_url or msg.review_status == "none":
        raise HTTPException(400, "این پیام نیازی به بررسی ندارد")

    msg.review_status = "approved" if body.approve else "rejected"
    msg.reviewed_by = user.id
    msg.review_note = (body.note or "").strip()[:500] or None
    msg.reviewed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(msg)

    data = _msg_dict(msg)
    await notify.emit_message_review(
        order_id, data, [conv.customer_id, conv.operator_id]
    )
    return data
