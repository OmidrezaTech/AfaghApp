"""Idempotent local training accounts and history; never runs in production."""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import func, select, text

from app.config import settings
from app.database import AsyncSessionLocal, engine
from app.models.chat import Conversation, Message
from app.models.content import Announcement
from app.models.deposit_cards import DepositCard
from app.models.institute import InstituteContract, OperatorAttendance
from app.models.order import Order, OrderStatus
from app.models.payment import Invoice, InvoiceItem, Transaction
from app.models.services import ServiceType
from app.models.settings import SystemSetting
from app.models.user import AccountStatus, Institute, OperatorProfile, User, UserRole
from app.models.vault import VaultItem

LEGACY_MARKER = "afagh_local_demo_v1"
MARKER = "afagh_local_demo_v2"
ACCOUNTS = [
    ("09000000000", "مدیر آفاق", UserRole.ADMIN),
    ("09000000001", "امید رضایی", UserRole.CUSTOMER),
    ("09000000002", "سارا احمدی", UserRole.OPERATOR),
    ("09000000003", "نگار کریمی", UserRole.OPERATOR),
    ("09000000004", "آرش مرادی", UserRole.INSTITUTE_MANAGER),
]


async def setting(db, key, value):
    row = await db.get(SystemSetting, key)
    if row:
        row.value = value
    else:
        db.add(SystemSetting(key=key, value=value, label="تنظیمات محیط محلی", is_public=False))


async def history(db, customer, independent, member, manager, institute, services):
    """History has matching invoices and ledger entries, with no net change to customer credit."""
    now = datetime.now(timezone.utc)
    total_paid = 0
    schedules = [(independent, [1, 2, 3, 2, 4, 5]), (member, [1, 1, 2, 2, 3, 3]), (manager, [0, 1, 1, 2, 1, 2])]
    for person, counts in schedules:
        for month_index, count in enumerate(counts):
            offset = 5 - month_index
            absolute_month = now.year * 12 + now.month - 1 - offset
            year, month_zero = divmod(absolute_month, 12)
            for number in range(count):
                service = services[(month_index + number) % len(services)] if services else None
                requested = datetime(year, month_zero + 1, min(4 + number * 3, now.day if offset == 0 else 25), 9, tzinfo=timezone.utc)
                requested = min(requested, now - timedelta(hours=4))
                completed = min(requested + timedelta(hours=3), now)
                amount = [150000, 250000, 420000, 800000][(number + month_index) % 4]
                commission = amount * 15 // 100
                in_institute = person.id in (member.id, manager.id)
                order = Order(customer_id=customer.id, operator_id=person.id, institute_id=institute.id if in_institute else None,
                              service_type_id=service.id if service else None, title=service.name if service else "پیگیری خدمات اداری",
                              description="بررسی مدارک، انجام مراحل اداری و ارسال نتیجه", status=OrderStatus.COMPLETED,
                              amount=amount, commission=commission, operator_amount=amount-commission,
                              rating=[4.5, 5.0, 4.0, 5.0][number % 4], created_at=requested, updated_at=completed)
                db.add(order)
                await db.flush()
                invoice = Invoice(order_id=order.id, amount=amount, commission=commission, operator_amount=amount-commission,
                                  note="انجام خدمات و بررسی مدارک", status="paid", created_at=requested)
                conversation = Conversation(order_id=order.id, customer_id=customer.id, operator_id=person.id,
                                            is_closed=True, created_at=requested, updated_at=completed)
                db.add_all([invoice, conversation])
                await db.flush()
                db.add_all([
                    InvoiceItem(invoice_id=invoice.id, title=order.title, quantity=1, unit_price=amount, total=amount),
                    Message(conversation_id=conversation.id, sender_id=person.id, body="درخواست شما انجام شد و نتیجه آماده است.", created_at=completed),
                    Message(conversation_id=conversation.id, sender_id=customer.id, body="نتیجه را دریافت و بررسی کردم. سپاسگزارم.", created_at=completed),
                    Transaction(user_id=customer.id, order_id=order.id, kind="wallet_payment", amount=amount, description="پرداخت فاکتور درخواست", created_at=requested),
                    Transaction(user_id=None, order_id=order.id, kind="escrow", amount=amount, description="پرداخت فاکتور به صندوق", created_at=requested),
                    Transaction(user_id=None, order_id=order.id, kind="escrow", amount=-amount, description="تسویه وجه صندوق پس از تأیید نتیجه", created_at=completed),
                    Transaction(user_id=manager.id if in_institute else person.id, order_id=order.id, kind="operator_credit", amount=amount-commission, description="درآمد انجام درخواست", created_at=completed),
                    Transaction(user_id=None, order_id=order.id, kind="commission", amount=commission, description="کمیسیون خدمات", created_at=completed),
                ])
                total_paid += amount
    db.add(Transaction(user_id=customer.id, kind="wallet_charge", amount=total_paid,
                       description="شارژ کیف پول", created_at=now-timedelta(days=190)))
    await db.flush()
    for person, _ in schedules:
        average, count = (await db.execute(select(func.avg(Order.rating), func.count(Order.rating)).where(Order.operator_id == person.id))).one()
        person.avg_rating = float(average or 0)
        person.rating_count = count


