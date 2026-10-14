"""مقادیر اولیه: تنظیمات کلان، نوع خدمات + نرخنامه نمونه، ادمین پیش‌فرض."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.content import BlogCategory, BlogPost
from app.models.services import ServiceItem, ServiceType
from app.models.settings import SystemSetting
from app.models.user import AccountStatus, User, UserRole

logger = logging.getLogger("afagh.seed")

DEFAULT_SETTINGS: list[tuple[str, str, str, bool]] = [
    ("operator_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون اپراتور آزاد", True),
    ("institute_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون موسسه", True),
    ("support_phone", "021-0000000", "تلفن پشتیبانی", True),
    ("app_title", "آفاق‌اپ", "عنوان سایت", True),
    # ملی پیامک — پیش‌فرض غیرفعال؛ فقط ادمین می‌بیند و از همین پنل تنظیم می‌شود
    # حالت آزمایشی ورود: تا وقتی پیامک راه‌اندازی نشده، کد ثابت پذیرفته می‌شود.
    # با فعال‌شدن ملی پیامک خودکار خاموش می‌شود (بدون نیاز به ری‌استارت).
    ("sms_debug_mode", "true", "حالت آزمایشی ورود (کد ثابت، بدون پیامک)", False),
    ("melipayamak_enabled", "false", "ارسال پیامک ملی فعال است؟", False),
    ("melipayamak_user", "", "نام کاربری ملی پیامک", False),
    ("melipayamak_password", "", "رمز ملی پیامک", False),
    ("melipayamak_api_key", "", "کلید API ملی پیامک", False),
    ("melipayamak_sender", "", "شماره فرستنده ملی پیامک", False),
    ("melipayamak_otp_body_id", "378438", "کد الگوی OTP ملی پیامک", False),
    ("melipayamak_job_body_id", "", "کد الگوی اعلان کار جدید", False),
    # تنظیمات قدیمی برای حفظ داده‌های نصب‌های قبلی؛ در رابط جدید نمایش داده نمی‌شوند
    ("melipayamak_body_id", "378438", "کد الگوی وبسرویس خدماتی", False),
    # اعلان پیامکی تغییر وضعیت سفارش — جدا از کد ورود
    ("sms_order_notifications", "false", "اعلان پیامکی تغییر وضعیت سفارش", False),
    # اعلام «کار جدید» به اپراتور آفلاین — حداکثر یک‌بار در ساعت
    ("sms_new_job_alert", "false", "اعلام کار جدید به اپراتور آفلاین", False),
    ("sms_new_job_interval_minutes", "60", "فاصله اعلان کار جدید (دقیقه)", False),
    ("sms_new_job_min_count", "1", "حداقل کارهای در صف برای اعلان", False),
]

# تنظیمات کارت بانکی قدیمی که با «کارت‌های واریز» جایگزین شد
LEGACY_CARD_SETTINGS = ("admin_card_number", "admin_card_holder", "admin_sheba")

# نرخنامه نمونه - مالک می‌تواند از پنل ادمین ویرایش/حذف/اضافه کند
SAMPLE_SERVICES: list[tuple[str, list[tuple[str, int]]]] = [
    ("امور مالیاتی", [("استعلام مالیاتی", 150000), ("تنظیم اظهارنامه", 800000)]),
    ("امور خودرو", [("استعلام خلافی", 150000), ("تعویض پلاک", 500000)]),
    ("ثبت شرکت", [("ثبت شرکت جدید", 2500000), ("تغییرات ثبتی", 900000)]),
]

# دسته‌بندی‌های اولیه وبلاگ — مالک بعداً می‌تواند نام، توضیح، ترتیب و حذف را عوض کند
SEED_CATEGORIES: list[tuple[str, str]] = [
    ("معرفی", "آشنایی با آفاق‌اپ، خدمات قابل انجام و نحوه کار پلتفرم."),
    ("پرداخت", "راهنمای پرداخت امن، صندوق اختصاصی و آزادسازی وجه پس از تأیید کار."),
    ("راهنما", "آموزش مرحله‌به‌مرحله ثبت سفارش و پیگیری کار در پنل کاربری."),
    ("پشتیبانی", "شکایت، داوری و نکات مهم درباره رسیدگی به اختلاف طرفین."),
    ("موسسه", "مدیریت موسسه، اعضا، تقویم حضور و تسویه درآمد اعضا."),
    ("عمومی", "مطالب عمومی و خبرهای آفاق‌اپ."),
]

# مقالات اولیه وبلاگ برای سئو (مدیر می‌تواند بعداً ویرایش یا حذف کند)
SEED_POSTS: list[tuple[str, str, str, str, str]] = [
    (
        "آفاق‌اپ چیست و چه خدماتی ارائه می‌دهد؟",
        "what-is-afaghapp",
        "معرفی",
        "آفاق‌اپ بستری است برای انجام آنلاین خدمات اداری از مالیات تا ثبت شرکت؛ با پرداخت امن و پیگیری لحظه‌ای.",
        """آفاق‌اپ یک پلتفرم خدمات اداری است که مشتری را به اپراتورهای متخصص وصل می‌کند؛ بدون آنکه لازم باشد درگیر پیگیری تلفنی و مراجعه حضوری شوید.

