"""مقادیر اولیه: تنظیمات کلان، نوع خدمات + نرخنامه نمونه، ادمین پیش‌فرض."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.content import BlogCategory, BlogPost
from app.models.services import ServiceItem, ServiceType
from app.models.settings import SystemSetting
from app.models.user import User, UserRole
from app.services.public_notices import seed_public_notices

logger = logging.getLogger("afagh.seed")

SUPPORT_PHONE = "09106105620"

DEFAULT_SETTINGS: list[tuple[str, str, str, bool]] = [
    ("first_run_setup_complete", "false", "راه‌اندازی اولیه تکمیل شده است", False),
    ("operator_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون اپراتور آزاد", True),
    ("institute_commission_percent", str(settings.COMMISSION_PERCENT), "درصد کمیسیون موسسه", True),
    ("support_phone", SUPPORT_PHONE, "تلفن پشتیبانی", True),
    ("support_email", "", "ایمیل پشتیبانی", True),
    ("support_address", "", "نشانی تماس", True),
    ("app_title", "آفاق‌اپ", "عنوان سایت", True),
    # ملی پیامک — پیش‌فرض غیرفعال؛ فقط ادمین می‌بیند و از همین پنل تنظیم می‌شود
    # حالت آزمایشی ورود: تا وقتی پیامک راه‌اندازی نشده، کد ثابت پذیرفته می‌شود.
    # با فعال‌شدن ملی پیامک خودکار خاموش می‌شود (بدون نیاز به ری‌استارت).
    ("sms_debug_mode", "false", "حالت آزمایشی ورود (کد ثابت، بدون پیامک)", False),
    ("melipayamak_enabled", "false", "ارسال پیامک ملی فعال است؟", False),
    ("melipayamak_api_mode", "legacy", "نوع اتصال ملی‌پیامک", False),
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

LANDING_SERVICES = [
    ("استعلام و هویت", "پیگیری امور هویتی و بررسی اطلاعات ثبت‌شده.", [
        ("پیگیری وضعیت کارت ملی", "بررسی وضعیت درخواست با اطلاعات و شناسه پیگیری موجود."),
        ("استعلام کد پستی", "بررسی کد پستی با نشانی کامل اعلام‌شده."),
    ]),
    ("خدمات رفاهی و مسکن", "راهنمایی و ثبت درخواست در سامانه‌های رفاهی و مسکن.", [
        ("ثبت اطلاعات املاک و اسکان", "بررسی نشانی محل سکونت و ثبت اطلاعات در سامانه مربوط."),
        ("پیگیری وضعیت یارانه", "بررسی وضعیت درخواست و راهنمایی برای تکمیل اطلاعات خانوار."),
    ]),
    ("امور قضایی", "راهنمایی استفاده از خدمات الکترونیکی قضایی.", [
        ("راهنمای ثبت‌نام ثنا", "راهنمای تکمیل فرم و طی مراحل احراز هویت توسط صاحب حساب."),
        ("راهنمای مشاهده ابلاغیه", "راهنمای یافتن و دریافت ابلاغیه در حساب شخصی ثنا."),
    ]),
    ("ثبت‌نام و امور اداری", "تکمیل فرم‌ها و پیگیری درخواست‌های اینترنتی.", [
        ("ثبت‌نام اینترنتی و تکمیل فرم", "تکمیل فرم با اطلاعات تأییدشده و هماهنگی برای ارسال نهایی."),
        ("پیگیری ثبت‌نام آزمون", "بررسی وضعیت و رسید ثبت‌نام با شناسه پیگیری."),
    ]),
    ("تایپ و ویراستاری", "آماده‌سازی متن و تحویل نسخهٔ قابل ویرایش.", [
        ("تایپ فارسی از روی تصویر", "بازنویسی متن خوانا و تحویل فایل قابل ویرایش با قالب توافق‌شده."),
        ("ویراستاری متن فارسی", "اصلاح املا، نشانه‌گذاری و یکدست‌سازی متن متناسب با کاربرد آن."),
    ]),
    ("ترجمه تخصصی", "ترجمهٔ متون آموزشی و کاری با بررسی موضوع و حجم متن.", [
        ("ترجمه تخصصی متن", "زبان مقصد، حوزه متن و قالب خروجی پیش از صدور فاکتور هماهنگ می‌شود."),
    ]),
    ("پاورپوینت و امور دانشجویی", "خدمات آماده‌سازی ارائه و قالب‌بندی مدارک آموزشی.", [
        ("طراحی پاورپوینت", "طراحی اسلاید از روی محتوای ارسالی و تحویل فایل قابل ویرایش."),
        ("صفحه‌آرایی و قالب‌بندی گزارش", "تنظیم تیترها، فهرست و شماره‌گذاری مطابق شیوه‌نامه ارسالی."),
        ("تبدیل فایل و آماده‌سازی PDF", "تبدیل و مرتب‌سازی فایل‌ها با توجه به کیفیت ورودی و خروجی موردنیاز."),
    ]),
]


async def seed_landing_catalog(db: AsyncSession):
    key = "landing_catalog_seed_v1"
    if await db.get(SystemSetting, key) is not None:
        return
    existing = (await db.scalars(select(ServiceType))).all()
    names = {category.name for category in existing}
    next_sort = max((category.sort_order for category in existing), default=-1) + 1
    for offset, (name, description, items) in enumerate(LANDING_SERVICES):
        if name in names:
            continue
        category = ServiceType(name=name, description=description, sort_order=next_sort + offset)
        category.items = [
            ServiceItem(name=title, description=details, base_price=0, sort_order=index)
            for index, (title, details) in enumerate(items)
        ]
        db.add(category)
    db.add(SystemSetting(key=key, value="true", label="کاتالوگ اولیه لندینگ", is_public=False))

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


# راهنماهای محصول برای نصب تازه و نسخه‌هایی که از قبل وبلاگ دارند.
PUBLIC_GUIDES = [
    (
        "چطور مدارک را در بانک مدارک ذخیره و برای سفارش ارسال کنیم؟",
        "using-document-vault",
        "راهنما",
        "اطلاعات و فایل‌های پرکاربرد را یک‌بار در بانک مدارک ثبت کنید و در سفارش درست با کارشناس به اشتراک بگذارید.",
        """بانک مدارک برای اطلاعاتی است که هنگام ثبت یا پیگیری چند سفارش دوباره لازم می‌شوند. متن و فایل را می‌توانید جدا از گفتگوی سفارش نگه دارید.

