"""چرخه کامل سفارش: فرم خلاصه (نوع خدمت) → قبول اپراتور → فاکتور چنداقلامی از نرخنامه → پرداخت → تحویل → تکمیل."""
from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.chat import Conversation, Message
from app.models.mobile_operation import MobileOperationReceipt
from app.models.order import Order, OrderReject, OrderStatus
from app.models.payment import Invoice, InvoiceItem
from app.models.services import ServiceItem, ServiceType
from app.models.support import Complaint, ComplaintStatus
from app.models.user import AccountStatus, OperatorProfile, User, UserRole
from app.services import notify, sms, wallet
from app.services.uploads import save_upload

logger = logging.getLogger("afagh.orders")

router = APIRouter(prefix="/api/orders", tags=["orders"])

# محدودیت‌های کاری
MAX_ACTIVE_JOBS_PER_OPERATOR = 3   # حداکثر کار همزمان برای هر اپراتور
CHAT_TIMEOUT_MINUTES = 5          # اگر اپراتور در این بازه چت نکرد کار آزاد می‌شود
ACTIVE_STATUSES = [
    OrderStatus.ACCEPTED,
    OrderStatus.INVOICED,
    OrderStatus.PAID,
    OrderStatus.IN_PROGRESS,
    OrderStatus.DELIVERED,
]


class CreateOrder(BaseModel):
    serviceTypeId: int | None = None   # نوع خدمت (از نرخنامه)
    description: str = ""              # توضیح کوتاه - جزئیات در چت
    location: str | None = None


@router.get("/categories")
async def list_categories(db: AsyncSession = Depends(get_db)):
    """سازگاری قدیمی: به کاتالوگ خدمات مپ شده است."""
    return await _catalog(db)


@router.get("/service-catalog")
async def service_catalog(db: AsyncSession = Depends(get_db)):
    return await _catalog(db)