## خدماتی که می‌توانید سفارش دهید
- امور مالیاتی و تنظیم اظهارنامه
- امور خودرو از استعلام خلافی تا تعویض پلاک
- ثبت شرکت و تغییرات ثبتی
- استعلام‌های ثبتی و محضر و اسناد رسمی

## چرا آفاق‌اپ؟
هر سفارش یک گفتگوی اختصاصی دارد؛ پیام‌ها، فایل‌ها و فاکتور در همان گفتگو می‌ماند و هیچ‌چیز پس از پایان پاک نمی‌شود. این یعنی همیشه سند دارید.

## پرداخت امن چطور کار می‌کند؟
پس از تأیید اپراتور، فاکتور صادر می‌شود و پرداخت شما در صندوق اختصاصی نگه داشته می‌شود. این پول تا وقتی خروجی کار را تأیید نکنید به اپراتور منتقل نمی‌شود.""",
    ),
    (
        "پرداخت امن در آفاق‌اپ چگونه کار می‌کند؟",
        "escrow-payment-guide",
        "پرداخت",
        "پول شما تا تأیید نهایی کار در صندوق اختصاصی آفاق‌اپ می‌ماند و سپس به اپراتور یا موسسه واریز می‌شود.",
        """امنیت مالی مهم‌ترین دلیلی است که افراد به سمت پلتفرم‌های آنلاین می‌آیند. در آفاق‌اپ پرداخت شما سه مرحله دارد.

## ۱. صندوق امانی
پس از پرداخت، مبلغ به حساب صندوق اختصاصی سفارش واریز می‌شود؛ نه به حساب اپراتور و نه به حساب شما.

## ۲. اجرای کار
اپراتور کار را انجام می‌دهد و خروجی را در گفتگو بارگذاری می‌کند.

## ۳. آزادسازی
پس از اینکه تحویل کار را تأیید کردید، مبلغ منهای کمیسیون پلتفرم به کیف پول اپراتور یا موسسه منتقل می‌شود.

اگر از نتیجه راضی نبودید، می‌توانید شکایت ثبت کنید. پرونده به پشتیبانی می‌رود و داوری منصفانه انجام می‌شود.""",
    ),
    (
        "راهنمای ثبت سفارش: از ثبت تا تحویل کار",
        "order-journey",
        "راهنما",
        "مرحله به مرحله بدانید سفارش شما چه مسیری را طی می‌کند و در هر مرحله چه کاری از شما برمی‌آید.",
        """سفارش در آفاق‌اپ چند مرحله مشخص دارد و در هر مرحله می‌دانید کجای کار هستید.

