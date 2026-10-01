"""نوتیفیکیشن real-time از طریق Socket.IO."""
from __future__ import annotations

from app.realtime.socket_server import sio


def _room_user(user_id) -> str:
    return f"user:{user_id}"


def _room_order(order_id) -> str:
    return f"order:{order_id}"


async def emit_order_new(order_id, customer_id, category_name: str):
    await sio.emit(
        "order:new",
        {"orderId": order_id, "customerId": customer_id, "category": category_name},
        room="operators",
    )


async def emit_order_status(order_id, status: str):
    await sio.emit("order:status", {"orderId": order_id, "status": status}, room=_room_order(order_id))


async def emit_message_new(order_id, message: dict):
    await sio.emit("message:new", {"orderId": order_id, "message": message}, room=_room_order(order_id))


async def emit_to_user(user_id, event: str, data: dict):
    await sio.emit(event, data, room=_room_user(user_id))


async def emit_to_staff(event: str, data: dict):
    await sio.emit(event, data, room="staff")
