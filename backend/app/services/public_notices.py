"""Initial public registration and exam notices, curated on 24 Azar 1405."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.content import Announcement
from app.models.settings import SystemSetting

INITIALIZED = "external_registration_notices_initialized"
TEHRAN = ZoneInfo("Asia/Tehran")

LEGACY_EXAMPLES = (
    "از این پس اطلاعیه‌های آفاق‌اپ را در یک صفحه ببینید",
    "تعرفهٔ پایهٔ خدمات را در نرخنامه ببینید",
    "آخرین وضعیت سفارش از پنل کاربری قابل پیگیری است",
    "مدارک آماده را از بانک مدارک برای سفارش بفرستید",
    "فاکتور را در همان سفارش بررسی کنید",
    "راه‌های ارتباط با پشتیبانی در صفحهٔ تماس با ما",
)

# Times are local to Tehran. Midnight and end-of-day represent date-only announcements.
NOTICES = (
    {
        "title": "ثبت‌نام فروش فوق‌العاده کوییک RS سایپا",
        "body": "درخواست خرید کوییک RS در طرح‌های عادی، جوانی جمعیت و جایگزینی خودروی فرسوده از سامانهٔ فروش سایپا ثبت می‌شود.",
        "start": "2026-12-14T12:00",
        "deadline": "2026-12-17T12:00",
        "link": "https://saipa.iranecar.com/",
        "link_label": "سامانهٔ فروش سایپا",
        "source_name": "گجت‌نیوز، گزارش بخشنامهٔ سایپا",
        "source_url": "https://gadgetnews.net/1242302/saipa-quik-rs-sales-terms-with-new-price-azar-1405/",
    },
    {
        "title": "فرصت ثبت اعتراض جاماندگان کالابرگ",
        "body": "خانوارهایی که کالابرگ دریافت نکرده‌اند می‌توانند در بازهٔ اعلام‌شده درخواست بازبینی خود را در سامانهٔ حمایت ثبت کنند.",
        "start": "2026-12-16T00:00",
        "deadline": "2026-12-21T23:59:59",
        "link": "https://hemayat.sfara.ir/",
        "link_label": "سامانهٔ حمایت",
        "source_name": "حامیان ولایت، گفت‌وگوی فارس با معاون وزیر تعاون",
        "source_url": "https://hamiyannevelayat.ir/news/438337/جاماندگان-کالابرگ-بخوانند/",
    },
    {
        "title": "ثبت‌نام آزمون استخدامی میدان نفتی خشت و کنارتخته",
        "body": "داوطلبان واجد شرایط می‌توانند دفترچهٔ فراخوان را بخوانند و از سامانهٔ دانشکدهٔ سلمان فارسی کازرون ثبت‌نام کنند.",
        "start": "2026-12-12T20:00",
        "deadline": "2026-12-19T20:00",
        "link": "https://exam.kazerunsfu.ac.ir/",
        "link_label": "سامانهٔ آزمون کازرون",
        "source_name": "مسیر انرژی، گزارش زمان‌بندی آزمون",
        "source_url": "https://energypath.ir/یک-سال-پس-از-مطالبات-دهقان-ناصرآبادی-از/",
    },
    {
        "title": "ثبت‌نام آزمون استخدامی پتروشیمی میاندوآب",
        "body": "شرایط بومی‌بودن و رشته‌های موردنیاز در دفترچهٔ فراخوان گروه باختر آمده است. ثبت‌نام از سامانهٔ آزمون انجام می‌شود.",
        "start": "2026-12-12T00:00",
        "deadline": "2026-12-21T23:59:59",
        "link": "https://bakhtarpc2.iran-azmoon.ir/Register.aspx",
        "link_label": "سامانهٔ ثبت‌نام آزمون",
        "source_name": "خبر پتروشیمی، فراخوان و دفترچهٔ آزمون",
        "source_url": "https://petrochemiha.ir/فراخوان-استخدام-گروه-باختر-در-پتروشیم/",
    },
    {
        "title": "ثبت‌نام دورهٔ ۲۵۵ آزمون زبان تولیمو",
        "body": "آزمون دورهٔ ۲۵۵ در ۶ بهمن ۱۴۰۵ برگزار می‌شود. نام‌نویسی و راهنمای داوطلبان از مسیر سازمان سنجش در دسترس است.",
        "start": "2026-11-22T09:00",
        "deadline": "2027-01-21T23:59",
        "link": "https://www.sanjesh.org/",
        "link_label": "سازمان سنجش",
        "source_name": "معاونت آموزشی وزارت بهداشت",
        "source_url": "https://t.me/mededu_ir/3246",
    },
    {
        "title": "دریافت کارت آزمون استخدامی پالایشگاه شازند",
        "body": "داوطلبان ثبت‌نام‌شده می‌توانند کارت ورود به جلسه را برای آزمون ۳ دی ۱۴۰۵ از سامانهٔ معرفی‌شده در دفترچه دریافت کنند.",
        "start": "2026-12-19T00:00",
        "deadline": "2026-12-21T23:59:59",
        "link": "https://pnushazand.azmoon360.com/",
        "link_label": "سامانهٔ آزمون شازند",
        "source_name": "دفترچهٔ آزمون استخدامی پالایشگاه شازند",
        "source_url": "https://kargozin.com/wp-content/uploads/2026/11/دفترچه_استخدامی_پالایشگاه_شازند_1405.pdf#page=2",
    },
)


def tehran_datetime(value: str) -> datetime:
    return datetime.fromisoformat(value).replace(tzinfo=TEHRAN).astimezone(timezone.utc)


async def seed_public_notices(db: AsyncSession) -> None:
    if await db.get(SystemSetting, INITIALIZED) is not None:
        return

    await db.execute(
        update(Announcement)
        .where(Announcement.created_by.is_(None), Announcement.title.in_(LEGACY_EXAMPLES))
        .values(is_published=False)
    )
    titles = [notice["title"] for notice in NOTICES]
    existing = set(await db.scalars(select(Announcement.title).where(Announcement.title.in_(titles))))
    now = datetime.now(timezone.utc)
    for notice in NOTICES:
        if notice["title"] in existing:
            continue
        fields = {key: value for key, value in notice.items() if key not in ("start", "deadline")}
        db.add(Announcement(
            **fields,
            starts_at=tehran_datetime(notice["start"]),
            deadline_at=tehran_datetime(notice["deadline"]),
            level="info",
            is_public=True,
            is_published=True,
            published_at=now,
        ))
    db.add(SystemSetting(key=INITIALIZED, value="true", is_public=False))
