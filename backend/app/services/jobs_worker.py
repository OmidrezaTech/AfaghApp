"""پس‌زمینه: آزادسازی خودکار کارهایی که اپراتور در مهلت مقرر چت نکرده.

هر سفارشِ ACCEPTED که در CHAT_TIMEOUT_MINUTES دقیقه هیچ پیامی از اپراتور در چتش
ثبت نشده باشد، به صف اپراتورها برمی‌گردد (status=CREATED، operator خالی) و
به همه اپراتورهای آنلاین اطلاع داده می‌شود.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app.database import AsyncSessionLocal
from app.models.chat import Conversation, Message
from app.models.order import Order, OrderStatus
from app.models.user import AccountStatus, User, UserRole
from app.services import notify, sms
from app.routers.orders import CHAT_TIMEOUT_MINUTES

logger = logging.getLogger("afagh.worker")

WORKER_INTERVAL_SECONDS = 30


async def release_stale_orders(db) -> int:
    """سفارش‌های بی‌پاسخ را آزاد می‌کند و تعداد آزادشده را برمی‌گرداند."""
    now = datetime.now(timezone.utc)
    deadline = now - timedelta(minutes=CHAT_TIMEOUT_MINUTES)

    stale = (
        (
            await db.execute(
                select(Order).where(
                    Order.status == OrderStatus.ACCEPTED,
                    Order.operator_id.isnot(None),
                    Order.updated_at < deadline,
                )
            )
        )
        .scalars()
        .all()
    )

    released = 0
    for order in stale:
        # آیا اپراتور در چت پیامی داده؟
        conv = await db.scalar(select(Conversation).where(Conversation.order_id == order.id))
        operator_msg_exists = False
        if conv is not None:
            msg = await db.scalar(
                select(Message)
                .where(
                    Message.conversation_id == conv.id,
                    Message.sender_id == order.operator_id,
                    Message.kind != "system",
                )
                .limit(1)
            )
            operator_msg_exists = msg is not None
        if operator_msg_exists:
            continue

        # آزادسازی سفارش
        old_operator_id = order.operator_id
        order.operator_id = None
        order.institute_id = None
        order.status = OrderStatus.CREATED
        if conv is not None:
            conv.is_closed = True
            db.add(
                Message(
                    conversation_id=conv.id,
                    sender_id=old_operator_id or order.customer_id,
                    kind="system",
                    body=f"اپراتور در {CHAT_TIMEOUT_MINUTES} دقیقه پاسخ نداد؛ سفارش به صف اپراتورها برگشت.",
                )
            )
        await db.commit()

        released += 1
        logger.warning("⏰ سفارش #%s به دلیل عدم پاسخ اپراتور آزاد شد", order.id)

        await notify.emit_order_new(order.id, order.customer_id, order.title or "سفارشی")
        await notify.emit_to_user(order.customer_id, "order:released", {"orderId": order.id})
        if old_operator_id:
            await notify.emit_to_user(
                old_operator_id,
                "order:released",
                {"orderId": order.id},
            )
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
    return released


async def worker_loop() -> None:
    logger.info("🛰 worker آزادسازی خودکار شروع شد (هر %d ثانیه)", WORKER_INTERVAL_SECONDS)
    while True:
        try:
            async with AsyncSessionLocal() as db:
                n = await release_stale_orders(db)
                if n:
                    logger.info("⏰ %d سفارش آزاد شد", n)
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
                active_workers = (
                    await db.execute(
                        select(User).where(
                            User.role.in_([UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER]),
                            User.status == AccountStatus.ACTIVE,
                        )
                    )
                ).scalars().all()
                if not any(worker.is_online for worker in active_workers):
                    await sms.notify_new_jobs_offline(
                        db,
                        user_ids=[worker.id for worker in active_workers],
                        pending=pending,
                    )
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("💥 خطا در worker آزادسازی")
        await asyncio.sleep(WORKER_INTERVAL_SECONDS)
