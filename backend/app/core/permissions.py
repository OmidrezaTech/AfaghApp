"""کاتالوگ دسترسی کارمندان.

هر بخش سایت دقیقاً یک کلید دسترسی دارد و کلیدها در شش گروه منطقی دسته‌بندی
شده‌اند تا در پنل «کارمندان» خوانا و قابل انتخاب باشند.

این ماژول تنها منبع حقیقت است: بک‌اند (`require_permission`) و فرانت‌اند
(جدول انتخاب دسترسی) هر دو از همین لیست می‌خوانند، بنابراین افزودن یک بخش
جدید فقط همین‌جا لازم است.
"""

from __future__ import annotations

# هر گروه: کلید، عنوان و دسترسی‌های داخل آن
PERMISSION_GROUPS: list[dict] = [
    {
        "key": "overview",
        "label": "نمای کلی و عملیات",
        "hint": "دیدن وضعیت روزانه و رسیدگی به سفارش‌های در جریان",
        "items": [
            {
                "key": "dashboard",
                "label": "داشبورد مدیریت",
                "desc": "آمار کلی کاربران، سفارش‌ها، درآمد و عملکرد اپراتورها",
            },
            {
                "key": "orders",
                "label": "سفارش‌ها",
                "desc": "مشاهده همه سفارش‌ها، نرخ لحظه‌ای، فاکتور و تسویه هر سفارش",
            },
            {
                "key": "chats",
                "label": "گفتگو با کاربران",
                "desc": "پاسخ به مشتریان و اپراتورها در چت پشتیبانی",
            },
        ],
    },
    {
        "key": "people",
        "label": "کاربران و همکاران",
        "hint": "مدیریت حساب‌ها، کارمندان و مؤسسات",
        "items": [
            {
                "key": "users",
                "label": "کاربران",
                "desc": "مشاهده، ویرایش، تغییر وضعیت و حذف کاربران و اپراتورها",
            },
            {
                "key": "staff",
                "label": "کارمندان و دسترسی‌ها",
                "desc": "ساخت، ویرایش و حذف حساب کارمند و تعیین دسترسی‌های او",
            },
            {
                "key": "institutes",
                "label": "مؤسسات",
                "desc": "تأیید، رد و ویرایش مؤسسات و اعضای آن‌ها",
            },
        ],
    },
    {
        "key": "money",
        "label": "مالی و تسویه",
        "hint": "پول در یک دست؛ با همین بخش مراقب باشید",
        "items": [
            {
                "key": "finance",
                "label": "مالی و تسویه",
                "desc": "رسیدها، شارژ کیف پول، درخواست‌های برداشت و تسویه اپراتورها",
            },
            {
                "key": "deposit_cards",
                "label": "کارت‌های واریز",
                "desc": "ثبت و مدیریت شماره‌کارت‌هایی که مشتری برای واریز می‌بیند",
            },
        ],
    },
    {
        "key": "catalog",
        "label": "خدمات و نرخنامه",
        "hint": "تعریف اینکه چه خدمتی با چه نرخی ارائه می‌شود",
        "items": [
            {
                "key": "services",
                "label": "نرخنامه خدمات",
                "desc": "افزودن و ویرایش انواع خدمات، آیتم‌ها و نرخ‌ها",
            },
        ],
    },
    {
        "key": "dispute",
        "label": "رسیدگی به مشکلات",
        "hint": "شکایات و داوری بین مشتری و اپراتور",
        "items": [
            {
                "key": "complaints",
                "label": "شکایات",
                "desc": "مشاهده شکایات ثبت‌شده و پیگیری دفاع طرفین",
            },
            {
                "key": "arbitration",
                "label": "بازرسی و داوری",
                "desc": "صدور رأی نهایی، تعیین سهم هر طرف از مبلغ و بستن پرونده",
            },
        ],
    },
    {
        "key": "system",
        "label": "محتوا و تنظیمات سیستم",
        "hint": "بخش‌هایی که روی کل سایت اثر می‌گذارند",
        "items": [
            {
                "key": "content",
                "label": "محتوا و اطلاعیه‌ها",
                "desc": "مطالب وبلاگ، دسته‌بندی‌ها و اطلاعیه‌های سایت",
            },
            {
                "key": "settings",
                "label": "تنظیمات سیستم",
                "desc": "تنظیمات کلی، سرویس پیامک، کیف پول و هر آنچه روی کل سایت اثر دارد",
            },
        ],
    },
]

# همه کلیدها، به ترتیب ظاهرشدن در گروه‌ها
ALL_PERMISSION_KEYS: list[str] = [
    item["key"] for group in PERMISSION_GROUPS for item in group["items"]
]

_PERMISSION_SET = set(ALL_PERMISSION_KEYS)

# کلیدهای قدیمی → کلید جدید. دسترسی‌های ذخیره‌شدهٔ قبلی نباید بی‌صدا از بین بروند.
LEGACY_ALIASES: dict[str, str] = {
    # «support» و «tickets» هر دو به چت پشتیبانی اشاره داشتند؛ در ساختار
    # جدید هر دو زیرمجموعهٔ «گفتگو با کاربران» هستند.
    "support": "chats",
    "tickets": "chats",
}

ROLE_LABELS: dict[str, str] = {
    "admin": "مالک (مدیر کل)",
    "support": "کارمند",
    "institute_manager": "مدیر مؤسسه",
    "operator": "اپراتور",
    "customer": "مشتری",
}


def normalize_permissions(perms: dict | None) -> dict:
    """پاک‌سازی دسترسی‌ها: فقط کلیدهای مجاز، با مهاجرت کلیدهای قدیمی."""
    if not isinstance(perms, dict):
        return {}
    clean: dict[str, bool] = {}
    for key, value in perms.items():
        target = LEGACY_ALIASES.get(key, key)
        if target in _PERMISSION_SET:
            clean[target] = clean.get(target, False) or bool(value)
    return clean


def migrate_permissions(perms: dict | None) -> dict:
    """همان `normalize_permissions` — نام روشن‌تر برای مهاجرت دادهٔ قدیمی."""
    return normalize_permissions(perms)


def permission_catalog() -> dict:
    """ساختار قابل ارسال به فرانت‌اند."""
    return {
        "groups": [
            {
                "key": g["key"],
                "label": g["label"],
                "hint": g["hint"],
                "items": g["items"],
            }
            for g in PERMISSION_GROUPS
        ],
        "allKeys": ALL_PERMISSION_KEYS,
    }