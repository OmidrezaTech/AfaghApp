"""نوتیفیکیشن real-time از طریق Socket.IO."""
from __future__ import annotations

from app.realtime.socket_server import sio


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


async def emit_message_review(order_id, message: dict, user_ids=None):
    """نتیجه ریویو مدرک ضمیمه‌شده (بانک مدارک) توسط اپراتور."""
    data = {"orderId": order_id, "message": message}
    await sio.emit("message:review", data, room=_room_order(order_id))
    await sio.emit("message:review", data, room="staff")
    for uid in user_ids or []:
        if uid:
            await sio.emit("message:review", data, room=_room_user(uid))


async def emit_to_user(user_id, event: str, data: dict):
    await sio.emit(event, data, room=_room_user(user_id))


async def emit_to_staff(event: str, data: dict):
    await sio.emit(event, data, room="staff")