## ثبت سفارش
نوع خدمت را انتخاب کنید، توضیحات و مدارک را بنویسید و سفارش را ثبت کنید.

## پذیرش اپراتور
اپراتور درخواست را بررسی و می‌پذیرد. در همین مرحله گفتگوی اختصاصی سفارش باز می‌شود.

## فاکتور و پرداخت
اپراتور فاکتور صادر می‌کند. پس از پرداخت، کار وارد مرحله اجرا می‌شود.

## تحویل و تأیید
خروجی کار در گفتگو قرار می‌گیرد. با تأیید شما، پول آزاد می‌شود.

## اگر مشکلی پیش آمد
ثبت شکایت در همان صفحه سفارش انجام می‌شود و پرونده به پشتیبانی می‌رود.""",
    ),
    (
        "اپراتور آزاد و موسسه چه تفاوتی دارند؟",
        "operator-vs-institute",
        "معرفی",
        "اپراتور آزاد مستقل کار می‌کند و موسسه با تیم، مدیریت مرخصی و ظرفیت مشخص فعالیت می‌کند.",
        """این سوال تقریباً برای همه تازه‌واردها پیش می‌آید. تفاوت در چند نکته است.

## اپراتور آزاد
- مستقل کار می‌کند و سفارش‌ها را از صف عمومی برمی‌دارد.
- کمیسیون پلتفرم به‌صورت درصدی از هر سفارش است.
- مدیریت زمان و ظرفیت کاملاً بر عهده خود اوست.

## اپراتور عضو موسسه
- سفارش‌ها از سوی مدیر موسسه به او تخصیص می‌یابد.
- تقویم حضور و مرخصی توسط مدیر موسسه ثبت می‌شود.
- تسویه به کیف پول موسسه انجام می‌شود.

## کدام بهتر است؟
اگر تازه‌کار هستید و می‌خواهید سفارش بگیرید، اپراتور آزاد شروع ساده‌تری است. اگر تیم دارید یا می‌خواهید منظم‌تر کار کنید، عضویت در موسسه معمولاً پایدارتر است.""",
    ),
    (
        "شکایت و داوری: چه وقت و چطور شکایت ثبت کنیم؟",
        "complaint-and-arbitration",
        "پشتیبانی",
        "اگر اپراتور تعهدش را انجام نداد، شکایت ثبت کنید؛ پرونده توسط پشتیبانی داوری می‌شود.",
        """هدف پلتفرم این است که اختلاف به دادگاه نکشد. برای همین سازوکار روشنی وجود دارد.

## ثبت شکایت
در صفحه سفارش، گزینه ثبت شکایت را بزنید و دلیل را کامل بنویسید. با ثبت شکایت، سفارش به وضعیت اختلاف می‌رود.

## دفاعیه
طرف مقابل می‌تواند در پرونده دفاعیه ثبت کند. متن دفاعیه برای داور قابل مشاهده است.

## داوری
پشتیبانی پرونده را بررسی می‌کند و یکی از این تصمیم‌ها را اعلام می‌کند:
- بازگشت مبلغ به مشتری
- پرداخت به اپراتور
- تقسیم مبلغ بین طرفین

## پیگیری
وضعیت شکایت را از بخش شکایات من در همه پنل‌ها دنبال می‌کنید.""",
    ),
    (
        "چگونه در آفاق‌اپ موسسه تاسیس کنیم؟",
        "how-to-found-an-institute",
        "موسسه",
        "مدیر موسسه با ثبت نام، تاریخ تأسیس، اسامی مالکیت و مدارک می‌تواند تیم اپراتوری بسازد.",
        """موسسه برای مجموعه‌هایی است که می‌خواهند چند اپراتور را زیر یک مدیریت واحد اداره کنند.

## اطلاعات لازم برای ثبت
- نام موسسه
- تاریخ تأسیس
- اسامی مالکیت (یک نفر برای انفرادی، چند نفر برای شرکتی)
- تعداد اپراتورهایی که می‌توانید پشتیبانی کنید
- توضیح معرفی

