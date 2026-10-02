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
    data = {"orderId": order_id, "status": status}
    # طرفین سفارش + تیم نظارت (ادمین/پشتیبان) تا لیست‌ها real-time به‌روز شود
    await sio.emit("order:status", data, room=_room_order(order_id))
    await sio.emit("order:status", data, room="staff")


async def emit_message_new(order_id, message: dict):
    data = {"orderId": order_id, "message": message}
    # طرفین سفارش (اتاق چت) + تیم نظارت (ادمین/پشتیبان) تا لیست‌ها real-time به‌روز شود
    await sio.emit("message:new", data, room=_room_order(order_id))
    await sio.emit("message:new", data, room="staff")


async def emit_to_user(user_id, event: str, data: dict):
    await sio.emit(event, data, room=_room_user(user_id))


async def emit_to_staff(event: str, data: dict):
    await sio.emit(event, data, room="staff")
