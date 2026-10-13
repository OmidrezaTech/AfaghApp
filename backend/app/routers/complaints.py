"""پیگیری شکایت برای همه طرفین + ثبت دفاعیه.

پرونده شکایت را این‌ها می‌بینند:
  - مشتریِ شاکی (پیگیری وضعیت و رأی)
  - اپراتور/مشتریِ طرف مقابل (پیگیری + نوشتن دفاعیه)
  - مدیر موسسه‌ای که یکی از طرفین عضو آن است (پیگیری + دفاعیه)
  - ادمین/پشتیبان از مسیر /api/support/complaints (همه پرونده‌ها + داوری)
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.order import Order
from app.models.payment import InvoiceItem
from app.models.support import (
    Complaint,
    ComplaintItemVerdict,
    ComplaintStatus,
    Dispute,
)
from app.models.user import User, UserRole
from app.services import notify

router = APIRouter(prefix="/api/complaints", tags=["complaints"])

STATUS_FA = {
    "open": "ثبت شده",
    "under_review": "در حال بررسی",
    "resolved": "رسیدگی شده",
    "rejected": "رد شده",
}
OUTCOME_FA = {
    "refund_customer": "بازگشت مبلغ به مشتری",
    "release_operator": "پرداخت به اپراتور",
    "split": "تقسیم مبلغ بین طرفین",
}


async def _verdict_items(db: AsyncSession, complaint_id: int) -> list[dict]:
    """اقلام فاکتوری که مورد شکایت قرار گرفتند، با سهم نهایی هر طرف."""
    rows = (
        await db.execute(
            select(ComplaintItemVerdict, InvoiceItem)
            .join(InvoiceItem, InvoiceItem.id == ComplaintItemVerdict.invoice_item_id)
            .where(ComplaintItemVerdict.complaint_id == complaint_id)
            .order_by(InvoiceItem.id)
        )
    ).all()
    return [
        {
            "title": item.title,
            "quantity": item.quantity,
            "total": item.total,
            "verdict": v.verdict,
            "operatorPercent": v.operator_percent,
            "operatorShare": v.operator_share,
            "customerShare": v.customer_share,
            "note": v.note,
        }
        for v, item in rows
    ]


async def _order_parties(order: Order | None) -> tuple[int | None, int | None]:
    if order is None:
        return None, None
    return order.customer_id, order.operator_id


async def _visible_complaints(db: AsyncSession, user: User) -> list[Complaint]:
    """فهرست شکایت‌های قابل مشاهده برای کاربر بر اساس نقش او."""
    ids = set()

    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        rows = (await db.execute(select(Complaint).order_by(Complaint.id.desc()))).scalars().all()
        return list(rows)

    # شکایت‌هایی که خودم ثبت کرده‌ام یا علیه من بوده
    mine = (
        (
            await db.execute(
                select(Complaint).where(
                    (Complaint.filed_by == user.id) | (Complaint.against_user_id == user.id)
                )
            )
        )
        .scalars()
        .all()
    )
    ids.update(c.id for c in mine)

    # سفارش‌هایی که طرفش هستم (برای شکایت ثبت‌شده توسط طرف دیگر روی همان سفارش)
    my_orders = (
        (
            await db.execute(
                select(Order.id).where(
                    (Order.customer_id == user.id) | (Order.operator_id == user.id)
                )
            )
        )
        .scalars()
        .all()
    )
    if my_orders:
        for c in (
            (
                await db.execute(
                    select(Complaint).where(Complaint.order_id.in_(my_orders))
                )
            )
            .scalars()
            .all()
        ):
            ids.add(c.id)

    # اگر مدیر موسسه‌ام: همه شکایت‌هایی که یکی از اعضای موسسه طرفش هستند
    if user.role == UserRole.INSTITUTE_MANAGER and user.institute_id:
        member_ids = (
            (await db.execute(select(User.id).where(User.institute_id == user.institute_id))).scalars().all()
        )
        member_ids = list(member_ids)
        if member_ids:
            involved_orders = (
                (
                    await db.execute(
                        select(Order.id).where(
                            (Order.customer_id.in_(member_ids)) | (Order.operator_id.in_(member_ids))
                        )
                    )
                )
                .scalars()
                .all()
            )
            if involved_orders:
                for c in (
                    (
                        await db.execute(
                            select(Complaint).where(Complaint.order_id.in_(involved_orders))
                        )
                    )
                    .scalars()
                    .all()
                ):
                    ids.add(c.id)

    if not ids:
        return []
    rows = (
        (
            await db.execute(
                select(Complaint).where(Complaint.id.in_(list(ids))).order_by(Complaint.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return list(rows)


def _can_defend(user: User, complaint: Complaint, order: Order | None, member_ids: set[int]) -> bool:
    """آیا این کاربر می‌تواند در این پرونده دفاعیه بنویسد؟

    چون شکایت فقط مخصوص مشتری نیست و اپراتور/موسسه هم شکایت می‌کنند،
    «طرف مقابل» می‌تواند مشتری، اپراتور یا مدیر موسسه باشد.
    """
    if complaint.status in (ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED):
        return False
    # دفاعیه فقط یک‌بار ثبت می‌شود؛ بعد از آن مرحلهٔ دفاع این پرونده بسته می‌شود
    if complaint.defense_text:
        return False
    # شاکی دفاعیه نمی‌نویسد
    if complaint.filed_by == user.id:
        return False
    if order is None:
        return False
    # طرف مستقیم سفارش (مشتری یا اپراتور)
    if user.id in (order.customer_id, order.operator_id):
        return True
    # مدیر موسسه: فقط اگر یکی از طرفین سفارش عضو موسسه مدیر باشد
    if user.role == UserRole.INSTITUTE_MANAGER and member_ids:
        return bool(order.customer_id in member_ids or order.operator_id in member_ids)
    return False


@router.get("")
async def list_my_complaints(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    rows = await _visible_complaints(db, user)

    member_ids: set[int] = set()
    if user.role == UserRole.INSTITUTE_MANAGER and user.institute_id:
        member_ids = set(
            (
                (await db.execute(select(User.id).where(User.institute_id == user.institute_id))).scalars().all()
            )
        )

    out = []
    for c in rows:
        order = await db.get(Order, c.order_id)
        filer = await db.get(User, c.filed_by)
        against = await db.get(User, c.against_user_id) if c.against_user_id else None
        defender = await db.get(User, c.defense_by) if c.defense_by else None
        dispute = await db.scalar(select(Dispute).where(Dispute.complaint_id == c.id))
        customer_id, operator_id = await _order_parties(order)

        i_am = None
        if c.filed_by == user.id:
            i_am = "filer"
        elif c.against_user_id == user.id:
            i_am = "defendant"
        elif user.role == UserRole.INSTITUTE_MANAGER and member_ids and (
            customer_id in member_ids or operator_id in member_ids
        ):
            i_am = "institute"

        out.append(
            {
                "id": c.id,
                "orderId": c.order_id,
                "orderTitle": order.title if order else None,
                "orderStatus": order.status.value if order else None,
                "orderAmount": order.amount if order else 0,
                "reason": c.reason,
                "status": c.status.value,
                "statusFa": STATUS_FA.get(c.status.value, c.status.value),
                "filedById": c.filed_by,
                "filedByName": filer.full_name if filer else None,
                "againstUserId": c.against_user_id,
                "againstName": against.full_name if against else None,
                "customerName": (await db.get(User, customer_id)).full_name if customer_id else None,
                "operatorName": (await db.get(User, operator_id)).full_name if operator_id else None,
                "defenseText": c.defense_text,
                "defenseById": c.defense_by,
                "defenseByName": defender.full_name if defender else None,
                "defenseAt": c.defense_at.isoformat() if c.defense_at else None,
                "defenseLocked": bool(c.defense_text),
                "verdict": dispute.verdict if dispute else None,
                "outcome": dispute.outcome if dispute else None,
                "outcomeFa": OUTCOME_FA.get(dispute.outcome) if dispute and dispute.outcome else None,
                # نتیجه داوری قلم‌به‌قلم: هر قلم مورد شکایت با سهم هر طرف
                "verdictItems": await _verdict_items(db, c.id),
                "createdAt": c.created_at.isoformat() if c.created_at else None,
                "iAm": i_am,
                "canDefend": _can_defend(user, c, order, member_ids),
            }
        )
    return out


class DefenseIn(BaseModel):
    text: str


@router.post("/{complaint_id}/defense")
async def submit_defense(
    complaint_id: int,
    body: DefenseIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """دفاعیه طرف مقابل در برابر شکایت — فقط یک‌بار؛ پس از ثبت، پرونده بسته می‌شود."""
    text = (body.text or "").strip()
    if len(text) < 10:
        raise HTTPException(400, "متن دفاعیه را کامل بنویسید (حداقل ۱۰ کاراکتر)")

    complaint = await db.get(Complaint, complaint_id)
    if complaint is None:
        raise HTTPException(404, "شکایت یافت نشد")
    if complaint.defense_text:
        raise HTTPException(400, "دفاعیه این پرونده قبلاً ثبت شده و امکان ثبت یا ویرایش دوباره نیست")

    order = await db.get(Order, complaint.order_id)

    member_ids: set[int] = set()
    if user.role == UserRole.INSTITUTE_MANAGER and user.institute_id:
        member_ids = set(
            (
                (await db.execute(select(User.id).where(User.institute_id == user.institute_id))).scalars().all()
            )
        )
    if not _can_defend(user, complaint, order, member_ids):
        raise HTTPException(403, "شما امکان ثبت دفاعیه در این پرونده را ندارید")

    from datetime import datetime, timezone

    # ثبت شرطی: اگر هم‌زمان کسی دفاعیه را ثبت کرده باشد، این درخواست نادیده گرفته می‌شود
    result = await db.execute(
        update(Complaint)
        .where(Complaint.id == complaint_id, Complaint.defense_text.is_(None))
        .values(
            defense_text=text,
            defense_by=user.id,
            defense_at=datetime.now(timezone.utc),
        )
    )
    if not result.rowcount:
        await db.rollback()
        raise HTTPException(400, "دفاعیه این پرونده قبلاً ثبت شده و امکان ثبت یا ویرایش دوباره نیست")
    await db.commit()

    # اطلاع به تیم داوری و شاکی که دفاعیه ثبت شد
    await notify.emit_to_staff(
        "complaint:defense",
        {"complaintId": complaint.id, "orderId": complaint.order_id},
    )
    if complaint.filed_by:
        await notify.emit_to_user(
            complaint.filed_by,
            "complaint:defense",
            {
                "complaintId": complaint.id,
                "orderId": complaint.order_id,
                "defenderName": user.full_name,
            },
        )
    return {"ok": True}