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

from app.core.security import get_current_user, require_permission
from app.database import get_db
from app.models.order import Order, OrderStatus
from app.models.support import Complaint, ComplaintStatus, Dispute, SupportConversation, SupportMessage, SupportRequest, SupportRequestMessage
from app.models.user import User, UserRole
from app.services import notify
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/support", tags=["support"])


def _request_message_dict(m: SupportRequestMessage) -> dict:
    return {"id": m.id, "conversationId": m.request_id, "senderId": m.sender_id,
            "senderRole": m.sender_role, "body": m.body, "fileUrl": m.file_url,
            "fileName": m.file_name, "createdAt": m.created_at.isoformat() if m.created_at else None}


async def _request_payload(db: AsyncSession, request: SupportRequest, viewer: User | None = None) -> dict:
    person = await db.get(User, request.user_id)
    last = await db.scalar(select(SupportRequestMessage).where(
        SupportRequestMessage.request_id == request.id).order_by(SupportRequestMessage.id.desc()))
    unread_sender = "staff" if viewer and viewer.role not in (UserRole.ADMIN, UserRole.SUPPORT) else "user"
    unread = await db.scalar(select(SupportRequestMessage.id).where(
        SupportRequestMessage.request_id == request.id,
        SupportRequestMessage.sender_role == unread_sender,
        SupportRequestMessage.read_by_staff == False).limit(1))  # noqa: E712
    return {"id": request.id, "userId": request.user_id,
            "userName": person.full_name if person else None,
            "userPhone": person.phone if person else None,
            "userRole": person.role.value if person else None,
            "title": request.title, "status": request.status,
            "lastMessage": last.body if last else None,
            "lastMessageAt": last.created_at.isoformat() if last and last.created_at else None,
            "hasUnread": unread is not None}


@router.get("/requests")
async def list_support_requests(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    query = select(SupportRequest).order_by(SupportRequest.updated_at.desc())
    if user.role not in (UserRole.ADMIN, UserRole.SUPPORT):
        query = query.where(SupportRequest.user_id == user.id)
    else:
        import json
        perms = json.loads(user.permissions_json or "{}") if user.role == UserRole.SUPPORT else {"chats": True}
        if not perms.get("chats"):
            raise HTTPException(403, "دسترسی گفتگوها را ندارید")
    rows = (await db.execute(query.limit(300))).scalars().all()
    return [await _request_payload(db, row, user) for row in rows]


class NewSupportRequest(BaseModel):
    title: str
    body: str


@router.post("/requests", status_code=201)
async def create_support_request(data: NewSupportRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(403, "کارکنان نمی‌توانند درخواست پشتیبانی ثبت کنند")
    title, body = data.title.strip(), data.body.strip()
    if not title or not body:
        raise HTTPException(400, "عنوان و شرح درخواست الزامی است")
    if len(title) > 160 or len(body) > 5000:
        raise HTTPException(400, "عنوان یا شرح درخواست بیش از حد طولانی است")
    req = SupportRequest(user_id=user.id, title=title, status="open")
    db.add(req)
    await db.flush()
    db.add(SupportRequestMessage(request_id=req.id, sender_id=user.id, sender_role="user", body=body))
    await db.commit()
    await db.refresh(req)
    await notify.emit_to_staff("support:new-message", {"conversationId": req.id, "userId": user.id, "userName": user.full_name})
    return await _request_payload(db, req, user)


@router.get("/requests/{request_id}/messages")
async def support_request_messages(request_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    req = await db.get(SupportRequest, request_id)
    if req is None:
        raise HTTPException(404, "گفتگو پیدا نشد")
    is_staff = user.role in (UserRole.ADMIN, UserRole.SUPPORT)
    if not is_staff and req.user_id != user.id:
        raise HTTPException(404, "گفتگو پیدا نشد")
    rows = (await db.execute(select(SupportRequestMessage).where(
        SupportRequestMessage.request_id == req.id).order_by(SupportRequestMessage.id))).scalars().all()
    if is_staff:
        import json
        perms = json.loads(user.permissions_json or "{}") if user.role == UserRole.SUPPORT else {"chats": True}
        if not perms.get("chats"):
            raise HTTPException(403, "دسترسی گفتگوها را ندارید")
        for msg in rows:
            if msg.sender_role == "user": msg.read_by_staff = True
        await db.commit()
    return [_request_message_dict(m) for m in rows]


@router.post("/requests/{request_id}/messages")
async def send_support_request_message(request_id: int, body: str = Form(""), file: UploadFile | None = File(None), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    req = await db.get(SupportRequest, request_id)
    if req is None:
        raise HTTPException(404, "گفتگو پیدا نشد")
    is_staff = user.role in (UserRole.ADMIN, UserRole.SUPPORT)
    if not is_staff and req.user_id != user.id:
        raise HTTPException(404, "گفتگو پیدا نشد")
    if is_staff:
        import json
        perms = json.loads(user.permissions_json or "{}") if user.role == UserRole.SUPPORT else {"chats": True}
        if not perms.get("chats"):
            raise HTTPException(403, "دسترسی گفتگوها را ندارید")
    if not body.strip() and file is None:
        raise HTTPException(400, "پیام خالی است")
    file_url = file_name = None
    if file is not None:
        file_url = await save_upload(file, subdir=f"support/{req.user_id}")
        file_name = file.filename
    role = "staff" if is_staff else "user"
    msg = SupportRequestMessage(request_id=req.id, sender_id=user.id, sender_role=role,
        body=body.strip(), file_url=file_url, file_name=file_name)
    req.status = "answered" if is_staff else "open"
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    event = {"conversationId": req.id, "messageId": msg.id, "userId": req.user_id}
    if is_staff: await notify.emit_to_user(req.user_id, "support:new-message", event)
    else: await notify.emit_to_staff("support:new-message", event)
    return _request_message_dict(msg)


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
    staff: User = Depends(require_permission("chats")), db: AsyncSession = Depends(get_db)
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
    staff: User = Depends(require_permission("chats")),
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
    staff: User = Depends(require_permission("chats")),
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
    staff: User = Depends(require_permission("chats")),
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
    staff: User = Depends(require_permission("complaints")), db: AsyncSession = Depends(get_db)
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
    """رأی قدیمی (کل مبلغ یا نصف) — کنار گذاشته شده است.

    داوری بر اساس اقلام فاکتور جایگزین شده:
    ``POST /api/admin/arbitration/{id}/decision``. نگه‌داشتن این مسیر کنار
    مسیر جدید خطر دو‌بار تسویه‌کردن پرونده را داشت، پس حذف شد.
    """

    outcome: str
    verdict: str


@router.post("/complaints/{complaint_id}/verdict", status_code=410)
async def issue_verdict(complaint_id: int, body: VerdictIn) -> None:
    raise HTTPException(
        410,
        "صدور رأی از این مسیر حذف شده است؛ داوری بر اساس اقلام فاکتور انجام می‌شود. "
        "به پنل داوری (admin/arbitration) بروید.",
    )
