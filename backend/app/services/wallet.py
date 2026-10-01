"""منطق کیف پول و صندوق امانی (escrow)."""
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.payment import Transaction
from app.models.settings import SystemSetting


async def get_setting(db: AsyncSession, key: str, default: str | None = "") -> str | None:
    value = await db.scalar(select(SystemSetting.value).where(SystemSetting.key == key))
    return value if value is not None else default


def _parse_pct(raw: str | None, default: int) -> int:
    try:
        return max(0, min(50, int(float(raw))))
    except (TypeError, ValueError):
        return default


async def commission_percent(db: AsyncSession) -> int:
    """کمیسیون عمومی (پیش‌فرض) - از کمیسیون اپراتور؛ سازگاری با کدهای قبلی."""
    raw = await get_setting(db, "commission_percent", None)
    if raw is None:
        raw = await get_setting(db, "operator_commission_percent", "15")
    return _parse_pct(raw, 15)


async def operator_commission_percent(db: AsyncSession) -> int:
    """کمیسیون اپراتور آزاد - اگر تنظیم نشده باشد از کمیسیون عمومی استفاده می‌شود."""
    raw = await get_setting(db, "operator_commission_percent", "")
    if raw is None or raw == "":
        return await commission_percent(db)
    return _parse_pct(raw, await commission_percent(db))


async def institute_commission_percent(db: AsyncSession) -> int:
    """کمیسیون موسسه - اگر تنظیم نشده باشد از کمیسیون عمومی استفاده می‌شود."""
    raw = await get_setting(db, "institute_commission_percent", "")
    if raw is None or raw == "":
        return await commission_percent(db)
    return _parse_pct(raw, await commission_percent(db))


async def commission_percent_for_role(db: AsyncSession, role: str | None) -> int:
    """درصد کمیسیون بر اساس نقش طرف مقابل (اپراتور/موسسه)."""
    if role == "institute_manager":
        return await institute_commission_percent(db)
    if role == "operator":
        return await operator_commission_percent(db)
    return await commission_percent(db)


async def customer_balance(db: AsyncSession, user_id: int) -> int:
    """موجودی کیف پول مشتری = شارژهای تاییدشده - پرداخت‌های سفارش + برگشت‌ها."""
    credited = await db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.kind.in_(["wallet_charge", "wallet_refund"]),
        )
    )
    spent = await db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.kind == "wallet_payment",
        )
    )
    return int(credited or 0) - int(spent or 0)


async def wallet_balance(db: AsyncSession, user_id: int) -> int:
    """موجودی قابل تسویه اپراتور/موسسه = پول‌های آزادشده - تسویه‌شده‌ها."""
    credit = await db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.kind == "operator_credit",
        )
    )
    settled = await db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.kind == "settlement",
        )
    )
    return int(credit or 0) - int(settled or 0)


async def add_transaction(
    db: AsyncSession,
    user_id: int | None,
    order_id: int | None,
    kind: str,
    amount: int,
    description: str = "",
) -> Transaction:
    tx = Transaction(
        user_id=user_id,
        order_id=order_id,
        kind=kind,
        amount=amount,
        description=description,
    )
    db.add(tx)
    await db.flush()
    return tx


async def release_escrow_to_operator(
    db: AsyncSession,
    order_id: int,
    operator_user_id: int,
    institute_user_id: int | None,
    operator_amount: int,
) -> None:
    """آزادسازی پول صندوق به کیف پول اپراتور یا موسسه."""
    target = institute_user_id or operator_user_id
    await add_transaction(
        db,
        target,
        order_id,
        "operator_credit",
        operator_amount,
        "آزادسازی پول سفارش از صندوق",
    )
