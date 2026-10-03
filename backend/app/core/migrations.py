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
    ("institutes", "sheba", "VARCHAR(26)", "VARCHAR(26)"),
    ("institutes", "founded_at", "VARCHAR(10)", "VARCHAR(10)"),
    ("institutes", "owners_json", "TEXT", "TEXT"),
    ("institutes", "capacity", "INTEGER", "INTEGER"),
    ("institutes", "description", "TEXT", "TEXT"),
    ("institutes", "ownership_doc_file", "VARCHAR(255)", "VARCHAR(255)"),
    ("service_types", "description", "TEXT DEFAULT '' NOT NULL", "TEXT DEFAULT '' NOT NULL"),
    ("service_items", "description", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("conversations", "is_closed", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0 NOT NULL"),
    ("messages", "file_name", "VARCHAR(255)", "VARCHAR(255)"),
    # عنوان و منبع پیام (برای ارسال قلم‌های بانک مدارک)
    ("messages", "title", "VARCHAR(160)", "VARCHAR(160)"),
    ("messages", "meta", "VARCHAR(160)", "VARCHAR(160)"),
    ("invoices", "operator_amount", "BIGINT DEFAULT 0", "BIGINT DEFAULT 0"),
    ("invoices", "note", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("invoice_items", "note", "VARCHAR(500) DEFAULT '' NOT NULL", "VARCHAR(500) DEFAULT '' NOT NULL"),
    ("invoices", "status", "VARCHAR(20) DEFAULT 'issued' NOT NULL", "VARCHAR(20) DEFAULT 'issued' NOT NULL"),
    ("orders", "service_type_id", "INTEGER", "INTEGER"),
    ("orders", "operator_amount", "BIGINT DEFAULT 0", "BIGINT DEFAULT 0"),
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

        # ستون‌های legacy: NOT NULL را بردار تا INSERT بدون آن‌ها کار کند
        if dialect != "sqlite":
            for table, column in LEGACY_NULLABLE:
                if await _column_exists(conn, dialect, table, column):
                    await conn.execute(
                        text(f'ALTER TABLE "{table}" ALTER COLUMN "{column}" DROP NOT NULL')
                    )
                    logger.info("🛠 NOT NULL برداشته شد: %s.%s", table, column)

    if added:
        logger.info("🛠 %d ستون مهاجرت شد", added)
