"""چت اختصاصی سفارش - پیام‌ها فقط اضافه می‌شوند و حذف نمی‌شوند."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.chat import Conversation, Message
from app.models.order import Order
from app.models.user import User, UserRole
from app.services import notify
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/orders/{order_id}/chat", tags=["chat"])


async def _get_conversation(order_id: int, user: User, db: AsyncSession) -> Conversation:
    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    is_party = user.id in (order.customer_id, order.operator_id)
    is_staff = user.role in (UserRole.ADMIN, UserRole.SUPPORT)
    if not (is_party or is_staff):
        raise HTTPException(403, "دسترسی مجاز نیست")
    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order_id))
    if conv is None:
        raise HTTPException(404, "چت هنوز آغاز نشده است")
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
    if not _can_send(user, conv):
        raise HTTPException(403, "ارسال پیام فقط برای طرفین سفارش")
    if not body.strip() and file is None:
        raise HTTPException(400, "پیام خالی است")

    file_url = file_name = None
    if file is not None:
        file_url = await save_upload(file, subdir=f"chat/{order_id}")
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
    await db.commit()
    await db.refresh(msg)

    data = _msg_dict(msg)
    await notify.emit_message_new(order_id, data)
    return data


def _msg_dict(m: Message) -> dict:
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
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }
