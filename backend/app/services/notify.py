"""نوتیفیکیشن real-time از طریق Socket.IO."""
from __future__ import annotations

import logging

from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models.user import AccountStatus, User, UserRole
from app.realtime.socket_server import sio

logger = logging.getLogger("afagh.notify")


def _push_content(event: str, data: dict) -> tuple[str, str, str]:
    """Short, privacy-safe browser notification for an application event."""
    order_id = data.get("orderId")
    order_url = f"/app/orders/{order_id}" if order_id else "/app"
    content = {
        "order:status": ("به‌روزرسانی سفارش", "وضعیت سفارش شما تغییر کرد.", order_url),
        "order:paid": ("پرداخت سفارش", "پرداخت سفارش با موفقیت ثبت شد.", order_url),
        "order:delivered": ("سفارش تحویل شد", "برای بررسی سفارش وارد آفاق‌اپ شوید.", order_url),
        "order:invoiced": ("فاکتور جدید", "برای مشاهده و پرداخت فاکتور وارد آفاق‌اپ شوید.", order_url),
        "order:accepted": ("اپراتور سفارش را پذیرفت", "گفتگو و جزئیات سفارش در آفاق‌اپ در دسترس است.", order_url),
        "order:cancelled": ("سفارش لغو شد", "جزئیات سفارش را در آفاق‌اپ ببینید.", order_url),
        "message:new": ("پیام جدید", "در گفتگوی سفارش شما پیام تازه‌ای ثبت شده است.", order_url),
        "message:review": ("مدرک بررسی شد", "نتیجهٔ بررسی مدرک در گفتگوی سفارش ثبت شد.", order_url),
        "wallet:charge-approved": ("کیف پول شارژ شد", "موجودی کیف پول شما به‌روزرسانی شد.", "/app/wallet"),
        "wallet:charge-rejected": ("درخواست شارژ بررسی شد", "برای دیدن نتیجه وارد آفاق‌اپ شوید.", "/app/wallet"),
        "settlement:paid": ("تسویه انجام شد", "وضعیت تسویه را در کیف پول ببینید.", "/app/wallet"),
        "settlement:rejected": ("درخواست تسویه بررسی شد", "جزئیات را در کیف پول آفاق‌اپ ببینید.", "/app/wallet"),
        "support:new-message": ("پیام پشتیبانی", "در گفتگوی پشتیبانی پیام تازه‌ای دارید.", "/support-center"),
        "complaint:resolved": ("شکایت بررسی شد", "نتیجهٔ بررسی را در آفاق‌اپ ببینید.", order_url),
        "institute:invited": ("دعوت‌نامهٔ همکاری", "یک دعوت‌نامهٔ جدید در آفاق‌اپ دارید.", "/institute"),
        "institute:invite-accepted": ("دعوت‌نامه پذیرفته شد", "وضعیت اعضای موسسه به‌روزرسانی شد.", "/institute"),
        "institute:invite-rejected": ("دعوت‌نامه رد شد", "وضعیت اعضای موسسه به‌روزرسانی شد.", "/institute"),
    }
    if event in content:
        return content[event]
    return ("اعلان آفاق‌اپ", "یک به‌روزرسانی جدید دارید.", "/admin" if event.startswith(("complaint:", "wallet:", "settlement:", "support:")) else "/app")


async def _push_users(user_ids, event: str, data: dict) -> None:
    ids = list(dict.fromkeys(uid for uid in (user_ids or []) if uid))
    if not ids:
        return
    from app.services.web_push import send_push_to_users

    title, body, url = _push_content(event, data)
    try:
        async with AsyncSessionLocal() as db:
            offline_ids = (
                await db.execute(
                    select(User.id).where(
                        User.id.in_(ids),
                        User.status == AccountStatus.ACTIVE,
                        User.is_online == False,  # noqa: E712
                    )
                )
            ).scalars().all()
            await send_push_to_users(db, list(offline_ids), title=title, body=body, url=url)
    except Exception:  # noqa: BLE001 — خطای اعلان نباید عملیات اصلی را مختل کند
        logger.exception("آماده‌سازی اعلان مرورگر ناموفق بود")


def _room_user(user_id) -> str:
    return f"user:{user_id}"


def _room_order(order_id) -> str:
    return f"order:{order_id}"


async def emit_order_new(order_id, customer_id, category_name: str):
    data = {"orderId": order_id, "customerId": customer_id, "category": category_name}
    await sio.emit("order:new", data, room="operators")
    # ادمین/پشتیبان هم لیست سفارش‌هایشان real-time به‌روز شود
    await sio.emit("order:new", data, room="staff")


async def emit_order_status(order_id, status: str):
    """تغییر وضعیت سفارش.

    فقط به room سفارش و تیم نظارت می‌رود؛ مشتری و اپراتور همیشه در آن room
    نیستند و با «باز بودن صفحه چت» عضویت می‌کنند. برای اینکه لیست سفارش‌های
    کاربر بدون رفرش به‌روز شود، رویداد به اتاق شخصی طرفین هم فرستاده می‌شود.
    """
    data = {"orderId": order_id, "status": status}
    await sio.emit("order:status", data, room=_room_order(order_id))
    await sio.emit("order:status", data, room="staff")


async def emit_order_status_for_users(order_id, status: str, user_ids):
    """همان emit_order_status ولی به‌علاوه اتاق شخصی طرفین سفارش."""
    await emit_order_status(order_id, status)
    for uid in user_ids:
        if uid:
            await sio.emit(
                "order:status", {"orderId": order_id, "status": status},
                room=_room_user(uid),
            )
    await _push_users(user_ids, "order:status", {"orderId": order_id, "status": status})


async def emit_message_new(order_id, message: dict, user_ids=None):
    """پیام جدید در چت سفارش.

    علاوه بر room سفارش و تیم نظارت، به اتاق شخصی طرفین هم می‌رود تا لیست
    گفتگوها بدون باز بودن صفحه چت هم به‌روز شود.
    """
    data = {"orderId": order_id, "message": message}
    await sio.emit("message:new", data, room=_room_order(order_id))
    await sio.emit("message:new", data, room="staff")
    for uid in user_ids or []:
        if uid:
            await sio.emit("message:new", data, room=_room_user(uid))
    recipients = [uid for uid in (user_ids or []) if uid != message.get("senderId")]
    if message.get("kind") != "system":
        await _push_users(recipients, "message:new", {"orderId": order_id})


async def emit_message_review(order_id, message: dict, user_ids=None):
    """نتیجه ریویو مدرک ضمیمه‌شده (بانک مدارک) توسط اپراتور."""
    data = {"orderId": order_id, "message": message}
    await sio.emit("message:review", data, room=_room_order(order_id))
    await sio.emit("message:review", data, room="staff")
    for uid in user_ids or []:
        if uid:
            await sio.emit("message:review", data, room=_room_user(uid))
    await _push_users(
        [uid for uid in (user_ids or []) if uid != message.get("senderId")],
        "message:review",
        {"orderId": order_id},
    )


async def emit_to_user(user_id, event: str, data: dict):
    await sio.emit(event, data, room=_room_user(user_id))
    await _push_users([user_id], event, data)


async def emit_to_staff(event: str, data: dict):
    await sio.emit(event, data, room="staff")
    try:
        async with AsyncSessionLocal() as db:
            staff_ids = (
                await db.execute(
                    select(User.id).where(
                        User.role.in_([UserRole.ADMIN, UserRole.SUPPORT]),
                        User.status == AccountStatus.ACTIVE,
                    )
                )
            ).scalars().all()
        await _push_users(staff_ids, event, data)
    except Exception:  # noqa: BLE001
        logger.exception("ارسال اعلان مرورگر به پشتیبانی ناموفق بود")