## مدرک را قابل پیدا کردن کنید
از پنل مشتری بانک مدارک را باز کنید. برای هر مورد عنوانی روشن، مثل فرم درخواست یا کد پیگیری، بنویسید. موارد مربوط به یک موضوع را در گروه مشخص بگذارید تا هنگام گفتگو سریع پیدا شوند.

## فقط مدرک مرتبط را برای کارشناس بفرستید
گفتگوی سفارش را باز کنید و از گزینهٔ ارسال مدارک، موارد مربوط به همان کار را انتخاب کنید. پیش از ارسال بررسی کنید که فایل باز می‌شود و به سفارش درستی پیوست شده است. رمز ورود و کد تأیید پیامکی را در گفتگو نفرستید.

## اگر نسخهٔ تازه‌ای دارید
برای فایل تازه عنوان متمایز بگذارید و در گفتگو مشخص کنید کدام نسخه باید بررسی شود. کارشناس می‌تواند فایل و پرسش شما را در صفحهٔ همان سفارش کنار هم ببیند.""",
    ),
    (
        "قیمت پایه و مبلغ فاکتور چه فرقی دارند؟",
        "base-price-and-final-invoice",
        "پرداخت",
        "نرخنامه برای برآورد اولیه است. شرح کار و مبلغی که باید بپردازید در فاکتور همان سفارش مشخص می‌شود.",
        """در صفحهٔ [خدمات و تعرفه‌ها](/services) قیمت پایهٔ هر خدمت نوشته شده است. این عدد برای مقایسهٔ گزینه‌ها پیش از ثبت درخواست به کار می‌آید.

## پیش از ثبت سفارش
عنوان خدمت و توضیحاتش را بخوانید. اگر کار شما ترکیبی از چند مورد است، آن‌ها را در توضیح سفارش بنویسید تا کارشناس بداند چه نتیجه‌ای می‌خواهید.