async def _catalog(db: AsyncSession):
    types = (
        (
            await db.execute(
                select(ServiceType)
                .where(ServiceType.is_active == True)  # noqa: E712
                .order_by(ServiceType.sort_order, ServiceType.id)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": t.id,
            "name": t.name,
            "items": [
                {"id": i.id, "name": i.name, "basePrice": i.base_price}
                for i in sorted(t.items, key=lambda x: (x.sort_order, x.id))
                if i.is_active
            ],
        }
        for t in types
    ]


async def _new_order(
    user: User,
    db: AsyncSession,
    service_type_id: int | None,
    description: str,
    location: str | None,
    file_url: str | None,
    *,
    receipt: MobileOperationReceipt | None = None,
):
    if user.role != UserRole.CUSTOMER:
        raise HTTPException(403, "فقط مشتری می‌تواند درخواست ثبت کند")
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب شما فعال نیست")
    # اجبار تکمیل پروفایل قبل از شروع کار: نام + کد ملی
    if not (user.full_name or "").strip() or not (user.national_id or "").strip():
        raise HTTPException(403, "ابتدا پروفایل خود را کامل کنید (نام و کد ملی)؛ از صفحه پروفایل")

    type_name = None
    if service_type_id is not None:
        st = await db.get(ServiceType, service_type_id)
        if st is None or not st.is_active:
            raise HTTPException(400, "نوع خدمت نامعتبر است")
        type_name = st.name

    order = Order(
        customer_id=user.id,
        service_type_id=service_type_id,
        title=type_name or "درخواست خدمات",
        description=description,
        location=location,
        attachment_file=file_url,
        status=OrderStatus.CREATED,
    )
    db.add(order)
    if receipt is not None:
        await db.flush()
        receipt.entity_id = order.id
    await db.commit()
    await db.refresh(order)

    await notify.emit_order_new(order.id, user.id, type_name or "سفارشی")
    # اعلان مطمئن: مستقیم به اتاق هر اپراتور/موسسه آنلاین (به‌جز خود مشتری)
    workers = (
        (
            await db.execute(
                select(User).where(
                    User.role.in_([UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER]),
                    User.status == AccountStatus.ACTIVE,
                )
            )
        )
        .scalars()
        .all()
    )
    for w in workers:
        # آنلاین‌ها رویداد را همان لحظه می‌بینند؛ پیامک فقط برای آفلاین‌ها
        if w.is_online:
            await notify.emit_to_user(
                w.id,
                "order:new",
                {"orderId": order.id, "customerId": user.id, "category": type_name or "سفارشی"},
            )

    # فقط وقتی هیچ اپراتور فعالی آنلاین نیست، پیامکِ کار جدید ارسال شود.
    if not any(w.is_online for w in workers):
        try:
            pending = int(
                await db.scalar(
                    select(func.count())
                    .select_from(Order)
                    .where(
                        Order.status == OrderStatus.CREATED,
                        Order.operator_id.is_(None),
                    )
                )
                or 0
            )
            offline_ids = [w.id for w in workers]
            await sms.notify_new_jobs_offline(
                db, user_ids=offline_ids, pending=pending
            )
        except Exception:  # noqa: BLE001 — اعلان نباید ثبت سفارش را خراب کند
            logger.exception("اعلام کار جدید به اپراتورهای آفلاین ناموفق بود")
    return order


@router.post("")
async def create_order(
    body: CreateOrder,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await _new_order(user, db, body.serviceTypeId, body.description.strip(), body.location, None)
    return _order_dict(order, viewer=user)


@router.post("/with-file")
async def create_order_with_file(
    serviceTypeId: int | None = Form(None),
    description: str = Form(""),
    location: str = Form(""),
    file: UploadFile | None = File(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    file_url = await save_upload(file, subdir="orders") if file else None
    order = await _new_order(user, db, serviceTypeId, description.strip(), location or None, file_url)
    return _order_dict(order, viewer=user)


async def _get_order_for_operator_or_customer(order_id: int, user: User, db: AsyncSession) -> Order:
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
    return order


async def _broadcast_order(order: Order, status: str, db: AsyncSession | None = None) -> None:
    """تغییر وضعیت سفارش به همه‌ی طرف‌های درگیر + تیم نظارت.

    طرفین در اتاق شخصی خودشان هم رویداد را می‌گیرند تا لیست سفارش/گفتگویشان
    بدون باز بودن صفحه چت هم به‌روز شود. اگر سرویس پیامک فعال باشد، همان
    اعلان با پیامک هم فرستاده می‌شود.
    """
    await notify.emit_order_status_for_users(
        order.id, status, [order.customer_id, order.operator_id]
    )
    if db is None:
        return
    try:
        phones = []
        for uid in (order.customer_id, order.operator_id):
            if not uid:
                continue
            party = await db.get(User, uid)
            if party and party.phone:
                phones.append(party.phone)
        await sms.notify_order_status(
            db, status=status, order_id=order.id, phones=phones
        )
    except Exception:  # noqa: BLE001 — اعلان نباید جریان سفارش را خراب کند
        logger.exception("ارسال اعلان وضعیت سفارش %s ناموفق بود", order.id)


async def add_system_message(
    db: AsyncSession,
    order_id: int,
    body: str,
    *,
    meta: str | None = None,
    payload: dict | None = None,
    sender_id: int | None = None,
) -> Message | None:
    """ثبت یک پیام سیستمی در گفتگوی سفارش.

    پیام‌های غیرقابل‌حذف‌اند و رویدادشان real-time به طرفین می‌رسد تا نمایش
    فاکتور/پرداخت داخل چت بدون لود تازه انجام شود. اگر گفتگو هنوز شروع نشده
    باشد، پیام نادیده گرفته می‌شود (خطایی رخ نمی‌دهد).
    """
    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order_id))
    if conv is None:
        return None
    msg = Message(
        conversation_id=conv.id,
        sender_id=sender_id or conv.operator_id or conv.customer_id,
        kind="system",
        body=body,
        meta=meta,
        data=json.dumps(payload, ensure_ascii=False) if payload else None,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    # طرفین گفتگو در اتاق شخصی خودشان هم رویداد را می‌گیرند (برای لیست‌ها)
    await notify.emit_message_new(
        order_id,
        _system_msg_dict(msg),
        [conv.customer_id, conv.operator_id],
    )
    return msg


def _system_msg_dict(m: Message) -> dict:
    """شکل پیام سیستمی همسان با پیام‌های چت (برای real-time)."""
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
        "title": None,
        "meta": m.meta,
        "fileUrl": None,
        "fileName": None,
        "kind": "system",
        "data": payload,
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }


@router.get("/available")
async def available_orders(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور")
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "دسترسی دریافت کار پس از تایید مالک فعال می‌شود")
    if not user.is_online:
        return []
    # سفارش‌هایی که این کاربر قبلاً رد کرده، فقط برای خودش پنهان می‌شود
    rejected_ids = select(OrderReject.order_id).where(OrderReject.user_id == user.id)
    rows = (
        (
            await db.execute(
                select(Order)
                .where(
                    Order.status == OrderStatus.CREATED,
                    Order.operator_id.is_(None),
                    Order.id.not_in(rejected_ids),
                )
                .order_by(Order.created_at.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    return [_order_dict(o, viewer=user) for o in rows]


@router.get("/mine")
async def my_orders(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.role in (UserRole.CUSTOMER,):
        q = select(Order).where(Order.customer_id == user.id)
    else:
        q = select(Order).where(Order.operator_id == user.id)
    rows = (await db.execute(q.order_by(Order.created_at.desc()))).scalars().all()
    # Fetch previews in one batch. Operators must not receive message previews
    # for conversations whose access ended at delivery, completion, or dispute.
    preview_ids = [
        o.id for o in rows
        if user.role == UserRole.CUSTOMER
        or o.status not in (OrderStatus.DELIVERED, OrderStatus.COMPLETED, OrderStatus.DISPUTED)
    ]
    previews = {}
    if preview_ids:
        latest = (
            select(Message.conversation_id, func.max(Message.id).label("message_id"))
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(Conversation.order_id.in_(preview_ids))
            .group_by(Message.conversation_id)
            .subquery()
        )
        result = await db.execute(
            select(Conversation.order_id, Message)
            .join(Message, Message.conversation_id == Conversation.id)
            .join(latest, latest.c.message_id == Message.id)
        )
        labels = {"invoice": "فاکتور درخواست", "payment_request": "درخواست پرداخت", "payment": "پرداخت انجام شد", "release": "درخواست تکمیل شد", "rating": "امتیاز ثبت شد"}
        for order_id, message in result:
            preview = labels.get(message.meta, "به‌روزرسانی درخواست") if message.kind == "system" else (message.body or message.file_name or "فایل پیوست")
            previews[order_id] = {
                "lastMessage": preview[:200],
                "lastMessageAt": message.created_at.isoformat() if message.created_at else None,
                "lastMessageSenderId": message.sender_id,
            }
    return [{**_order_dict(o, viewer=user), **previews.get(o.id, {})} for o in rows]


@router.get("/institute")
async def institute_orders(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.role != UserRole.INSTITUTE_MANAGER or not user.institute_id:
        raise HTTPException(403, "فقط مدیر موسسه")
    rows = (
        (
            await db.execute(
                select(Order)
                .where(Order.institute_id == user.institute_id)
                .order_by(Order.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_order_dict(o, viewer=user) for o in rows]


@router.get("/{order_id}")
async def get_order(order_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    data = _order_dict(order, viewer=user)

    # آخرین فاکتور با آیتم‌ها
    inv = await db.scalar(
        select(Invoice).where(Invoice.order_id == order.id).order_by(Invoice.id.desc())
    )
    if inv:
        data["invoice"] = _invoice_dict(inv, viewer=user)
    return data


@router.get("/{order_id}/participants")
async def get_order_participants(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """جزئیات امن طرف مقابل برای پنجره اطلاعات گفتگو؛ اطلاعات تماس هرگز ارسال نمی‌شود."""
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if user.id == order.customer_id:
        side = "customer"
        counterpart_id = order.operator_id
    elif user.id == order.operator_id:
        side = "operator"
        counterpart_id = order.customer_id
    else:
        raise HTTPException(403, "این اطلاعات فقط برای مشتری و اپراتور سفارش در دسترس است")

    counterpart = await db.get(User, counterpart_id) if counterpart_id else None
    counterpart_data = None
    if counterpart:
        counterpart_data = {
            "name": counterpart.full_name or "کاربر آفاق",
            "memberSince": counterpart.created_at.isoformat() if counterpart.created_at else None,
            "rating": counterpart.avg_rating,
            "ratingCount": counterpart.rating_count,
        }
        if side == "customer":
            profile = await db.scalar(
                select(OperatorProfile).where(OperatorProfile.user_id == counterpart.id)
            )
            counterpart_data.update({
                "bio": profile.bio if profile else "",
                "completedJobs": profile.total_jobs if profile else 0,
            })

    return {
        "side": side,
        "counterpart": counterpart_data,
        "order": {
            "title": order.title,
            "serviceTypeName": order.service_type.name if order.service_type else None,
            "description": order.description or "",
            # نشانی اجرای کار فقط برای اپراتور همین سفارش لازم است.
            "location": order.location if side == "operator" else None,
            "status": order.status.value,
            "requestedAt": order.created_at.isoformat() if order.created_at else None,
            "updatedAt": order.updated_at.isoformat() if order.updated_at else None,
        },
    }


class AcceptOrder(BaseModel):
    accept: bool = True


@router.post("/{order_id}/accept")
async def accept_order(
    order_id: int,
    body: AcceptOrder,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور")
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب شما در انتظار تایید ادمین است")
    # اجبار تکمیل پروفایل قبل از دریافت کار: نام + کد ملی + شبا
    if not (user.full_name or "").strip() or not (user.national_id or "").strip() or not (user.sheba or "").strip():
        raise HTTPException(403, "ابتدا پروفایل خود را کامل کنید (نام، کد ملی و شبا)؛ از صفحه پروفایل")
    order = await db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if order.status != OrderStatus.CREATED or order.operator_id is not None:
        raise HTTPException(400, "این درخواست قبلاً دریافت شده است")

    if body.accept:
        # سقف کار همزمان: هر اپراتور حداکثر ۳ کار فعال (فقط برای قبول)
        active_count = await db.scalar(
            select(func.count()).select_from(Order).where(
                Order.operator_id == user.id,
                Order.status.in_(ACTIVE_STATUSES),
            )
        )
        if (active_count or 0) >= MAX_ACTIVE_JOBS_PER_OPERATOR:
            raise HTTPException(
                400,
                f"حداکثر {MAX_ACTIVE_JOBS_PER_OPERATOR} کار همزمان می‌توانید بگیرید؛ ابتدا یکی از کارهای فعلی را تمام کنید",
            )
        order.operator_id = user.id
        order.institute_id = user.institute_id
        order.status = OrderStatus.ACCEPTED
        conv = Conversation(
            order_id=order.id, customer_id=order.customer_id, operator_id=user.id
        )
        db.add(conv)
        await db.flush()  # conv.id برای پیام سیستمی
        db.add(
            Message(
                conversation_id=conv.id,
                sender_id=user.id,
                kind="system",
                body="اپراتور درخواست شما را پذیرفت و چت آغاز شد. جزئیات کار را همین‌جا هماهنگ کنید.",
            )
        )
        await db.commit()
        await _broadcast_order(order, "accepted", db)
        await notify.emit_to_user(order.customer_id, "order:accepted", {"orderId": order.id})
        # به خود اپراتور هم اطلاع بده تا سوییچ خودکار به پیام‌رسان انجام شود
        await notify.emit_to_user(user.id, "order:accepted", {"orderId": order.id})
    else:
        # رد: سفارش فقط از صفِ همین کاربر پنهان می‌شود؛ بقیه اپراتورها همچنان می‌بینند
        existing = await db.scalar(
            select(OrderReject).where(
                OrderReject.order_id == order.id, OrderReject.user_id == user.id
            )
        )
        if existing is None:
            db.add(OrderReject(order_id=order.id, user_id=user.id))
            await db.commit()

    # بعد از commit، ستون‌های onupdate (مثل updated_at) منقضی می‌شوند و خواندنشان
    # در حالت async خطای MissingGreenlet می‌دهد؛ پس قبل از ساخت پاسخ، تازه‌سازی می‌کنیم.
    await db.refresh(order)
    return _order_dict(order, viewer=user)


# ---------------- فاکتور چنداقلامی ----------------


class InvoiceItemIn(BaseModel):
    """هر آیتم فاکتور = یک زیرخدمت نرخنامه + تعداد + توضیح اختصاصی اپراتور."""

    serviceItemId: int                 # الزامی - از نرخنامه
    quantity: int = 1                  # تعداد (۱ تا ۹۹)
    note: str = ""                     # توضیح اپراتور برای همین زیرخدمت


class InvoiceIn(BaseModel):
    items: list[InvoiceItemIn]
    note: str = ""


def _validate_quantity(value: int, idx: int) -> int:
    """تعداد باید عدد صحیح مثبت و معقول باشد."""
    if value < 1 or value > 99:
        raise HTTPException(400, f"آیتم {idx + 1}: تعداد باید بین ۱ تا ۹۹ باشد")
    return value


def _invoice_dict(inv: Invoice, *, viewer: User | None = None) -> dict:
    """نمایش فاکتور — سهم اپراتور و کمیسیون فقط برای غیر مشتری."""
    data = {
        "id": inv.id,
        "orderId": inv.order_id,
        "amount": inv.amount,
        "note": inv.note,
        "status": inv.status,
        "createdAt": inv.created_at.isoformat() if inv.created_at else None,
        "items": [
            {
                "id": it.id,
                "serviceItemId": it.service_item_id,
                "title": it.title,
                "quantity": it.quantity,
                "unitPrice": it.unit_price,
                "total": it.total,
                "note": it.note,
            }
            for it in inv.items
        ],
    }
    if viewer is not None and viewer.role == UserRole.CUSTOMER:
        return data
    data["commission"] = inv.commission
    data["operatorAmount"] = inv.operator_amount
    return data


async def _paid_invoice_totals(
    db: AsyncSession, order: Order, *, normalize_legacy: bool = False
) -> tuple[int, int, int, bool]:
    """مجموع فاکتورهای پرداخت‌شده را برای مانده امانی سفارش برمی‌گرداند.

    در نسخه‌های قبلی وضعیت Invoice پس از پرداخت به‌روز نمی‌شد؛ برای سفارش‌هایی
    که از مرحله فاکتور عبور کرده‌اند، فاکتور issued قدیمی را پرداخت‌شده حساب می‌کنیم.
    """
    invoices = (
        await db.scalars(
            select(Invoice).where(Invoice.order_id == order.id).order_by(Invoice.id)
        )
    ).all()
    amount = commission = operator_amount = 0
    has_paid = False
    legacy_paid = order.status not in (OrderStatus.ACCEPTED, OrderStatus.INVOICED)
    for invoice in invoices:
        is_paid = invoice.status == "paid" or (
            legacy_paid and invoice.status == "issued"
        )
        if not is_paid:
            continue
        has_paid = True
        if normalize_legacy and invoice.status == "issued":
            invoice.status = "paid"
        amount += invoice.amount
        commission += invoice.commission
        operator_amount += invoice.operator_amount or 0
    return amount, commission, operator_amount, has_paid


async def _build_invoice_items(
    db: AsyncSession, inv: Invoice, items: list[InvoiceItemIn]
) -> tuple[int, list[dict]]:
    """اقلام فاکتور را از روی نرخنامه می‌سازد و جمع کل را برمی‌گرداند.

    خروجی: (جمع کل، فهرست اقلام برای نمایش در پیام چت)
    """
    total = 0
    seen_items: set[int] = set()
    display: list[dict] = []
    for idx, it in enumerate(items):
        si = await db.get(ServiceItem, it.serviceItemId)
        if si is None or not si.is_active:
            raise HTTPException(400, f"آیتم {idx + 1}: زیرخدمت یافت نشد یا غیرفعال است")
        if it.serviceItemId in seen_items:
            raise HTTPException(400, f"زیرخدمت «{si.name}» تکراری است")
        seen_items.add(it.serviceItemId)

        unit_price = si.base_price
        if unit_price <= 0:
            raise HTTPException(400, f"آیتم {idx + 1}: قیمت زیرخدمت در نرخنامه تنظیم نشده است")

        qty = _validate_quantity(it.quantity, idx)
        row_total = unit_price * qty
        total += row_total
        display.append(
            {
                "title": si.name,
                "quantity": qty,
                "unitPrice": unit_price,
                "total": row_total,
                "note": it.note.strip()[:500],
            }
        )
        db.add(
            InvoiceItem(
                invoice_id=inv.id,
                service_item_id=it.serviceItemId,
                title=si.name,
                quantity=qty,
                unit_price=unit_price,
                total=row_total,
                note=it.note.strip()[:500],
            )
        )

    if total <= 0:
        raise HTTPException(400, "جمع فاکتور باید بیشتر از صفر باشد")
    return total, display


@router.post("/{order_id}/invoice")
async def issue_invoice(
    order_id: int,
    body: InvoiceIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """صدور فاکتور مرحله‌ای؛ فاکتور جدید فقط پس از پرداخت قبلی صادر می‌شود."""
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور سفارش")
    # صدور هم‌زمان دو فاکتور برای یک سفارش را serialize می‌کند.
    await db.scalar(
        select(Order)
        .where(Order.id == order.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if order.status in (OrderStatus.PAID, OrderStatus.IN_PROGRESS):
        # فاکتورهای پرداخت‌شده‌ی قدیمی در نسخه قبلی با وضعیت issued باقی می‌ماندند.
        await _paid_invoice_totals(db, order, normalize_legacy=True)
    invoices = (
        await db.scalars(
            select(Invoice).where(Invoice.order_id == order.id).order_by(Invoice.id.desc())
        )
    ).all()
    latest = invoices[0] if invoices else None
    if latest is not None and latest.status == "issued":
        raise HTTPException(400, "یک فاکتور پرداخت‌نشده دارید؛ ابتدا آن را پرداخت، ویرایش یا مرجوع کنید")
    if order.status not in (OrderStatus.ACCEPTED, OrderStatus.PAID, OrderStatus.IN_PROGRESS):
        raise HTTPException(400, "در این مرحله فاکتور صادر نمی‌شود")
    if not body.items:
        raise HTTPException(400, "حداقل یک آیتم فاکتور لازم است")

    # کمیسیون جداگانه: موسسه درصد خودش را دارد، اپراتور آزاد درصد خودش را
    op_user = await db.get(User, order.operator_id) if order.operator_id else None
    pct = await wallet.commission_percent_for_role(db, op_user.role.value if op_user else None)

    paid_amount, paid_commission, paid_operator_amount, _ = await _paid_invoice_totals(
        db, order, normalize_legacy=True
    )
    inv = Invoice(order_id=order.id, note=body.note.strip()[:500], amount=0, commission=0, operator_amount=0)
    db.add(inv)
    await db.flush()

    total, display = await _build_invoice_items(db, inv, body.items)

    commission = total * pct // 100
    inv.amount = total
    inv.commission = commission
    inv.operator_amount = total - commission
    inv.status = "issued"

    order.amount = paid_amount + total
    order.commission = paid_commission + commission
    order.operator_amount = paid_operator_amount + total - commission
    order.status = OrderStatus.INVOICED
    await db.commit()
    await db.refresh(inv)

    # فاکتور به شکل یک پیام سیستمی در چت ثبت می‌شود تا همه رویه‌های مالی
    # در همان گفتگو دیده شوند (نه فقط در پنل کناری صفحه سفارش).
    await add_system_message(
        db,
        order.id,
        f"فاکتور #{inv.id} صادر شد — جمع کل {total:,} تومان",
        meta="invoice",
        payload={
            "invoiceId": inv.id,
            "amount": total,
            # سهم اپراتور/کمیسیون عمداً اینجا نیست؛ این پیام به مشتری هم می‌رسد
            "items": display,
        },
        sender_id=order.operator_id or order.customer_id,
    )

    await _broadcast_order(order, "invoiced", db)
    await notify.emit_to_user(order.customer_id, "order:invoiced", {"orderId": order.id})

    # درخواست پرداخت هم یک پیام است تا دکمه «پرداخت از کیف پول» داخل چت باشد
    await add_system_message(
        db,
        order.id,
        f"برای ادامه کار، فاکتور #{inv.id} به مبلغ {total:,} تومان از کیف پول پرداخت شود.",
        meta="payment_request",
        payload={"amount": total, "orderId": order.id, "invoiceId": inv.id},
        sender_id=order.operator_id or order.customer_id,
    )
    return {"ok": True, "invoiceId": inv.id, "amount": total, "commission": commission}


@router.put("/{order_id}/invoice")
async def edit_invoice(
    order_id: int,
    body: InvoiceIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """ویرایش فاکتور صادرشده — فقط تا پیش از پرداخت.

    پس از پرداخت، فاکتور قفل می‌شود تا مبالغ پرداخت‌شده تغییر نکند.
    """
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور سفارش می‌تواند فاکتور را ویرایش کند")
    await db.scalar(
        select(Order)
        .where(Order.id == order.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    inv = await db.scalar(
        select(Invoice).where(Invoice.order_id == order.id).order_by(Invoice.id.desc())
    )
    if inv is None or inv.status != "issued":
        raise HTTPException(400, "ابتدا باید فاکتور صادر شود")
    if inv.status == "paid" or order.status != OrderStatus.INVOICED:
        raise HTTPException(400, "فاکتور پس از پرداخت قابل ویرایش نیست")
    if not body.items:
        raise HTTPException(400, "حداقل یک آیتم فاکتور لازم است")

    op_user = await db.get(User, order.operator_id) if order.operator_id else None
    pct = await wallet.commission_percent_for_role(db, op_user.role.value if op_user else None)

    # اقلام قبلی حذف و از نو ساخته می‌شوند تا جمع و تعداد همیشه هماهنگ باشند
    for old in list(inv.items):
        await db.delete(old)
    await db.flush()

    total, display = await _build_invoice_items(db, inv, body.items)

    commission = total * pct // 100
    inv.note = body.note.strip()[:500]
    inv.amount = total
    inv.commission = commission
    inv.operator_amount = total - commission

    paid_amount, paid_commission, paid_operator_amount, _ = await _paid_invoice_totals(db, order)
    order.amount = paid_amount + total
    order.commission = paid_commission + commission
    order.operator_amount = paid_operator_amount + total - commission
    await db.commit()
    await db.refresh(inv)

    await add_system_message(
        db,
        order.id,
        f"فاکتور #{inv.id} ویرایش شد — جمع کل {total:,} تومان",
        meta="invoice",
        payload={
            "invoiceId": inv.id,
            "amount": total,
            "edited": True,
            "items": display,
        },
        sender_id=order.operator_id or order.customer_id,
    )
    await add_system_message(
        db,
        order.id,
        f"مبلغ به‌روز فاکتور #{inv.id} را از کیف پول پرداخت کنید: {total:,} تومان.",
        meta="payment_request",
        payload={"amount": total, "orderId": order.id, "invoiceId": inv.id},
        sender_id=order.operator_id or order.customer_id,
    )
    await _broadcast_order(order, "invoiced", db)
    await notify.emit_to_user(order.customer_id, "order:invoiced", {"orderId": order.id})
    return {"ok": True, "invoiceId": inv.id, "amount": total, "commission": commission}


@router.post("/{order_id}/invoice/cancel")
async def cancel_invoice(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """مرجوع‌کردن آخرین فاکتور پرداخت‌نشده توسط اپراتور سفارش."""
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور سفارش می‌تواند فاکتور را مرجوع کند")
    await db.scalar(
        select(Order)
        .where(Order.id == order.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if order.status != OrderStatus.INVOICED:
        raise HTTPException(400, "سفارش فاکتور پرداخت‌نشده‌ای ندارد")
    inv = await db.scalar(
        select(Invoice).where(Invoice.order_id == order.id).order_by(Invoice.id.desc())
    )
    if inv is None or inv.status != "issued":
        raise HTTPException(400, "فاکتور پرداخت‌نشده‌ای برای مرجوع‌کردن وجود ندارد")

    inv.status = "cancelled"
    paid_amount, paid_commission, paid_operator_amount, has_paid = await _paid_invoice_totals(
        db, order
    )
    order.amount = paid_amount
    order.commission = paid_commission
    order.operator_amount = paid_operator_amount
    order.status = OrderStatus.IN_PROGRESS if has_paid else OrderStatus.ACCEPTED
    await db.commit()

    await add_system_message(
        db,
        order.id,
        f"فاکتور #{inv.id} به مبلغ {inv.amount:,} تومان توسط اپراتور مرجوع شد.",
        meta="invoice_cancelled",
        payload={"invoiceId": inv.id, "amount": inv.amount},
        sender_id=user.id,
    )
    await _broadcast_order(order, order.status.value, db)
    await notify.emit_to_user(order.customer_id, "order:invoiced", {"orderId": order.id})
    return {"ok": True, "invoiceId": inv.id, "status": inv.status}


@router.get("/{order_id}/invoice")
async def get_invoice(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    inv = await db.scalar(
        select(Invoice).where(Invoice.order_id == order.id).order_by(Invoice.id.desc())
    )
    if inv is None:
        return None
    return _invoice_dict(inv, viewer=user)


# ---------------- انصراف ----------------


@router.post("/{order_id}/cancel")
async def cancel_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """انصراف مشتری از سفارش - اگر پرداخت شده باشد، وجه به کیف پولش برمی‌گردد."""
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if order.customer_id != user.id:
        raise HTTPException(403, "فقط مشتری سفارش")
    if order.status in (OrderStatus.DELIVERED, OrderStatus.COMPLETED, OrderStatus.CANCELLED):
        raise HTTPException(400, "در این مرحله امکان انصراف نیست")

    paid_amount, paid_commission, paid_operator_amount, has_paid = await _paid_invoice_totals(
        db, order
    )
    if order.status == OrderStatus.INVOICED:
        pending_invoice = await db.scalar(
            select(Invoice).where(
                Invoice.order_id == order.id, Invoice.status == "issued"
            ).order_by(Invoice.id.desc())
        )
        if pending_invoice is not None:
            pending_invoice.status = "cancelled"
    order.status = OrderStatus.CANCELLED
    order.amount = paid_amount
    order.commission = paid_commission
    order.operator_amount = paid_operator_amount

    if has_paid and paid_amount > 0:
        await wallet.add_transaction(
            db,
            user.id,
            order.id,
            "wallet_refund",
            paid_amount,
            f"برگشت وجه انصراف از سفارش #{order.id}",
        )

    # بستن چت و پیام سیستمی
    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order.id))
    if conv is not None:
        conv.is_closed = True
        db.add(
            Message(
                conversation_id=conv.id,
                sender_id=user.id,
                kind="system",
                body="مشتری از سفارش انصراف داد و سفارش لغو شد." +
                     (" وجه فاکتورهای پرداخت‌شده به کیف پول مشتری برگشت داده شد." if has_paid else ""),
            )
        )
    await db.commit()

    await _broadcast_order(order, "cancelled", db)
    await notify.emit_to_user(order.customer_id, "order:cancelled", {"orderId": order.id})
    if order.operator_id:
        await notify.emit_to_user(order.operator_id, "order:cancelled", {"orderId": order.id})
    return {"ok": True, "status": "cancelled", "refunded": has_paid, "refundAmount": paid_amount}


@router.post("/{order_id}/withdraw")
async def withdraw_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """انصراف اپراتور از کار (قبل از پرداخت مشتری) - سفارش به صف اپراتورها برمی‌گردد."""
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور سفارش")
    if order.status not in (OrderStatus.ACCEPTED, OrderStatus.INVOICED):
        raise HTTPException(400, "بعد از پرداخت، انصراف اپراتور امکان‌پذیر نیست - با پشتیبانی هماهنگ کنید")

    _, _, _, has_paid = await _paid_invoice_totals(db, order)
    if has_paid:
        raise HTTPException(400, "پس از پرداخت اولین فاکتور، انصراف اپراتور فقط با هماهنگی پشتیبانی ممکن است")
    pending_invoice = await db.scalar(
        select(Invoice).where(
            Invoice.order_id == order.id, Invoice.status == "issued"
        ).order_by(Invoice.id.desc())
    )
    if pending_invoice is not None:
        pending_invoice.status = "cancelled"

    order.operator_id = None
    order.institute_id = None
    order.status = OrderStatus.CREATED
    order.amount = 0
    order.commission = 0
    order.operator_amount = 0

    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order.id))
    if conv is not None:
        conv.is_closed = True
        db.add(
            Message(
                conversation_id=conv.id,
                sender_id=user.id,
                kind="system",
                body="اپراتور از کار انصراف داد؛ سفارش دوباره در صف اپراتورها قرار گرفت.",
            )
        )
    await db.commit()

    await notify.emit_order_new(order.id, order.customer_id, order.title or "سفارشی")
    await notify.emit_to_user(order.customer_id, "order:released", {"orderId": order.id})
    # اعلان مستقیم به اپراتورهای آنلاین
    online_workers = (
        (
            await db.execute(
                select(User).where(
                    User.role.in_([UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER]),
                    User.is_online == True,  # noqa: E712
                    User.status == AccountStatus.ACTIVE,
                )
            )
        )
        .scalars()
        .all()
    )
    for w in online_workers:
        await notify.emit_to_user(
            w.id,
            "order:new",
            {"orderId": order.id, "customerId": order.customer_id, "category": order.title or "سفارشی"},
        )
    return {"ok": True, "status": "created"}


class DeliverIn(BaseModel):
    note: str = ""


@router.post("/{order_id}/pay-from-wallet")
async def pay_from_wallet(
    order_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """پرداخت فاکتور از کیف پول مشتری - ایجاد تراکنش با تاریخچه و وضعیت."""
    order = await db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if order.customer_id != user.id:
        raise HTTPException(403, "فقط مشتری سفارش")
    if order.status != OrderStatus.INVOICED:
        raise HTTPException(400, "فاکتور صادرنشده یا قبلاً پرداخت شده است")
    inv = await db.scalar(
        select(Invoice).where(
            Invoice.order_id == order.id, Invoice.status == "issued"
        ).order_by(Invoice.id.desc())
    )
    if inv is None or inv.amount <= 0:
        raise HTTPException(400, "فاکتور پرداخت‌نشده‌ای وجود ندارد")

    balance = await wallet.customer_balance(db, user.id)
    if balance < inv.amount:
        raise HTTPException(
            400,
            f"موجودی کیف پول کافی نیست (موجودی: {balance:,} تومان - نیاز: {inv.amount:,} تومان)",
        )

    # کم شدن از کیف پول مشتری (تراکنش با تاریخچه)
    await wallet.add_transaction(
        db,
        user.id,
        order.id,
        "wallet_payment",
        inv.amount,
        f"پرداخت فاکتور #{inv.id} سفارش #{order.id} از کیف پول",
    )
    # واریز به صندوق امانی تا پایان کار (escrow)
    await wallet.add_transaction(
        db,
        None,
        order.id,
        "escrow",
        inv.amount,
        f"پرداخت فاکتور #{inv.id} از کیف پول مشتری برای سفارش #{order.id} (صندوق)",
    )

    inv.status = "paid"
    paid_amount, paid_commission, paid_operator_amount, _ = await _paid_invoice_totals(db, order)
    order.amount = paid_amount
    order.commission = paid_commission
    order.operator_amount = paid_operator_amount
    order.status = OrderStatus.IN_PROGRESS
    await db.commit()

    # رسید پرداخت از کیف پول هم به شکل پیام سیستمی در چت ثبت می‌شود
    await add_system_message(
        db,
        order.id,
        f"پرداخت فاکتور #{inv.id} انجام شد — {inv.amount:,} تومان به صندوق امانی سفارش واریز شد.",
        meta="payment",
        payload={
            "amount": inv.amount,
            "invoiceId": inv.id,
            "kind": "wallet",
            "remainingBalance": balance - inv.amount,
        },
        sender_id=user.id,
    )

    await _broadcast_order(order, "in_progress", db)
    await notify.emit_to_user(order.customer_id, "order:paid", {"orderId": order.id})
    if order.operator_id:
        await notify.emit_to_user(order.operator_id, "order:paid", {"orderId": order.id})
    return {"ok": True, "status": order.status.value, "invoiceId": inv.id, "remainingBalance": balance - inv.amount}


@router.post("/{order_id}/deliver")
async def deliver_order(
    order_id: int,
    body: DeliverIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور سفارش")
    if order.status not in (OrderStatus.PAID, OrderStatus.IN_PROGRESS):
        raise HTTPException(400, "پرداخت تایید نشده است")
    order.status = OrderStatus.DELIVERED
    await db.commit()
    await add_system_message(
        db, order.id, "اپراتور کار را به مشتری تحویل داد.", sender_id=user.id
    )
    # درخواست تایید + نظر داخل چت
    await add_system_message(
        db,
        order.id,
        "کار تحویل داده شد؛ با تایید شما وجه آزاد می‌شود.",
        # بدون مبلغ — تقسیم‌بندی مالی نباید به مشتری نمایش داده شود
        meta="confirm_request",
        payload={},
        sender_id=user.id,
    )
    await _broadcast_order(order, "delivered", db)
    await notify.emit_to_user(order.customer_id, "order:delivered", {"orderId": order.id})
    return {"ok": True}


class CompleteIn(BaseModel):
    rating: float | None = None
    comment: str = ""


def _valid_rating(value: float | None) -> bool:
    """امتیاز باید بین ۰٫۵ تا ۵ و با گام نیم باشد (۳٫۵ مجاز، ۳٫۳ نه)."""
    if value is None:
        return False
    return 0.5 <= value <= 5 and abs(value * 2 - round(value * 2)) < 1e-6


@router.post("/{order_id}/complete")
async def complete_order(
    order_id: int,
    body: CompleteIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.customer_id != user.id:
        raise HTTPException(403, "فقط مشتری")
    if order.status != OrderStatus.DELIVERED:
        raise HTTPException(400, "کار هنوز تحویل نشده است")

    if body.rating is not None:
        if not _valid_rating(body.rating):
            raise HTTPException(400, "امتیاز باید بین ۰٫۵ تا ۵ و با گام نیم باشد")
        order.rating = float(body.rating)
        op = await db.get(User, order.operator_id)
        if op:
            total = float(op.avg_rating or 0) * op.rating_count + float(body.rating)
            op.rating_count += 1
            op.avg_rating = total / op.rating_count

    order.status = OrderStatus.COMPLETED
    await db.commit()

    # آزادسازی پول به اپراتور/موسسه (ادمین قبلاً پول را در صندوق تایید کرده)
    op_user = await db.get(User, order.operator_id) if order.operator_id else None
    await wallet.release_escrow_to_operator(
        db,
        order.id,
        order.operator_id,
        order.institute_id,
        order.operator_amount,
    )
    # کمیسیون پلتفرم
    await wallet.add_transaction(db, None, order.id, "commission", order.commission, "کمیسیون پلتفرم")
    await db.commit()

    # ابتدا نظر مشتری ثبت می‌شود و بعد آزادسازی پول؛ تا در گفتگو اول نظر
    # مشتری دیده شود و سپس نتیجه مالی کار.
    if body.rating is not None:
        await add_system_message(
            db,
            order.id,
            "نظر مشتری درباره این کار ثبت شد.",
            meta="rating",
            payload={
                "rating": body.rating,
                "comment": (body.comment or "").strip()[:600],
                "by": "customer",
            },
            sender_id=user.id,
        )

    await add_system_message(
        db,
        order.id,
        "کار تایید نهایی شد و وجه به‌صورت خودکار آزاد شد.",
        # مبلغ فقط در دیتابیس ثبت می‌شود؛ در پیام چت نیست چون مشتری
        # نباید از تقسیم‌بندی (سهم اپراتور و کمیسیون) باخبر شود.
        meta="release",
        payload={"released": True},
        sender_id=user.id,
    )

    await _broadcast_order(order, "completed", db)
    return {"ok": True}


class CustomerRatingIn(BaseModel):
    """امتیاز اپراتور به مشتری — نیم‌امتیاز مجاز است و نظر اختیاری."""

    rating: float
    comment: str = ""


@router.post("/{order_id}/customer-rating")
async def rate_customer(
    order_id: int,
    body: CustomerRatingIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """اپراتور به مشتریِ همین سفارش امتیاز می‌دهد.

    فقط بعد از پایان سفارش و فقط یک‌بار. نتیجه هم به‌صورت پیام در گفتگو ثبت
    می‌شود (پیام‌ها تغییرناپذیرند، پس امتیاز تکراری پذیرفته نمی‌شود).
    """
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور این سفارش می‌تواند امتیاز بدهد")
    if order.status != OrderStatus.COMPLETED:
        raise HTTPException(400, "امتیازدهی فقط پس از پایان سفارش ممکن است")
    if order.customer_rating is not None:
        raise HTTPException(400, "برای این سفارش قبلاً امتیاز ثبت شده است")
    if not _valid_rating(body.rating):
        raise HTTPException(400, "امتیاز باید بین ۰٫۵ تا ۵ و با گام نیم باشد")

    order.customer_rating = float(body.rating)
    order.customer_rating_comment = (body.comment or "").strip()[:500]

    customer = await db.get(User, order.customer_id)
    if customer:
        total = float(customer.avg_rating or 0) * customer.rating_count + float(body.rating)
        customer.rating_count += 1
        customer.avg_rating = round(total / customer.rating_count, 2)
    await db.commit()

    await add_system_message(
        db,
        order.id,
        "اپراتور به همکاری شما امتیاز داد.",
        meta="customer_rating",
        payload={
            "rating": order.customer_rating,
            "comment": order.customer_rating_comment,
            "by": "operator",
        },
        sender_id=user.id,
    )
    await notify.emit_to_user(order.customer_id, "user:rated", {"orderId": order.id})
    return {"ok": True, "avgRating": customer.avg_rating if customer else None}


class ReviewIn(BaseModel):
    """ثبت نظر/بازخورد درباره طرف مقابل — به‌صورت پیام در چت."""

    rating: float
    comment: str = ""


@router.post("/{order_id}/review")
async def review_counterpart(
    order_id: int,
    body: ReviewIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """اپراتور پس از پایان کار می‌تواند نظرش را درباره مشتری به‌صورت پیام بفرستد."""
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if order.operator_id != user.id:
        raise HTTPException(403, "فقط اپراتور سفارش")
    if order.status != OrderStatus.COMPLETED:
        raise HTTPException(400, "ثبت نظر پس از پایان کار امکان‌پذیر است")
    if not _valid_rating(body.rating):
        raise HTTPException(400, "امتیاز باید بین ۰٫۵ تا ۵ و با گام نیم باشد")

    await add_system_message(
        db,
        order.id,
        "نظر اپراتور درباره این مشتری ثبت شد.",
        meta="rating",
        payload={
            "rating": float(body.rating),
            "comment": (body.comment or "").strip()[:600],
            "by": "operator",
        },
        sender_id=user.id,
    )
    return {"ok": True}


class ComplaintIn(BaseModel):
    reason: str


async def _complaint_actor(
    order: Order, user: User, db: AsyncSession
) -> tuple[int, int]:
    """تعیین «شاکی» و «طرف مقابل» برای ثبت شکایت.

    شکایت فقط مخصوص مشتری نیست: اپراتور و مدیر موسسه هم می‌توانند علیه طرف مقابل
    شکایت ثبت کنند. مدیر موسسه به‌نمایندگی از اعضای موسسه‌اش شکایت می‌کند.

    خروجی: (شناسه شاکی که فیلد filed_by می‌گیرد، شناسه طرف مقابل).
    """
    if user.id in (order.customer_id, order.operator_id):
        against = order.operator_id if user.id == order.customer_id else order.customer_id
        return user.id, against

    # مدیر موسسه: اگر یکی از اعضای موسسه طرف این سفارش باشد، شکایت به‌نام خود مدیر ثبت می‌شود
    if user.role == UserRole.INSTITUTE_MANAGER and user.institute_id:
        member_ids = (
            (await db.execute(select(User.id).where(User.institute_id == user.institute_id)))
            .scalars()
            .all()
        )
        member_ids = set(member_ids) | {user.id}
        if order.customer_id in member_ids:
            return user.id, order.operator_id
        if order.operator_id in member_ids:
            return user.id, order.customer_id

    raise HTTPException(403, "فقط طرفین سفارش (یا مدیر موسسه‌ای که عضو آن طرف سفارش است) می‌توانند شکایت ثبت کنند")


@router.post("/{order_id}/complaint")
async def file_complaint(
    order_id: int,
    body: ComplaintIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """ثبت شکایت روی سفارش — مشتری، اپراتور یا مدیر موسسه (طرف مقابلِ پرونده)."""
    order = await _get_order_for_operator_or_customer(order_id, user, db)
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(403, "تیم داوری خودش طرف شکایت نمی‌شود")

    filed_by, against = await _complaint_actor(order, user, db)
    reason = body.reason.strip()
    if len(reason) < 10:
        raise HTTPException(400, "دلیل شکایت را کامل بنویسید")

    # یک نفر نمی‌تواند دو شکایت باز روی یک سفارش ثبت کند
    existing = await db.scalar(
        select(Complaint).where(
            Complaint.order_id == order.id,
            Complaint.filed_by == filed_by,
            Complaint.status.in_((ComplaintStatus.OPEN, ComplaintStatus.UNDER_REVIEW)),
        )
    )
    if existing is not None:
        raise HTTPException(400, "شما برای این سفارش یک شکایت بازِ دیگر دارید")

    complaint = Complaint(
        order_id=order.id,
        filed_by=filed_by,
        against_user_id=against,
        reason=reason,
        status=ComplaintStatus.OPEN,
    )
    db.add(complaint)
    order.status = OrderStatus.DISPUTED
    await db.commit()
    await db.refresh(complaint)

    await notify.emit_to_staff("complaint:new", {"orderId": order.id, "complaintId": complaint.id})
    await _broadcast_order(order, "disputed", db)
    # طرف مقابل از ثبت شکایت باخبر می‌شود تا بتواند دفاعیه بنویسد
    if against:
        await notify.emit_to_user(
            against,
            "complaint:new",
            {
                "complaintId": complaint.id,
                "orderId": order.id,
                "filerName": user.full_name,
            },
        )
    return {"ok": True, "complaintId": complaint.id}


def _order_dict(o: Order, *, viewer: User | None = None) -> dict:
    """نمایش سفارش.

    `commission` و `operatorAmount` فقط به اپراتور/موسسه/ادمین نشان داده می‌شود؛
    مشتری نباید تقسیم‌بندی مالی (سهم اپراتور و کمیسیون) را ببیند.
    """
    data = {
        "id": o.id,
        "customerId": o.customer_id,
        "operatorId": o.operator_id,
        "instituteId": o.institute_id,
        "serviceTypeId": o.service_type_id,
        "serviceTypeName": o.service_type.name if o.service_type else None,
        "categoryName": o.service_type.name if o.service_type else None,  # سازگاری
        "title": o.title,
        "description": o.description,
        "location": o.location,
        "attachmentUrl": o.attachment_file,
        "status": o.status.value,
        "amount": o.amount,
        "rating": o.rating,
        # امتیازی که اپراتور به مشتری داده — هر دو طرف می‌بینند
        "customerRating": o.customer_rating,
        "customerRatingComment": o.customer_rating_comment or "",
        "createdAt": o.created_at.isoformat() if o.created_at else None,
        "updatedAt": o.updated_at.isoformat() if o.updated_at else None,
        "customerName": o.customer.full_name if o.customer else None,
        "operatorName": o.operator.full_name if o.operator else None,
        "customerOnline": bool(o.customer.is_online) if o.customer else False,
        "operatorOnline": bool(o.operator.is_online) if o.operator else False,
    }
    if viewer is not None and viewer.role == UserRole.CUSTOMER:
        return data
    data["commission"] = o.commission
    data["operatorAmount"] = o.operator_amount
    return data