## مدارک اجباری
آپلود سند مالکیت یا اجاره‌نامه و جواز کسب. بدون این دو مدرک، ثبت انجام نمی‌شود.

## بعد از ثبت چه می‌شود؟
پس از تأیید ادمین، می‌توانید اپراتورهای آزاد را به موسسه دعوت کنید. دعوت‌کننده و اپراتور هر دو باید تأیید کنید تا عضویت نهایی شود.""",
    ),
]


async def _ensure_owner(db: AsyncSession) -> None:
    """حساب مالک را روی شمارهٔ پیش‌فرضِ فعلی می‌نشاند.

    شمارهٔ پیش‌فرض در طول زمان عوض شده (مثلاً از ۰۹۱۲۰۰۰۰۰۰۰ به شمارهٔ
    واقعی مالک). این تابع هر بار اجرا می‌شود و:

    - اگر مالکی با شمارهٔ پیش‌فرضِ فعلی وجود داشته باشد، کاری نمی‌کند
    - اگر مالک دیگری با شمارهٔ قدیمی وجود داشته باشد، شماره‌اش را به شمارهٔ
      جدید تغییر می‌دهد؛ حساب و تمام سابقهٔ مالی و داوری دست‌نخورده می‌ماند
    - اگر شمارهٔ جدید به کاربر دیگری (غیرمالک) تعلق دارد، آن کاربر مالک
      می‌شود و مالک قدیمی تعلیق می‌گردد تا سابقهٔ مالی‌اش محفوظ بماند
    - اگر هیچ مالکی نبود، حساب تازه ساخته می‌شود

    عمداً از «حذف» استفاده نشده: شمارهٔ قدیمی صرفاً از دسترس خارج می‌شود،
    ولی رکوردهایی که به شناسهٔ کاربر ارجاع دارند سالم می‌مانند.
    """
    target = (settings.DEFAULT_ADMIN_PHONE or "").strip()
    if not target:
        return

    owner = await db.scalar(
        select(User).where(User.phone == target).limit(1)
    )
    admins = (
        (await db.execute(select(User).where(User.role == UserRole.ADMIN)))
        .scalars()
        .all()
    )

    if owner is not None and owner in admins:
        # همه‌چیز درست است — فقط نام را با پیش‌فرض هم‌تراز می‌کنیم
        if not owner.full_name.strip():
            owner.full_name = settings.DEFAULT_ADMIN_NAME
        return

    if owner is not None:
        # کاربر دیگری با شمارهٔ پیش‌فرض وجود دارد: او مالک می‌شود
        logger.warning(
            "👤 شمارهٔ پیش‌فرض (%s) به حساب دیگری تعلق دارد؛ همان به مالک تبدیل شد",
            target,
        )
        owner.role = UserRole.ADMIN
        owner.status = AccountStatus.ACTIVE
        for other in admins:
            if other.id != owner.id:
                other.status = AccountStatus.SUSPENDED
                other.is_online = False
        return

    if admins:
        # مالک با شمارهٔ قدیمی: شماره عوض می‌شود، نه خودِ حساب
        old = admins[0]
        logger.info(
            "👤 شمارهٔ مالک از %s به %s تغییر کرد (سابقه حفظ شد)",
            old.phone,
            target,
        )
        old.phone = target
        old.role = UserRole.ADMIN
        old.status = AccountStatus.ACTIVE
        if not old.full_name.strip():
            old.full_name = settings.DEFAULT_ADMIN_NAME
        return

    db.add(
        User(
            phone=target,
            full_name=settings.DEFAULT_ADMIN_NAME or "مدیر سیستم",
            role=UserRole.ADMIN,
            status=AccountStatus.ACTIVE,
        )
    )
    logger.info("👤 حساب مالک روی شمارهٔ %s ساخته شد", target)


async def seed_defaults(db: AsyncSession) -> None:
    # تنظیمات کارت بانکی قدیمی حذف می‌شوند (جایگزین: جدول کارت‌های واریز)
    stale = await db.scalars(
        select(SystemSetting).where(SystemSetting.key.in_(LEGACY_CARD_SETTINGS))
    )
    for row in stale:
        await db.delete(row)
        logger.info("🗑 تنظیم قدیمی حذف شد: %s", row.key)

    # تنظیمات
    for key, value, label, is_public in DEFAULT_SETTINGS:
        existing = await db.scalar(select(SystemSetting).where(SystemSetting.key == key))
        if existing is None:
            db.add(SystemSetting(key=key, value=value, label=label, is_public=is_public))

    # Preserve an administrator's existing OTP bodyId when introducing the
    # dedicated OTP setting on an upgraded installation.
    old_otp_body = await db.scalar(
        select(SystemSetting).where(SystemSetting.key == "melipayamak_body_id")
    )
    new_otp_body = await db.scalar(
        select(SystemSetting).where(SystemSetting.key == "melipayamak_otp_body_id")
    )
    if (
        old_otp_body is not None
        and new_otp_body is not None
        and old_otp_body.value
        and old_otp_body.value != "378438"
        and new_otp_body.value == "378438"
    ):
        new_otp_body.value = old_otp_body.value

    # نرخنامه نمونه (اگر خالی باشد)
    has_types = await db.scalar(select(ServiceType).limit(1))
    if has_types is None:
        for sort, (tname, items) in enumerate(SAMPLE_SERVICES):
            t = ServiceType(name=tname, sort_order=sort, is_active=True)
            db.add(t)
            await db.flush()
            for isort, (iname, price) in enumerate(items):
                db.add(ServiceItem(service_type_id=t.id, name=iname, base_price=price, sort_order=isort))
        logger.info("نرخنامه نمونه ساخته شد")

    # ادمین پیش‌فرض
    await _ensure_owner(db)

    # دسته‌بندی‌های وبلاگ (idempotent) — فقط اگر هنوز هیچ دسته‌ای ثبت نشده باشد
    from app.routers.content import category_slug  # lazy: جلوگیری از حلقه import

    if await db.scalar(select(BlogCategory).limit(1)) is None:
        for sort, (cname, cdesc) in enumerate(SEED_CATEGORIES):
            db.add(
                BlogCategory(
                    name=cname,
                    slug=category_slug(cname),
                    description=cdesc,
                    sort_order=sort,
                    is_active=True,
                )
            )
        logger.info("دسته‌بندی‌های اولیه وبلاگ ساخته شد")

    # دسته‌هایی که فقط روی مقاله‌ها هستند (داده قدیمی) هم رکورد بگیرند
    known = set((await db.execute(select(BlogCategory.name))).scalars().all())
    used = (await db.execute(select(BlogPost.category).distinct())).scalars().all()
    for name in used:
        if name and name not in known:
            db.add(BlogCategory(name=name, slug=category_slug(name), sort_order=len(known), is_active=True))
            known.add(name)
            logger.info(f"دسته مقالات قدیمی ساخته شد: {name}")

    # مقالات اولیه وبلاگ (فقط یک بار ساخته می‌شوند)
    has_posts = await db.scalar(select(BlogPost).limit(1))
    if has_posts is None:
        now = datetime.now(timezone.utc)
        for i, (title, slug, category, excerpt, body) in enumerate(SEED_POSTS):
            db.add(
                BlogPost(
                    title=title,
                    slug=slug,
                    body=body.strip(),
                    excerpt=excerpt,
                    category=category,
                    seo_title=title,
                    seo_description=excerpt[:300],
                    author_name="تیم آفاق‌اپ",
                    is_published=True,
                    published_at=now - timedelta(days=len(SEED_POSTS) - i),
                )
            )
        logger.info("مقالات اولیه وبلاگ ساخته شد")

    await db.commit()
    logger.info("✅ Seed انجام شد")