## پیش از پرداخت
وقتی فاکتور در صفحهٔ سفارش آمد، شرح کار، مبلغ و جزئیات را بررسی کنید. اگر موردی مبهم است، پرسش را در گفتگوی همان سفارش مطرح کنید تا پاسخ کنار فاکتور بماند. پس از روشن شدن جزئیات، پرداخت را از گزینهٔ فاکتور انجام دهید.""",
    ),
    (
        "وضعیت سفارش‌ها در پنل آفاق‌اپ چه معنایی دارد؟",
        "understanding-order-status",
        "راهنما",
        "فرق ثبت درخواست، پذیرش، انتظار پرداخت، انجام کار و تحویل نتیجه را بدانید و مرحلهٔ بعد را پیدا کنید.",
        """برای پیگیری، سفارش موردنظر را از پنل باز کنید. وضعیت بالای صفحه نشان می‌دهد سفارش در کدام مرحله است و پیام‌های کارشناس جزئیات همان مرحله را توضیح می‌دهند.

## ثبت و پذیرش
پس از ثبت، درخواست برای بررسی در دسترس کارشناسان قرار می‌گیرد. وقتی کارشناس آن را پذیرفت، گفتگو را باز کنید و مدرک یا توضیحات خواسته‌شده را بفرستید.

## فاکتور و انجام کار
در مرحلهٔ فاکتور، جزئیات و مبلغ را بررسی کنید. پس از پرداخت، وضعیت درخواست را در همان صفحه ببینید. اگر کارشناس مدرک دیگری لازم داشته باشد، پیامش در گفتگو ثبت می‌شود.

## تحویل و تأیید
فایل و توضیح نتیجه را بررسی کنید. اگر پاسخ با درخواست شما هماهنگ است، تحویل را تأیید کنید. اگر پرسشی باقی مانده، قبل از تأیید در همان سفارش بپرسید.""",
    ),
    (
        "برای ثبت درخواست اداری چه توضیحی بنویسیم؟",
        "writing-an-admin-request",
        "معرفی",
        "با عنوان دقیق، شرح کوتاه و نتیجهٔ مورد انتظار، کارشناس سریع‌تر می‌فهمد برای چه کاری به کمک نیاز دارید.",
        """از [فهرست خدمات](/services) شروع کنید و دسته‌ای را انتخاب کنید که به موضوع کارتان نزدیک است. بعد از شروع گفتگو، شرح درخواست را در چند جمله بنویسید.

## سه نکته برای شرح درخواست
- بگویید چه کاری باید انجام شود و چه نتیجه‌ای انتظار دارید.
- اگر قبلاً اقدامی کرده‌اید، مرحلهٔ فعلی و هر کد پیگیری مرتبط را توضیح دهید.
- اگر زمان مشخصی دارید، تاریخ را بنویسید و دربارهٔ امکان انجام تا آن زمان از کارشناس بپرسید.

## نمونه برای استعلام مالیاتی
«می‌خواهم وضعیت پرونده را بررسی کنم. قبلاً درخواست ثبت شده و کد پیگیری دارم. لطفاً بگویید چه مدارکی برای بررسی لازم است.» این شرح، موضوع کار را روشن می‌کند و فرستادن مدارک به درخواست کارشناس موکول می‌شود.""",
    ),
    (
        "از کجا رسید و گردش کیف پول را بررسی کنیم؟",
        "wallet-and-payment-records",
        "پرداخت",
        "برای پیدا کردن سوابق شارژ، مبلغ پرداخت و فاکتور مربوط به درخواست، کیف پول و صفحهٔ سفارش را بررسی کنید.",
        """کیف پول، سوابق شارژ و پرداخت‌های حساب را نشان می‌دهد. برای دیدن شرح خدمتی که بابت آن پرداخت کرده‌اید، به صفحهٔ همان سفارش بروید.

## شارژ کیف پول و پرداخت فاکتور
شارژ کیف پول و پرداخت سفارش دو مرحلهٔ جداگانه‌اند. بعد از شارژ، فاکتور سفارش را باز کنید و مبلغ و شرح کار را بررسی کنید. وضعیت پرداخت فاکتور در همان درخواست نمایش داده می‌شود.

