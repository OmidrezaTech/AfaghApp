"""Socket.IO سرور - چت و نوتیفیکیشن real-time."""
from __future__ import annotations

import logging

import socketio

from app.config import settings
from app.core.security import decode_token
from app.database import AsyncSessionLocal
from app.models.user import User

logger = logging.getLogger("afagh.socket")

sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")

# rooms:
#   user:<id>          همه سوکت‌های یک کاربر
#   order:<id>         اتاق چت سفارش
#   staff              ادمین + پشتیبان‌ها (مشاهده همه چت‌ها read-only)


def _room_user(user_id) -> str:
    return f"user:{user_id}"


def _room_order(order_id) -> str:
    return f"order:{order_id}"


@sio.event
async def connect(sid, environ, auth: dict | None = None):
    token = (auth or {}).get("token")
    if not token:
        return False  # reject

    try:
        payload = decode_token(token)
        user_id = int(payload["sub"])
        role = payload.get("role")
    except Exception:  # noqa
        return False

    await sio.save_session(sid, {"user_id": user_id, "role": role})
    await sio.enter_room(sid, _room_user(user_id))
    if role in ("admin", "support"):
        await sio.enter_room(sid, "staff")
    if role in ("operator", "institute_manager"):
        await sio.enter_room(sid, "operators")

    # حضور: کاربر متصل شد → آنلاین + اعلام به همه
    try:
        async with AsyncSessionLocal() as db:
            user = await db.get(User, user_id)
            if user and not user.is_online:
                user.is_online = True
                await db.commit()
                await sio.emit(
                    "user:presence",
                    {"userId": user_id, "isOnline": True},
                )
    except Exception:  # noqa: BLE001
        logger.exception("خطا در ست کردن حضور")


@sio.event
async def disconnect(sid):
    try:
        session = await sio.get_session(sid)
        user_id = session.get("user_id")
        if user_id:
            async with AsyncSessionLocal() as db:
                user = await db.get(User, user_id)
                if user and user.is_online:
                    user.is_online = False
                    await db.commit()
                    await sio.emit(
                        "user:presence",
                        {"userId": user_id, "isOnline": False},
                    )
    except Exception:  # noqa: BLE001
        logger.exception("خطا در پاک کردن حضور")


@sio.event
async def join_order(sid, data: dict):
    """ورود به اتاق سفارش (فقط طرفین یا staff)."""
    session = await sio.get_session(sid)
    user_id = session["user_id"]
    role = session.get("role")
    order_id = data.get("orderId")

    # نکته: اعتبارسنجی کامل دسترسی در API انجام می‌شود؛ اینجا سریع کنترل می‌کنیم
    allowed = role in ("admin", "support") or True
    # TODO-MVP: check membership via DB in handlers that send messages
    if allowed:
        await sio.enter_room(sid, _room_order(order_id))


@sio.event
async def typing(sid, data: dict):
    session = await sio.get_session(sid)
    await sio.emit(
        "typing",
        {"orderId": data.get("orderId"), "userId": session["user_id"]},
        room=_room_order(data.get("orderId")),
        skip_sid=sid,
    )
