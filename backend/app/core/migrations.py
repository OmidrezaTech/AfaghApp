"""مهاجرت سبک ستون‌ها - برای جلوگیری از کرش استارتاپ روی دیتابیس قدیمی.

create_all جدول‌های جدید را می‌سازد اما ستونِ جدید به جدول موجود اضافه نمی‌کند؛
این ماژول ستون‌های جدید را idempotent اضافه می‌کند تا اپ روی دیتابیس قدیمی هم بالا بیاید.
هم SQLite (توسعه) و هم PostgreSQL (داکر/پروداکشن) پشتیبانی می‌شوند.
"""
from __future__ import annotations

import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.database import engine

logger = logging.getLogger("afagh.migrations")

# ستون‌های legacy که دیگر در مدل‌ها نیستند ولی در دیتابیس‌های قدیمی NOT NULL مانده‌اند
LEGACY_NULLABLE: list[tuple[str, str]] = [
    ("orders", "category_id"),
]

# (جدول، ستون، تعریف SQL برای Postgres / تعریف SQL برای SQLite)
COLUMN_MIGRATIONS: list[tuple[str, str, str, str]] = [
    # فیلدهای قرارداد روی دعوت‌نامه (قرارداد پس از پذیرش رسمی می‌شود)
    ("institute_invites", "pay_type", "VARCHAR(15) DEFAULT 'commission' NOT NULL", "VARCHAR(15) DEFAULT 'commission' NOT NULL"),
    ("institute_invites", "commission_percent", "INTEGER", "INTEGER"),
    ("institute_invites", "fixed_salary", "BIGINT", "BIGINT"),
    ("institute_invites", "benefits", "TEXT DEFAULT '' NOT NULL", "TEXT DEFAULT '' NOT NULL"),
    ("institute_invites", "working_hours", "VARCHAR(200) DEFAULT '' NOT NULL", "VARCHAR(200) DEFAULT '' NOT NULL"),
    ("institute_invites", "legal_terms", "TEXT DEFAULT '' NOT NULL", "TEXT DEFAULT '' NOT NULL"),
    ("institute_invites", "duration_months", "INTEGER", "INTEGER"),
    ("institute_invites", "trial_days", "INTEGER", "INTEGER"),
    ("institute_invites", "monthly_leave_days", "INTEGER", "INTEGER"),
    ("institute_contracts", "duration_months", "INTEGER", "INTEGER"),
    ("institute_contracts", "trial_days", "INTEGER", "INTEGER"),
    ("institute_contracts", "monthly_leave_days", "INTEGER", "INTEGER"),
    ("operator_attendance", "leave_from", "VARCHAR(5)", "VARCHAR(5)"),
    ("operator_attendance", "leave_to", "VARCHAR(5)", "VARCHAR(5)"),
    ("users", "national_id", "VARCHAR(20)", "VARCHAR(20)"),
    ("users", "address", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("users", "postal_code", "VARCHAR(20) DEFAULT '' NOT NULL", "VARCHAR(20) DEFAULT '' NOT NULL"),
    ("users", "email", "VARCHAR(120)", "VARCHAR(120)"),
    ("users", "birth_date", "VARCHAR(10)", "VARCHAR(10)"),
    ("users", "national_card_file", "VARCHAR(255)", "VARCHAR(255)"),
    ("users", "sheba", "VARCHAR(26)", "VARCHAR(26)"),
    ("users", "institute_id", "INTEGER", "INTEGER"),
    ("users", "avatar_file", "VARCHAR(255)", "VARCHAR(255)"),
    ("users", "permissions_json", "TEXT", "TEXT"),
    ("users", "password_hash", "VARCHAR(255)", "VARCHAR(255)"),
    ("institutes", "sheba", "VARCHAR(26)", "VARCHAR(26)"),
    ("institutes", "founded_at", "VARCHAR(10)", "VARCHAR(10)"),
    ("institutes", "owners_json", "TEXT", "TEXT"),
    ("institutes", "capacity", "INTEGER", "INTEGER"),
    ("institutes", "description", "TEXT", "TEXT"),
    ("institutes", "ownership_doc_file", "VARCHAR(255)", "VARCHAR(255)"),
    ("service_types", "description", "TEXT DEFAULT '' NOT NULL", "TEXT DEFAULT '' NOT NULL"),
    ("service_items", "description", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("service_items", "cover_image", "VARCHAR(255)", "VARCHAR(255)"),
    ("conversations", "is_closed", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0 NOT NULL"),
    ("messages", "file_name", "VARCHAR(255)", "VARCHAR(255)"),
    # عنوان و منبع پیام (برای ارسال قلم‌های بانک مدارک)
    ("messages", "title", "VARCHAR(160)", "VARCHAR(160)"),
    ("messages", "meta", "VARCHAR(160)", "VARCHAR(160)"),
    # ریویو مدرک ضمیمه‌شده (مدرک بانک مدارک که برای سفارش فرستاده می‌شود)
    ("messages", "review_status", "VARCHAR(20) DEFAULT 'none' NOT NULL", "VARCHAR(20) DEFAULT 'none' NOT NULL"),
    ("messages", "reviewed_by", "INTEGER", "INTEGER"),
    ("messages", "review_note", "VARCHAR(500)", "VARCHAR(500)"),
    ("messages", "reviewed_at", "TIMESTAMP WITH TIME ZONE", "DATETIME"),
    # داده ساختاریافته پیام سیستمی (اقلام فاکتور/مبلغ پرداخت به‌صورت JSON)
    ("messages", "data", "TEXT", "TEXT"),
    # اصلاح مبلغ شارژ کیف پول توسط ادمین (مبلغ اعلامی کاربر حفظ می‌شود)
    ("wallet_charges", "original_amount", "BIGINT DEFAULT 0 NOT NULL", "BIGINT DEFAULT 0 NOT NULL"),
    ("wallet_charges", "amount_edited_by", "INTEGER", "INTEGER"),
    # رسید کارت‌به‌کارت به فاکتور همان سفارش منتسب می‌شود
    ("payment_receipts", "invoice_id", "INTEGER", "INTEGER"),
    ("invoices", "operator_amount", "BIGINT DEFAULT 0", "BIGINT DEFAULT 0"),
    ("invoices", "note", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("invoice_items", "note", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("invoices", "status", "VARCHAR(20) DEFAULT 'issued' NOT NULL", "VARCHAR(20) DEFAULT 'issued' NOT NULL"),
    ("orders", "service_type_id", "INTEGER", "INTEGER"),
    ("orders", "operator_amount", "BIGINT DEFAULT 0", "BIGINT DEFAULT 0"),
    # امتیاز اپراتور به مشتری (+ نظر کوتاه)
    ("orders", "customer_rating", "DOUBLE PRECISION", "REAL"),
    ("orders", "customer_rating_comment", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    # دفاعیه طرف مقابل در پرونده شکایت
    ("complaints", "defense_text", "TEXT", "TEXT"),
    ("complaints", "defense_by", "INTEGER", "INTEGER"),
    ("complaints", "defense_at", "TIMESTAMP WITH TIME ZONE", "DATETIME"),
    # وبلاگ / صفحه معرفی (SEO)
    ("blog_posts", "slug", "VARCHAR(160)", "VARCHAR(160)"),
    ("blog_posts", "excerpt", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("blog_posts", "cover_image", "VARCHAR(255)", "VARCHAR(255)"),
    ("blog_posts", "seo_title", "VARCHAR(160)", "VARCHAR(160)"),
    ("blog_posts", "seo_description", "VARCHAR(300)", "VARCHAR(300)"),
    ("blog_posts", "author_name", "VARCHAR(80) DEFAULT 'آفاق‌اپ' NOT NULL", "VARCHAR(80) DEFAULT 'آفاق‌اپ' NOT NULL"),
    ("blog_posts", "category", "VARCHAR(40) DEFAULT 'عمومی' NOT NULL", "VARCHAR(40) DEFAULT 'عمومی' NOT NULL"),
    ("blog_posts", "is_published", "BOOLEAN DEFAULT FALSE NOT NULL", "INTEGER DEFAULT 0 NOT NULL"),
    ("blog_posts", "published_at", "TIMESTAMP WITH TIME ZONE", "DATETIME"),
    ("announcements", "starts_at", "TIMESTAMP WITH TIME ZONE", "DATETIME"),
    ("announcements", "deadline_at", "TIMESTAMP WITH TIME ZONE", "DATETIME"),
    ("announcements", "source_url", "VARCHAR(1000)", "VARCHAR(1000)"),
    ("announcements", "source_name", "VARCHAR(120)", "VARCHAR(120)"),
]


async def _column_exists(conn: AsyncConnection, dialect: str, table: str, column: str) -> bool:
    if dialect == "sqlite":
        rows = await conn.execute(text(f'PRAGMA table_info("{table}")'))
        return any(r[1] == column for r in rows.fetchall())
    # postgresql
    res = await conn.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_name = :t AND column_name = :c LIMIT 1"
        ),
        {"t": table, "c": column},
    )
    return res.first() is not None


async def _column_type(conn: AsyncConnection, dialect: str, table: str, column: str) -> str:
    """نوع فعلی ستون (برای تشخیص نیاز به تغییر نوع)."""
    if dialect == "sqlite":
        rows = await conn.execute(text(f'PRAGMA table_info("{table}")'))
        for r in rows.fetchall():
            if r[1] == column:
                return (r[2] or "").upper()
        return ""
    res = await conn.execute(
        text(
            "SELECT data_type FROM information_schema.columns "
            "WHERE table_name = :t AND column_name = :c LIMIT 1"
        ),
        {"t": table, "c": column},
    )
    row = res.first()
    return (row[0] if row else "").lower()


# تغییر نوع ستون‌های موجود (idempotent)
TYPE_CHANGES: list[tuple[str, str, str, str]] = [
    # امتیاز سفارش اعشاری شد تا نیم‌امتیاز (۳٫۵) هم پذیرفته شود
    ("orders", "rating", "DOUBLE PRECISION", "REAL"),
    ("orders", "customer_rating", "DOUBLE PRECISION", "REAL"),
]


# گشاد کردن طول ستون‌های متنی موجود (idempotent).
# در Postgres، درج مقدار بلندتر از حد ستون باعث StringDataRightTruncation و
# پاسخ ۵۰۰ می‌شود؛ SQLite این محدودیت را اعمال نمی‌کند، پس فقط Postgres.
LENGTH_CHANGES: list[tuple[str, str, str]] = [
    ("disputes", "outcome", "VARCHAR(60)"),
]


async def run_column_migrations() -> None:
    """هر ستونِ موجود در لیست که در دیتابیس نیست را اضافه می‌کند."""
    dialect = engine.dialect.name
    added = 0
    async with engine.begin() as conn:  # type: AsyncConnection
        for table, column, ddl_pg, ddl_sqlite in COLUMN_MIGRATIONS:
            ddl = ddl_sqlite if dialect == "sqlite" else ddl_pg
            if not await _column_exists(conn, dialect, table, column):
                await conn.execute(text(f'ALTER TABLE "{table}" ADD COLUMN "{column}" {ddl}'))
                logger.info("🛠 ستون اضافه شد: %s.%s", table, column)
                added += 1

        # تغییر نوع ستون‌های موجود (مثلاً orders.rating به اعشاری)
        for table, column, new_pg, new_sqlite in TYPE_CHANGES:
            if not await _column_exists(conn, dialect, table, column):
                continue
            current = await _column_type(conn, dialect, table, column)
            wanted = (new_sqlite if dialect == "sqlite" else new_pg).lower()
            # نوع‌های عددی معادل در نظر گرفته می‌شوند (double/real/numeric)
            if current in (wanted, "double precision", "real", "numeric", "float"):
                continue
            if dialect == "sqlite":
                # SQLite نوع ستون را در عمل تغییر نمی‌دهد؛ چون SQLite
                # ذخیره‌سازی اعشار را به‌صورت خودکار (NUMERIC affinity) انجام
                # می‌دهد، برای همین نیازی به بازسازی جدول نیست.
                logger.info(
                    "🛠 نوع %s.%s روی SQLite (%s) نیاز به تغییر ندارد",
                    table, column, current,
                )
                continue
            await conn.execute(
                text(
                    f'ALTER TABLE "{table}" ALTER COLUMN "{column}" '
                    f'TYPE {new_pg} USING "{column}"::double precision'
                )
            )
            logger.info("🛠 نوع ستون تغییر کرد: %s.%s → %s", table, column, wanted)
            added += 1

        if dialect != "sqlite":
            # گشاد کردن طول ستون‌های متنی — در Postgres درج مقدار بلندتر از حد
            # ستون باعث StringDataRightTruncation و پاسخ ۵۰۰ می‌شود.
            for table, column, widen_pg in LENGTH_CHANGES:
                if not await _column_exists(conn, dialect, table, column):
                    continue
                await conn.execute(
                    text(
                        f'ALTER TABLE "{table}" ALTER COLUMN "{column}" TYPE {widen_pg}'
                    )
                )
                logger.info("🛠 طول ستون گشاد شد: %s.%s → %s", table, column, widen_pg)
                added += 1

            # ستون‌های legacy: NOT NULL را بردار تا INSERT بدون آن‌ها کار کند
            for table, column in LEGACY_NULLABLE:
                if await _column_exists(conn, dialect, table, column):
                    await conn.execute(
                        text(f'ALTER TABLE "{table}" ALTER COLUMN "{column}" DROP NOT NULL')
                    )
                    logger.info("🛠 NOT NULL برداشته شد: %s.%s", table, column)

    if added:
        logger.info("🛠 %d ستون مهاجرت شد", added)
