"""چت پشتیبانی - گفتگوی مستقیم هر کاربر با تیم پشتیبانی/مالک + داوری شکایات.

تیکت حذف شد؛ هر کاربر یک گفتگوی پشتیبانی دارد (SupportConversation) که پیام‌هایش
در SupportMessage نگهداری می‌شود - مشابه پیام‌رسان.
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_staff, get_current_user
from app.database import get_db
from app.models.order import Order, OrderStatus
from app.models.support import Complaint, ComplaintStatus, Dispute, SupportConversation, SupportMessage
from app.models.user import User, UserRole
from app.services import notify
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/support", tags=["support"])


async def _get_or_create_conversation(db: AsyncSession, user_id: int) -> SupportConversation:
    conv = await db.scalar(
        select(SupportConversation).where(SupportConversation.user_id == user_id)
    )
    if conv is None:
        conv = SupportConversation(user_id=user_id, status="open")
        db.add(conv)
        await db.flush()
    return conv


def _msg_dict(m: SupportMessage) -> dict:
    return {
        "id": m.id,
        "conversationId": m.conversation_id,
        "senderId": m.sender_id,
        "senderRole": m.sender_role,
        "body": m.body,
        "fileUrl": m.file_url,
        "fileName": m.file_name,
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }


async def _conversation_payload(db: AsyncSession, conv: SupportConversation, user: User) -> dict:
    other = await db.get(User, conv.user_id)
    last = (
        await db.scalar(
            select(SupportMessage)
            .where(SupportMessage.conversation_id == conv.id)
            .order_by(SupportMessage.id.desc())
        )
    )
    unread = (
        await db.scalar(
            select(SupportMessage)
            .where(
                SupportMessage.conversation_id == conv.id,
                SupportMessage.sender_role != "staff",
                SupportMessage.read_by_staff == False,  # noqa: E712
            )
            .order_by(SupportMessage.id.desc())
        )
    )
    return {
        "id": conv.id,
        "userId": conv.user_id,
        "userName": other.full_name if other else None,
        "userPhone": other.phone if other else None,
        "userRole": other.role.value if other else None,
        "status": conv.status,
        "lastMessage": last.body if last else None,
        "lastMessageAt": last.created_at.isoformat() if last else None,
        "hasUnread": unread is not None,
        "createdAt": conv.created_at.isoformat() if conv.created_at else None,
    }


# ---------- سمت کاربر ----------


@router.get("/conversation")
async def my_support_chat(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    """گفتگوی پشتیبانی من (برای همه نقش‌ها به‌جز پشتیبان/مالک که list را می‌بینند)."""
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(403, "برای تیم پشتیبانی از /api/support/conversations استفاده کنید")
    conv = await _get_or_create_conversation(db, user.id)
    await db.commit()
    return await _conversation_payload(db, conv, user)


@router.get("/conversation/messages")
async def my_support_messages(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(403, "برای تیم پشتیبانی از /api/support/conversations/{id}/messages")
    conv = await _get_or_create_conversation(db, user.id)
    rows = (
        (
            await db.execute(
                select(SupportMessage)
                .where(SupportMessage.conversation_id == conv.id)
                .order_by(SupportMessage.id)
            )
        )
        .scalars()
        .all()
    )
    await db.commit()
    return [_msg_dict(m) for m in rows]


@router.post("/conversation/messages")
async def send_support_message(
    body: str = Form(""),
    file: UploadFile | None = File(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """کاربر پیام می‌دهد → اطلاع به staff."""
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(403, "برای تیم پشتیبانی مسیر دیگری وجود دارد")
    if not body.strip() and file is None:
        raise HTTPException(400, "پیام خالی است")

    conv = await _get_or_create_conversation(db, user.id)

    file_url = file_name = None
    if file is not None:
        file_url = await save_upload(file, subdir=f"support/{user.id}")
        file_name = file.filename

    msg = SupportMessage(
        conversation_id=conv.id,
        sender_id=user.id,
        sender_role="user",
        body=body.strip(),
        file_url=file_url,
        file_name=file_name,
    )
    conv.status = "open"
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    await notify.emit_to_staff("support:new-message", {
        "conversationId": conv.id,
        "userId": user.id,
        "userName": user.full_name,
        "messageId": msg.id,
    })
    return _msg_dict(msg)


# ---------- سمت پشتیبانی/مالک ----------


@router.get("/conversations")
async def list_conversations(
    staff: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)
):
    """لیست گفتگوهای پشتیبانی — بهینه: کاربران/آخرین پیام/ناخوانده با ۳ کوئری (بدون N+1)."""
    rows = (
        (
            await db.execute(
                select(SupportConversation)
                .order_by(SupportConversation.updated_at.desc())
                .limit(200)
            )
        )
        .scalars()
        .all()
    )
    if not rows:
        return []

    conv_ids = [c.id for c in rows]

    # کاربران در یک کوئری
    user_ids = {c.user_id for c in rows}
    users_map: dict[int, User] = {}
    if user_ids:
        users_map = {
            u.id: u
            for u in (
                (await db.execute(select(User).where(User.id.in_(user_ids)))).scalars().all()
            )
        }

    # آخرین پیام هر گفتگو در یک کوئری
    last_ids = (
        (
            await db.execute(
                select(func.max(SupportMessage.id))
                .where(SupportMessage.conversation_id.in_(conv_ids))
                .group_by(SupportMessage.conversation_id)
            )
        )
        .scalars()
        .all()
    )
    last_map: dict[int, SupportMessage] = {}
    if last_ids:
        last_map = {
            m.conversation_id: m
            for m in (
                (
                    await db.execute(
                        select(SupportMessage).where(SupportMessage.id.in_(last_ids))
                    )
                )
                .scalars()
                .all()
            )
        }

    # گفتگوهای دارای پیام ناخوانده در یک کوئری
    unread_ids = set(
        (
            await db.execute(
                select(SupportMessage.conversation_id)
                .where(
                    SupportMessage.conversation_id.in_(conv_ids),
                    SupportMessage.sender_role != "staff",
                    SupportMessage.read_by_staff == False,  # noqa: E712
                )
                .group_by(SupportMessage.conversation_id)
            )
        )
        .scalars()
        .all()
    )

    out = []
    for c in rows:
        other = users_map.get(c.user_id)
        last = last_map.get(c.id)
        out.append(
            {
                "id": c.id,
                "userId": c.user_id,
                "userName": other.full_name if other else None,
                "userPhone": other.phone if other else None,
                "userRole": other.role.value if other else None,
                "status": c.status,
                "lastMessage": last.body if last else None,
                "lastMessageAt": last.created_at.isoformat() if last else None,
                "hasUnread": c.id in unread_ids,
                "createdAt": c.created_at.isoformat() if c.created_at else None,
            }
        )
    return out


@router.get("/conversations/{conversation_id}/messages")
async def conversation_messages(
    conversation_id: int,
    staff: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    conv = await db.get(SupportConversation, conversation_id)
    if conv is None:
        raise HTTPException(404, "گفتگو یافت نشد")
    rows = (
        (
            await db.execute(
                select(SupportMessage)
                .where(SupportMessage.conversation_id == conv.id)
                .order_by(SupportMessage.id)
            )
        )
        .scalars()
        .all()
    )
    # علامت‌گذاری پیام‌های کاربر به‌عنوان خوانده‌شده
    for m in rows:
        if m.sender_role == "user" and not m.read_by_staff:
            m.read_by_staff = True
    await db.commit()
    return [_msg_dict(m) for m in rows]


@router.post("/conversations/{conversation_id}/messages")
async def staff_reply(
    conversation_id: int,
    body: str = Form(""),
    file: UploadFile | None = File(None),
    staff: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    if not body.strip() and file is None:
        raise HTTPException(400, "پیام خالی است")
    conv = await db.get(SupportConversation, conversation_id)
    if conv is None:
        raise HTTPException(404, "گفتگو یافت نشد")

    file_url = file_name = None
    if file is not None:
        file_url = await save_upload(file, subdir=f"support/{conv.user_id}")
        file_name = file.filename

    msg = SupportMessage(
        conversation_id=conv.id,
        sender_id=staff.id,
        sender_role="staff",
        body=body.strip(),
        file_url=file_url,
        file_name=file_name,
    )
    conv.status = "answered"
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    await notify.emit_to_user(conv.user_id, "support:new-message", {
        "conversationId": conv.id,
        "messageId": msg.id,
        "fromSupport": True,
    })
    return _msg_dict(msg)


class SetConvStatus(BaseModel):
    status: str  # open | answered | closed


@router.post("/conversations/{conversation_id}/status")
async def set_conversation_status(
    conversation_id: int,
    body: SetConvStatus,
    staff: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    conv = await db.get(SupportConversation, conversation_id)
    if conv is None:
        raise HTTPException(404, "گفتگو یافت نشد")
    if body.status not in ("open", "answered", "closed"):
        raise HTTPException(400, "وضعیت نامعتبر")
    conv.status = body.status
    await db.commit()
    return {"ok": True, "status": conv.status}


# ---------- شکایات و داوری (staff) ----------


@router.get("/complaints")
async def list_complaints(
    staff: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)
):
    rows = ((await db.execute(select(Complaint).order_by(Complaint.id.desc()))).scalars().all())
    out = []
    for c in rows:
        order = await db.get(Order, c.order_id)
        # دفاعیه طرف مقابل برای داوری ضروری است
        defender = await db.get(User, c.defense_by) if c.defense_by else None
        out.append(
            {
                "id": c.id,
                "orderId": c.order_id,
                "filedBy": c.filed_by,
                "againstUserId": c.against_user_id,
                "reason": c.reason,
                "status": c.status.value,
                "orderStatus": order.status.value if order else None,
                "orderAmount": order.amount if order else 0,
                "defenseText": c.defense_text,
                "defenseByName": defender.full_name if defender else None,
                "defenseAt": c.defense_at.isoformat() if c.defense_at else None,
                "createdAt": c.created_at.isoformat() if c.created_at else None,
            }
        )
    return out


class VerdictIn(BaseModel):
    """outcome: refund_customer | release_operator | split"""

    outcome: str
    verdict: str


@router.post("/complaints/{complaint_id}/verdict")
async def issue_verdict(
    complaint_id: int,
    body: VerdictIn,
    staff: User = Depends(get_current_staff),
    db: AsyncSession = Depends(get_db),
):
    from app.core.security import staff_permissions

    # داوری مالی فقط با دسترسی complaints
    if not staff_permissions(staff).get("complaints", False):
        raise HTTPException(403, "دسترسی داوری ندارید")

    complaint = await db.get(Complaint, complaint_id)
    if complaint is None:
        raise HTTPException(404, "شکایت یافت نشد")
    if complaint.status == ComplaintStatus.RESOLVED:
        raise HTTPException(400, "این شکایت بسته شده است")
    if body.outcome not in ("refund_customer", "release_operator", "split"):
        raise HTTPException(400, "رأی نامعتبر")

    order = await db.get(Order, complaint.order_id)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")

    # رأی ثبت می‌شود؛ اجرای مالی فقط توسط ادمین انجام می‌شود
    complaint.status = ComplaintStatus.RESOLVED
    complaint.resolved_by = staff.id

    dispute = Dispute(
        order_id=order.id,
        complaint_id=complaint.id,
        opened_by=staff.id,
        verdict=body.verdict.strip(),
        outcome=body.outcome,
        decided_by=staff.id,
        decided_at=datetime.now(timezone.utc),
    )
    db.add(dispute)

    # اجرای رأی
    if staff.role == UserRole.ADMIN:
        from app.routers.support import _apply_outcome

        await _apply_outcome(db, order, body.outcome)
        await db.commit()
    else:
        # پشتیبان: رأی ثبت می‌شود و برای اجرا به ادمین ارجاع می‌شود
        await notify.emit_to_staff(
            "verdict:needs-execution",
            {"orderId": order.id, "outcome": body.outcome, "by": staff.full_name},
        )
        await db.commit()

    return {"ok": True, "outcome": body.outcome, "executed": staff.role == UserRole.ADMIN}


async def _apply_outcome(db: AsyncSession, order: Order, outcome: str) -> None:
    if outcome == "refund_customer":
        order.status = OrderStatus.CANCELLED
        # برگشت پول به کیف پول مشتری
        if order.customer_id and order.amount > 0:
            from app.services import wallet as wallet_svc

            await wallet_svc.add_transaction(
                db,
                order.customer_id,
                order.id,
                "wallet_refund",
                order.amount,
                f"برگشت وجه سفارش #{order.id} به کیف پول طبق رأی داوری",
            )
    elif outcome == "release_operator":
        order.status = OrderStatus.COMPLETED
        if order.operator_id:
            from app.services import wallet as wallet_svc

            await wallet_svc.release_escrow_to_operator(
                db, order.id, order.operator_id, order.institute_id, order.operator_amount
            )
            await wallet_svc.add_transaction(db, None, order.id, "commission", order.commission, "کمیسیون پلتفرم (رأی داوری)")
    else:  # split
        order.status = OrderStatus.COMPLETED
        half = (order.operator_amount or 0) // 2
        if order.operator_id:
            from app.services import wallet as wallet_svc

            await wallet_svc.release_escrow_to_operator(db, order.id, order.operator_id, order.institute_id, half)