async def clean_presentation(db):
    phones = [phone for phone, _, _ in ACCOUNTS]
    for person in (await db.execute(select(User).where(User.phone.in_(phones)))).scalars():
        if person.address in ["نشانی نمایشی برای آموزش", "نشانی نمایشی اپراتور"]:
            person.address = "تهران، خیابان ملاصدرا"
        profile = await db.scalar(select(OperatorProfile).where(OperatorProfile.user_id == person.id))
        if profile and profile.bio == "حساب آزمایشی برای تمرین پذیرش و انجام درخواست‌ها":
            profile.bio = "متخصص پیگیری خدمات اداری و بررسی مدارک"


async def seed_demo():
    if os.environ.get("AFAGH_DEMO_MODE") != "true":
        raise RuntimeError("Demo seeding is allowed only in the isolated demo Compose environment.")
    async with AsyncSessionLocal() as db:
        if engine.dialect.name == "postgresql":
            await db.execute(text("SELECT pg_advisory_xact_lock(14050001)"))
        if await db.get(SystemSetting, MARKER):
            await clean_presentation(db)
            await db.commit()
            print("All five accounts already initialized; existing data and balances preserved.")
            return
        upgrading = await db.get(SystemSetting, LEGACY_MARKER) is not None
        if not upgrading and await db.scalar(select(func.count(User.id))):
            raise RuntimeError("Refusing to seed a database that already contains users.")
        users = {}
        for phone, name, role in ACCOUNTS:
            user = await db.scalar(select(User).where(User.phone == phone))
            if user and user.role != role:
                raise RuntimeError(f"Account {phone} already has a different role; no changes applied.")
            if not user:
                user = User(phone=phone, full_name=name, role=role, status=AccountStatus.ACTIVE,
                            address="تهران، خیابان ملاصدرا", postal_code="0000000000", email=f"account{phone[-1]}@example.com")
                db.add(user)
            elif "آزمایشی" in user.full_name:
                user.full_name = name
            users[phone] = user
        await db.flush()
        admin, customer, independent, member, manager = [users[phone] for phone, _, _ in ACCOUNTS]
        institute = await db.scalar(select(Institute).where(Institute.manager_id == manager.id))
        if not institute:
            institute = Institute(name="مؤسسه خدمات آفاق", manager_id=manager.id, status=AccountStatus.ACTIVE, capacity=5,
                                  description="ارائهٔ خدمات مالیاتی، ثبتی و امور اداری", owners_json=json.dumps([manager.full_name], ensure_ascii=False))
            db.add(institute)
            await db.flush()
        manager.institute_id = member.institute_id = institute.id
        for person in [independent, member, manager]:
            if not await db.scalar(select(OperatorProfile.id).where(OperatorProfile.user_id == person.id)):
                db.add(OperatorProfile(user_id=person.id, bio="متخصص پیگیری خدمات اداری و بررسی مدارک"))
        contract = await db.scalar(select(InstituteContract.id).where(InstituteContract.operator_id == member.id, InstituteContract.institute_id == institute.id))
        if not contract:
            db.add(InstituteContract(institute_id=institute.id, operator_id=member.id, invited_by=manager.id,
                                     pay_type="commission", commission_percent=75, status="active", working_hours="شنبه تا چهارشنبه، ۹ تا ۱۷",
                                     benefits="امکان همکاری و پشتیبانی تیمی", duration_months=12, monthly_leave_days=2,
                                     responded_at=datetime.now(timezone.utc)))
        today = datetime.now(ZoneInfo("Asia/Tehran")).date()
        for offset in range(7):
            day = today-timedelta(days=offset)
            exists = await db.scalar(select(OperatorAttendance.id).where(OperatorAttendance.operator_id == member.id, OperatorAttendance.day == day))
            if not exists:
                db.add(OperatorAttendance(operator_id=member.id, institute_id=institute.id, day=day, status="off" if day.weekday() == 4 else "present"))
        for key, value in {"first_run_setup_complete":"true", "sms_debug_mode":"true", "melipayamak_enabled":"false", "sms_order_notifications":"false", "sms_new_job_alert":"false"}.items():
            await setting(db, key, value)
        services = list((await db.execute(select(ServiceType).order_by(ServiceType.id))).scalars())
        if not upgrading:
            waiting = Order(customer_id=customer.id, service_type_id=services[0].id if services else None,
                            title="استعلام وضعیت مالیاتی", description="لطفاً وضعیت پرونده و مدارک موردنیاز بررسی شود.", status=OrderStatus.CREATED)
            accepted = Order(customer_id=customer.id, operator_id=independent.id, service_type_id=services[0].id if services else None,
                             title="تنظیم اظهارنامه", description="بررسی مدارک و آماده‌سازی اظهارنامه", status=OrderStatus.ACCEPTED)
            db.add_all([waiting, accepted])
            await db.flush()
            conversation = Conversation(order_id=accepted.id, customer_id=customer.id, operator_id=independent.id)
            db.add(conversation)
            await db.flush()
            db.add_all([
                Message(conversation_id=conversation.id, sender_id=independent.id, body="سلام، مدارک شما را بررسی می‌کنم و فاکتور را می‌فرستم."),
                Message(conversation_id=conversation.id, sender_id=customer.id, body="سلام، ممنونم. مدارک درخواست را از بانک مدارک ارسال می‌کنم."),
                Transaction(user_id=customer.id, kind="wallet_charge", amount=1000000, description="شارژ کیف پول"),
                DepositCard(title="کارت واریز", card_number="0000000000000000", holder="آفاق", bank_name="", is_active=True),
                VaultItem(user_id=customer.id, group_name="اطلاعات درخواست", label="کد پیگیری", value="AF-1405-001"),
                VaultItem(user_id=customer.id, group_name="مدارک درخواست", label="فرم درخواست", file_url="/uploads/demo/demo-document.txt", file_name="فرم-درخواست.txt"),
            ])
        else:
            replacements = {"آزمایشی: درخواست آمادهٔ پذیرش": ("استعلام وضعیت مالیاتی", "لطفاً وضعیت پرونده و مدارک موردنیاز بررسی شود."),
                            "آزمایشی: گفتگو و صدور فاکتور": ("تنظیم اظهارنامه", "بررسی مدارک و آماده‌سازی اظهارنامه")}
            for order in (await db.execute(select(Order).where(Order.customer_id == customer.id, Order.title.in_(replacements)))).scalars():
                order.title, order.description = replacements[order.title]
            for announcement in (await db.execute(select(Announcement).where(Announcement.title == "محیط آزمایشی آفاق", Announcement.created_by == admin.id))).scalars():
                announcement.is_published = False
            for row in (await db.execute(select(Transaction).where(Transaction.user_id == customer.id, Transaction.description == "اعتبار اولیهٔ آزمایشی؛ پول واقعی نیست"))).scalars():
                row.description = "شارژ کیف پول"
            for card in (await db.execute(select(DepositCard).where(DepositCard.card_number == "0000000000000000", DepositCard.title == "کارت نمایشی - واریز واقعی نکنید"))).scalars():
                card.title, card.holder, card.bank_name, card.note = "کارت واریز", "آفاق", "", None
            for item in (await db.execute(select(VaultItem).where(VaultItem.user_id == customer.id))).scalars():
                if item.group_name == "اطلاعات آزمایشی": item.group_name = "اطلاعات درخواست"
                if item.group_name == "مدارک آزمایشی": item.group_name = "مدارک درخواست"
                if item.label == "کد پیگیری نمونه": item.label, item.value = "کد پیگیری", "AF-1405-001"
                if item.file_url == "/uploads/demo/demo-document.txt": item.label, item.file_name = "فرم درخواست", "فرم-درخواست.txt"
            messages = {"سلام! این گفتگوی آزمایشی شماست. می‌توانید پیام و مدرک بفرستید و مراحل کار را تمرین کنید.": "سلام، مدارک شما را بررسی می‌کنم و فاکتور را می‌فرستم.",
                        "آماده‌ام مراحل ثبت درخواست، صدور فاکتور و پرداخت آزمایشی را یاد بگیرم.": "سلام، ممنونم. مدارک درخواست را از بانک مدارک ارسال می‌کنم."}
            for message in (await db.execute(select(Message).where(Message.body.in_(messages), Message.sender_id.in_([customer.id, independent.id])))).scalars():
                message.body = messages[message.body]
        sample_dir = Path(settings.UPLOAD_DIR)/"demo"
        sample_dir.mkdir(parents=True, exist_ok=True)
        (sample_dir/"demo-document.txt").write_text("فرم درخواست خدمات اداری\nکد پیگیری: AF-1405-001\nموضوع: بررسی مدارک و پیگیری درخواست\n", encoding="utf-8")
        for person, title in [(member, "پیگیری مدارک ثبتی"), (manager, "پیگیری پرونده شرکت")]:
            order = Order(customer_id=customer.id, operator_id=person.id, institute_id=institute.id,
                          service_type_id=services[-1].id if services else None, title=title,
                          description="بررسی مدارک پرونده و اعلام مراحل بعدی", status=OrderStatus.ACCEPTED)
            db.add(order)
            await db.flush()
            conversation = Conversation(order_id=order.id, customer_id=customer.id, operator_id=person.id)
            db.add(conversation)
            await db.flush()
            db.add(Message(conversation_id=conversation.id, sender_id=person.id, body="سلام، درخواست شما در مؤسسه پذیرفته شد. لطفاً مدارک پرونده را بفرستید."))
        await history(db, customer, independent, member, manager, institute, services)
        await setting(db, LEGACY_MARKER, "true")
        await setting(db, MARKER, "true")
        await clean_presentation(db)
        await db.commit()
        print("Initialized five local accounts, an institute, its member contract, attendance and performance history.")
        print("Customer 09000000001 | Independent 09000000002 | Member 09000000003 | Manager 09000000004 | Admin 09000000000")
        print("Local OTP: 12345. Existing customer balance preserved during upgrade.")


async def main():
    try:
        await seed_demo()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
