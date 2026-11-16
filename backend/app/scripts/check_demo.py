"""Database-backed regressions for local accounts and wallet calculations; writes roll back."""
import asyncio
import os

from sqlalchemy import event, select

from app.database import AsyncSessionLocal, engine
from app.models.institute import InstituteContract
from app.models.order import Order
from app.models.payment import Transaction
from app.models.user import Institute, User, UserRole
from app.services import wallet


async def check():
    if os.environ.get("AFAGH_DEMO_MODE") != "true":
        raise RuntimeError("Run this check only in the local demo environment")
    async with AsyncSessionLocal() as db:
        users = {user.phone: user for user in (await db.execute(select(User).where(User.phone.in_([f"0900000000{i}" for i in range(5)])))).scalars()}
        assert len(users) == 5
        customer, independent, member, manager = [users[f"0900000000{i}"] for i in range(1, 5)]
        assert customer.role == UserRole.CUSTOMER and independent.role == member.role == UserRole.OPERATOR
        assert manager.role == UserRole.INSTITUTE_MANAGER and users["09000000000"].role == UserRole.ADMIN
        institute = await db.get(Institute, manager.institute_id)
        assert institute.manager_id == manager.id and member.institute_id == institute.id
        assert independent.institute_id is None
        assert await db.scalar(select(InstituteContract.id).where(InstituteContract.operator_id == member.id, InstituteContract.status == "active"))
        baseline = await wallet.customer_balance(db, customer.id)
        independent_before = await wallet.wallet_balance(db, independent.id)
        manager_before = await wallet.wallet_balance(db, manager.id)
        member_before = await wallet.wallet_balance(db, member.id)
        customer_id, manager_id = customer.id, manager.id
        statements = []
        def count_statements(*args):
            statements.append(args[2])
        event.listen(engine.sync_engine, "before_cursor_execute", count_statements)
        try:
            await wallet.customer_balance(db, customer.id)
            assert len(statements) == 1
            statements.clear()
            await wallet.wallet_balance(db, independent.id)
            assert len(statements) == 1
        finally:
            event.remove(engine.sync_engine, "before_cursor_execute", count_statements)
        try:
            db.add_all([
                Transaction(user_id=customer.id, kind="wallet_charge", amount=100),
                Transaction(user_id=customer.id, kind="wallet_refund", amount=25),
                Transaction(user_id=customer.id, kind="wallet_payment", amount=40),
                Transaction(user_id=customer.id, kind="commission", amount=999),
                Transaction(user_id=independent.id, kind="operator_credit", amount=200),
                Transaction(user_id=independent.id, kind="settlement", amount=60),
                Transaction(user_id=independent.id, kind="wallet_charge", amount=999),
            ])
            await db.flush()
            assert await wallet.customer_balance(db, customer.id) == baseline + 85
            assert await wallet.wallet_balance(db, independent.id) == independent_before + 140
            order_id = await db.scalar(select(Order.id).where(Order.operator_id == member.id).limit(1))
            assert order_id is not None
            # Institute IDs and user IDs belong to different tables.
            assert institute.id != manager.id
            await wallet.release_escrow_to_operator(db, order_id, member.id, institute.id, 12345)
            assert await wallet.wallet_balance(db, manager.id) == manager_before + 12345
            assert await wallet.wallet_balance(db, member.id) == member_before
        finally:
            await db.rollback()
        assert await wallet.customer_balance(db, customer_id) == baseline
        assert await wallet.wallet_balance(db, manager_id) == manager_before
        print("Five account roles and institute membership: passed")
        print("Wallet balances: one aggregate query each; credits/refunds/payments/settlements: passed")
        print("Institute payout goes to its manager, not to a matching numeric user ID: passed")
        print("All regression writes rolled back; balances preserved")


async def main():
    try:
        await check()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
