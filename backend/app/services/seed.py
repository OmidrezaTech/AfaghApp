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

logger = logging.getLogger("afagh.seed")

DEFAULT_SETTINGS: list[tuple[str, str, str, bool]] = [
    ("first_run_setup_complete", "false", "راه‌اندازی اولیه تکمیل شده است", False),
    ("operator_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون اپراتور آزاد", True),
    ("institute_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون موسسه", True),
    ("support_phone", "021-0000000", "تلفن پشتیبانی", True),
    ("app_title", "آفاق‌اپ", "عنوان سایت", True),
    # ملی پیامک — پیش‌فرض غیرفعال؛ فقط ادمین می‌بیند و از همین پنل تنظیم می‌شود
    # حالت آزمایشی ورود: تا وقتی پیامک راه‌اندازی نشده، کد ثابت پذیرفته می‌شود.
    # با فعال‌شدن ملی پیامک خودکار خاموش می‌شود (بدون نیاز به ری‌استارت).
    ("sms_debug_mode", "false", "حالت آزمایشی ورود (کد ثابت، بدون پیامک)", False),
    ("melipayamak_enabled", "false", "ارسال پیامک ملی فعال است؟", False),
    ("melipayamak_user", "", "نام کاربری ملی پیامک", False),
    ("melipayamak_api_key", "", "کلید API ملی پیامک", False),
    ("melipayamak_sender", "", "شماره فرستنده ملی پیامک", False),
    ("melipayamak_otp_body_id", "378438", "کد الگوی OTP ملی پیامک", False),
    ("sms_otp_resend_minutes", "3", "فاصله ارسال مجدد OTP (دقیقه)", False),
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
    ("پرداخت", "راهنمای بررسی و پرداخت فاکتور سفارش و پیگیری تراکنش‌ها."),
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
        "درخواست خدمات اداری را آنلاین ثبت کنید، فاکتور را ببینید و مراحل انجام کار را از پنل پیگیری کنید.",
        """آفاق‌اپ بستری برای ثبت و پیگیری خدمات اداری است. مشتری درخواست را ثبت می‌کند و اپراتور پس از بررسی، جزئیات و فاکتور را در صفحه سفارش قرار می‌دهد.

## خدماتی که می‌توانید سفارش دهید
- امور مالیاتی و تنظیم اظهارنامه
- امور خودرو از استعلام خلافی تا تعویض پلاک
- ثبت شرکت و تغییرات ثبتی
- استعلام‌های ثبتی و محضر و اسناد رسمی

## چطور سفارش را پیگیری کنم؟
صفحه سفارش، وضعیت کار، پیام‌های مرتبط و فایل‌ها را در کنار هم نشان می‌دهد. برای پرسش درباره همان درخواست، از گفتگوی سفارش پیام بگذارید.

## چه زمانی پرداخت انجام می‌شود؟
اپراتور پس از بررسی درخواست، فاکتور را پیش از شروع کار صادر می‌کند. مبلغ و روش پرداخت را بررسی کنید و پس از پرداخت، مراحل انجام کار را در همان سفارش دنبال کنید.""",
    ),
    (
        "فاکتور و پرداخت سفارش در آفاق‌اپ",
        "escrow-payment-guide",
        "پرداخت",
        "پیش از پرداخت، مبلغ و روش پرداخت فاکتور را بررسی کنید؛ اپراتور پس از پرداخت کار را شروع می‌کند.",
        """پس از بررسی درخواست، اپراتور فاکتور را در صفحه سفارش ثبت می‌کند. پیش از پرداخت، شرح و مبلغ فاکتور را با دقت بخوانید.

## ۱. بررسی فاکتور
مبلغ، شرح کار و روش پرداخت را در صفحه سفارش ببینید. اگر پرسشی دارید، پیش از پرداخت در گفتگوی سفارش مطرح کنید.

## ۲. پرداخت و شروع کار
پس از پرداخت فاکتور، اپراتور انجام کار را شروع می‌کند. وضعیت سفارش را از پنل دنبال کنید.

## ۳. دریافت نتیجه
اپراتور نتیجه را در صفحه سفارش قرار می‌دهد. فایل‌ها و توضیحات را بررسی کنید و اگر به راهنمایی نیاز دارید، از همان صفحه پیام بگذارید.

اگر در پرداخت یا روند انجام کار مشکلی پیش آمد، از بخش پشتیبانی درخواست بررسی ثبت کنید.""",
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

## دریافت نتیجه
اپراتور نتیجه کار را در صفحه سفارش قرار می‌دهد تا آن را بررسی کنید.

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


async def seed_defaults(db: AsyncSession) -> None:
    # تنظیمات کارت بانکی قدیمی حذف می‌شوند (جایگزین: جدول کارت‌های واریز)
    stale = await db.scalars(
        select(SystemSetting).where(SystemSetting.key.in_(LEGACY_CARD_SETTINGS))
    )
    for row in stale:
        await db.delete(row)
        logger.info("🗑 تنظیم قدیمی حذف شد: %s", row.key)

    # This installation uses API Key authentication only; remove legacy password storage.
    old_sms_password = await db.get(SystemSetting, "melipayamak_password")
    if old_sms_password is not None:
        await db.delete(old_sms_password)
        logger.info("Removed legacy SMS password setting")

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

    # حساب مالک فقط از راه‌اندازی اولیهٔ محافظت‌شده ساخته می‌شود.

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

    # Encrypt credentials created by older versions without logging their values.
    from app.core.setting_secrets import SECRET_SETTING_KEYS, encrypt_setting
    for key in SECRET_SETTING_KEYS:
        row = await db.get(SystemSetting, key)
        if row is not None and row.value and not row.value.startswith("enc:v1:"):
            row.value = encrypt_setting(key, row.value)
            logger.info("Protected stored SMS credential: %s", key)

    await db.commit()
    logger.info("✅ Seed انجام شد")
