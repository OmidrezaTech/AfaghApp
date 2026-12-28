"""Socket.IO سرور - چت و نوتیفیکیشن real-time."""
from __future__ import annotations

import asyncio
import logging
import time

import socketio
from sqlalchemy import select
from app.models.order import Order
from app.order_access import can_read_order, can_type_in_order

from app.config import settings
from app.core.security import decode_token
from app.database import AsyncSessionLocal
from app.models.user import AccountStatus, User

logger = logging.getLogger("afagh.socket")

sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins=[origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()])
_user_sids: dict[int, set[str]] = {}
_expiry_tasks: dict[str, asyncio.Task] = {}
_last_typing: dict[str, float] = {}

# rooms:
#   user:<id>          همه سوکت‌های یک کاربر
#   order:<id>         اتاق چت سفارش
#   staff              ادمین + پشتیبان‌ها (مشاهده همه چت‌ها read-only)


def _room_user(user_id) -> str:
    return f"user:{user_id}"


def _room_order(order_id) -> str:
    return f"order:{order_id}"


async def set_operator_room(user_id: int, online: bool) -> None:
    """Keep every tab in the available-order room in sync with presence."""
    for sid in tuple(_user_sids.get(user_id, ())):
        if online:
            await sio.enter_room(sid, "operators")
        else:
            await sio.leave_room(sid, "operators")


async def _disconnect_at_expiry(sid: str, expiration: int) -> None:
    await asyncio.sleep(max(0, expiration - time.time()))
    await sio.disconnect(sid)


@sio.event
async def connect(sid, environ, auth: dict | None = None):
    token = auth.get("token") if isinstance(auth, dict) else None
    if not isinstance(token, str):
        return False

    try:
        payload = decode_token(token)
        user_id = int(payload["sub"])
        expires = int(payload["exp"])
        async with AsyncSessionLocal() as db:
            user = await db.get(User, user_id)
            if not user or user.status == AccountStatus.SUSPENDED:
                return False
            # The signed role can be stale; always establish rooms from the DB.
            role = user.role.value
            is_active = user.status == AccountStatus.ACTIVE
            changed = is_active and not user.is_online
            if changed:
                user.is_online = True
                await db.commit()
    except Exception:
        logger.warning("Realtime authentication rejected")
        return False
    await sio.save_session(sid, {"user_id": user_id, "role": role, "exp": expires})
    _user_sids.setdefault(user_id, set()).add(sid)
    await sio.enter_room(sid, _room_user(user_id))
    if is_active and role in ("admin", "support"):
        await sio.enter_room(sid, "staff")
    if is_active and role in ("operator", "institute_manager"):
        await sio.enter_room(sid, "operators")
    _expiry_tasks[sid] = asyncio.create_task(_disconnect_at_expiry(sid, expires))
    if changed:
        await sio.emit("user:presence", {"userId": user_id, "isOnline": True})


@sio.event
async def disconnect(sid, reason=None):
    task = _expiry_tasks.pop(sid, None)
    if task is not None and task is not asyncio.current_task():
        task.cancel()
    _last_typing.pop(sid, None)
    try:
        session = await sio.get_session(sid)
        user_id = session.get("user_id")
        if user_id:
            sessions = _user_sids.get(user_id, set())
            sessions.discard(sid)
            if sessions:
                return
            _user_sids.pop(user_id, None)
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


async def _order_access(sid: str, data: dict, *, typing_only: bool = False) -> tuple[int, int] | None:
    if not isinstance(data, dict):
        return None
    order_id = data.get("orderId")
    if type(order_id) is not int or not 1 <= order_id <= 2147483647:
        return None
    try:
        session = await sio.get_session(sid)
        user_id = session["user_id"]
        if session["exp"] <= time.time():
            await sio.disconnect(sid)
            return None
        async with AsyncSessionLocal() as db:
            row = (await db.execute(
                select(User.role, User.status, User.institute_id, Order.customer_id, Order.operator_id, Order.institute_id)
                .select_from(User).join(Order, Order.id == order_id).where(User.id == user_id)
            )).one_or_none()
        if row is None:
            return None
        role, status, institute, customer, operator, order_institute = row
        if status != AccountStatus.ACTIVE:
            return None
        allowed = can_type_in_order(user_id, role.value, customer, operator) if typing_only else can_read_order(
            user_id, role.value, institute, customer, operator, order_institute,
        )
        return (user_id, order_id) if allowed else None
    except Exception:
        logger.warning("Realtime order authorization failed")
        return None


@sio.event
async def join_order(sid, data: dict):
    access = await _order_access(sid, data)
    if not access:
        return {"ok": False}
    await sio.enter_room(sid, _room_order(access[1]))
    return {"ok": True}


@sio.event
async def typing(sid, data: dict):
    now = time.monotonic()
    if now - _last_typing.get(sid, 0) < 1:
        return
    _last_typing[sid] = now
    access = await _order_access(sid, data, typing_only=True)
    if access:
        user_id, order_id = access
        await sio.emit("typing", {"orderId": order_id, "userId": user_id}, room=_room_order(order_id), skip_sid=sid)