## اگر پرداخت را پیدا نکردید
مبلغ، زمان تراکنش و سفارش مربوط را یادداشت کنید و از پشتیبانی داخل پنل کمک بگیرید. رسید و اطلاعات لازم را در همان مسیر ارسال کنید تا پشتیبانی بتواند مورد درست را بررسی کند.""",
    ),
    (
        "برای پیگیری سفارش از گفتگو استفاده کنیم یا پشتیبانی؟",
        "order-chat-or-support",
        "پشتیبانی",
        "پرسش دربارهٔ مدارک و روند کار را در گفتگوی سفارش مطرح کنید. برای مشکل حساب یا رسیدگی به اختلاف از پشتیبانی کمک بگیرید.",
        """گفتگوی سفارش برای هماهنگی همان کار است. اگر دربارهٔ مدارک لازم، معنی بخشی از فاکتور یا توضیح نتیجه پرسشی دارید، آن را همان‌جا برای کارشناس بنویسید.

## درخواست پشتیبانی چه زمانی مناسب است؟
اگر برای ورود به حساب، دیدن تراکنش‌ها یا کار با بخشی از پنل مشکل دارید، از پشتیبانی پیام بفرستید. در توضیحات شماره سفارش مرتبط، مرحله‌ای که در آن گیر کرده‌اید و متن خطا را بنویسید.

## اگر مسئله به نتیجهٔ سفارش مربوط است
ابتدا در گفتگوی سفارش موضوع را مشخص کنید. اگر مسئله حل نشد و به بررسی رسمی نیاز داشتید، از گزینهٔ شکایت همان سفارش استفاده کنید تا جزئیات برای پشتیبانی قابل پیگیری باشد.""",
    ),
]


async def seed_public_updates(db: AsyncSession) -> None:
    marker = "public_guides_and_notices_initialized"
    if await db.get(SystemSetting, marker) is not None:
        return

    now = datetime.now(timezone.utc)
    slugs = [guide[1] for guide in PUBLIC_GUIDES]
    existing = set(await db.scalars(select(BlogPost.slug).where(BlogPost.slug.in_(slugs))))
    for index, (title, slug, category, excerpt, body) in enumerate(PUBLIC_GUIDES):
        if slug not in existing:
            db.add(BlogPost(
                title=title, slug=slug, category=category, excerpt=excerpt, body=body,
                seo_title=title, seo_description=excerpt, author_name="تیم آفاق‌اپ",
                is_published=True, published_at=now - timedelta(seconds=index),
            ))

    db.add(SystemSetting(key=marker, value="true", is_public=False))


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
            # Older installations without a setup marker may already have an
            # owner. Do not reopen first-run setup during an upgrade.
            if key == "first_run_setup_complete":
                admin = await db.scalar(select(User.id).where(User.role == UserRole.ADMIN).limit(1))
                if admin is not None:
                    value = "true"
            db.add(SystemSetting(key=key, value=value, label=label, is_public=is_public))
        elif key == "support_phone" and existing.value == "021-0000000":
            existing.value = SUPPORT_PHONE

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

    await seed_landing_catalog(db)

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

    # Keep the onboarding guides as drafts on both fresh and existing installations.
    # Record the change once so future edits to their publication state are preserved.
    retirement_key = "recruitment_guides_unpublished"
    if await db.get(SystemSetting, retirement_key) is None:
        await db.execute(
            update(BlogPost)
            .where(BlogPost.slug.in_(("operator-vs-institute", "how-to-found-an-institute")))
            .values(is_published=False)
        )
        db.add(SystemSetting(key=retirement_key, value="true", is_public=False))

    await seed_public_updates(db)
    await seed_public_notices(db)

    # برای دستهٔ مقاله‌های قبلی و راهنماهای جدید فهرست دسته‌بندی را تکمیل کن.
    known = set(await db.scalars(select(BlogCategory.name)))
    used = await db.scalars(select(BlogPost.category).distinct())
    for name in used:
        if name and name not in known:
            db.add(BlogCategory(name=name, slug=category_slug(name), sort_order=len(known), is_active=True))
            known.add(name)

    # Encrypt credentials created by older versions without logging their values.
    from app.core.setting_secrets import SECRET_SETTING_KEYS, encrypt_setting
    for key in SECRET_SETTING_KEYS:
        row = await db.get(SystemSetting, key)
        if row is not None and row.value and not row.value.startswith("enc:v1:"):
            row.value = encrypt_setting(key, row.value)
            logger.info("Protected stored SMS credential: %s", key)

    await db.commit()
    logger.info("✅ Seed انجام شد")
