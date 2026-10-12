"""ارسال پیامک (OTP) — mock / کاوه‌نگار / ملی پیامک.

سه ارائه‌دهنده پشتیبانی می‌شود و انتخاب از پنل مدیریت (تنظیمات) انجام می‌شود:

  1) mock        — پیش‌فرض؛ فقط لاگ سرور (بدون ارسال واقعی)
  2) kavenegar   — سرویس قدیمی، تنظیم با env
  3) melipayamak — وب‌سرویس «ملی پیامک» روی rest.payamak-panel.com

ملی پیامک **به‌صورت پیش‌فرض غیرفعال** است. مقادیر ذخیره‌شده در دیتابیس
(پنل مدیریت) بر مقادیر env اولویت دارند تا بدون ری‌استارت هم قابل تغییر باشد.
"""
from __future__ import annotations

import logging
import random
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings

logger = logging.getLogger("afagh.sms")

# وب‌سرویس ملی پیامک (REST)
MELIPAYAMAK_BASE = "https://rest.payamak-panel.com/api/SendSMS"
MELIPAYAMAK_SEND = f"{MELIPAYAMAK_BASE}/SendSMS"
MELIPAYAMAK_CREDIT = f"{MELIPAYAMAK_BASE}/GetCredit"
MELIPAYAMAK_NUMBERS = f"{MELIPAYAMAK_BASE}/GetUserNumbers"

# ملی پیامک وضعیت را در قالب زیر برمی‌گرداند (واقعی، مشاهده‌شده از سرویس):
#   {"Value": "-108", "RetStatus": 35, "StrRetStatus": "InvalidData"}
#   {"Value": "0",    "RetStatus": 0,  "StrRetStatus": "UserNameAndPasswordFailed"}
# موفقیت یعنی StrRetStatus خالی یا "Success" است؛ عدد RetStatus به‌تنهایی
# نشانه‌ی موفقیت نیست (بعضی خطاها مثل 35 عدد مثبت دارند).
MELI_SUCCESS_STATUS = {"", "success", "ok", "true", "done"}

MELIPAYAMAK_ERRORS: dict[str, str] = {
    "usernameandpasswordfailed": "نام کاربری یا رمز ملی پیامک اشتباه است",
    "invaliddata": "اطلاعات ارسالی نامعتبر است (شماره فرستنده یا متن را بررسی کنید)",
    "invaliddataformat": "قالب اطلاعات ارسالی نامعتبر است",
    "invalidsender": "شماره فرستنده نامعتبر یا متعلق به این حساب نیست",
    "sendernotallowed": "شماره فرستنده اجازه ارسال ندارد",
    "invalidnumber": "شماره گیرنده نامعتبر است",
    "receiverinvalidnumber": "شماره گیرنده نامعتبر است",
    "invalidexceptionnumber": "شماره گیرنده نامعتبر است",
    "invalidtext": "متن پیامک نامعتبر است",
    "longtext": "متن پیامک طولانی‌تر از حد مجاز است",
    "textnotvalid": "متن پیامک شامل کلمات ممنوعه است",
    "notenoughcredit": "موجودی حساب ملی پیامک کافی نیست",
    "insufficientcredit": "موجودی حساب ملی پیامک کافی نیست",
    "accountnotactive": "حساب کاربری شما فعال نیست",
    "accountdisabled": "حساب کاربری شما مسدود شده است",
    "blocknumber": "شماره گیرنده مسدود است",
    "blacklist": "شماره گیرنده در لیست سیاه قرار دارد",
    "notavailable": "سرویس پیامک در دسترس نیست",
    "systemerr": "خطای سیستمی سرویس ملی پیامک",
    "systemerror": "خطای سیستمی سرویس ملی پیامک",
    "ratelimit": "تعداد درخواست بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید",
    "toomanyrequests": "تعداد درخواست بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید",
    "notdefinedform": "سرویس درخواستی تعریف نشده است",
    "serviceisnotavailable": "سرویس درخواستی در دسترس نیست",
}


def _generate_otp() -> str:
    return f"{random.randint(10000, 99999)}"


# ---------------------------------------------------------------- تنظیمات

def _on_off(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on", "فعال"}


def _is_number(value: Any) -> bool:
    """آیا مقدار قابل تبدیل به عدد است؟"""
    try:
        float(str(value).strip())
    except (TypeError, ValueError):
        return False
    return True


async def _get_setting(db: AsyncSession | None, key: str) -> str | None:
    """مقدار تنظیم از دیتابیس (پنل مدیریت) — اولویت با env."""
    if db is None:
        return None
    from app.models.settings import SystemSetting

    try:
        value = await db.scalar(select(SystemSetting.value).where(SystemSetting.key == key))
    except Exception:  # noqa: BLE001 — دیتابیس در دسترس نبود
        logger.exception("خواندن تنظیم %s ناموفق بود", key)
        return None
    if value is None or value == "":
        return None
    return value


async def _melipayamak_config(db: AsyncSession | None) -> dict[str, str]:
    """تنظیمات ملی پیامک: دیتابیس اولویت دارد، سپس env."""
    return {
        "user": (await _get_setting(db, "melipayamak_user")) or settings.MELIPAYAMAK_USER,
        "password": (await _get_setting(db, "melipayamak_password"))
        or settings.MELIPAYAMAK_PASSWORD,
        "sender": (await _get_setting(db, "melipayamak_sender"))
        or settings.MELIPAYAMAK_SENDER,
    }


async def is_melipayamak_active(db: AsyncSession | None) -> bool:
    enabled = _on_off(await _get_setting(db, "melipayamak_enabled"))
    return enabled or bool(settings.MELIPAYAMAK_ENABLED)


# ---------------------------------------------------------------- ارسال

async def _post_melipayamak(url: str, payload: dict) -> tuple[bool, dict[str, Any], str]:
    """ارسال درخواست به وب‌سرویس ملی پیامک.

    خروجی: (موفق؟, پاسخ تجزیه‌شده، پیام خطا)
    """
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(url, data=payload)
        resp.raise_for_status()
        data = resp.json()
    except httpx.HTTPStatusError as exc:
        detail = ""
        try:
            detail = exc.response.text[:200]
        except Exception:  # noqa: BLE001
            pass
        logger.error("ملی پیامک پاسخ HTTP %s داد: %s", exc.response.status_code, detail)
        return False, {}, f"خطای HTTP {exc.response.status_code} از سرویس"
    except ValueError:
        logger.error("ملی پیامک پاسخ JSON معتبر نداد")
        return False, {}, "پاسخ سرویس ملی پیامک قابل خواندن نبود"
    except Exception as exc:  # noqa: BLE001
        logger.exception("اتصال به ملی پیامک ناموفق بود: %s", exc)
        return False, {}, "اتصال به سرویس ملی پیامک برقرار نشد"

    if not isinstance(data, dict):
        return False, {}, "پاسخ سرویس ملی پیامک نامعتبر بود"

    # بعضی endpointها وضعیت را داخل «MyBase» می‌گذارند: {"MyBase": {...}, "Data": [...]}
    nested = data.get("MyBase")
    if isinstance(nested, dict):
        data = {**nested, **{k: v for k, v in data.items() if k != "MyBase"}}

    # موفقیت ⟺ StrRetStatus خالی یا "Success" (عدد RetStatus نشانه‌ی موفقیت نیست)
    raw_status = str(data.get("StrRetStatus") or "").strip().lower().replace(" ", "")
    if raw_status in MELI_SUCCESS_STATUS:
        return True, data, "ارسال شد"

    message = MELIPAYAMAK_ERRORS.get(raw_status) or (
        f"خطای سرویس ملی پیامک ({data.get('StrRetStatus')})"
        if data.get("StrRetStatus")
        else "ارسال ناموفق بود"
    )
    logger.warning(
        "ملی پیامک خطا داد: StrRetStatus=%s RetStatus=%s Value=%s",
        data.get("StrRetStatus"),
        data.get("RetStatus"),
        data.get("Value"),
    )
    return False, data, message


async def send_melipayamak(
    db: AsyncSession | None, phone: str, text: str
) -> tuple[bool, str]:
    """ارسال با ملی پیامک — خروجی (موفق؟، پیام خطا)."""
    cfg = await _melipayamak_config(db)
    if not (cfg["user"] and cfg["password"] and cfg["sender"]):
        return (
            False,
            "تنظیمات ملی پیامک کامل نیست (نام کاربری، رمز یا شماره فرستنده)",
        )

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_SEND,
        {
            "username": cfg["user"],
            "password": cfg["password"],
            "to": phone,
            "from": cfg["sender"],
            "text": text,
            "isFlash": False,
        },
    )
    if ok:
        logger.info("📱 ملی پیامک ارسال شد → %s (ref=%s)", phone, data.get("Value"))
    else:
        logger.warning("📱 ملی پیامک ارسال نشد → %s : %s", phone, msg)
    return ok, msg


async def _send_kavenegar(phone: str, text: str) -> tuple[bool, str]:
    try:
        url = (
            f"https://api.kavenegar.com/v1/{settings.SMS_API_KEY}"
            f"/sms/send.json?receptor={phone}&sender={settings.SMS_SENDER}&message={text}"
        )
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
        if resp.status_code == 200:
            return True, "ارسال شد"
        return False, f"خطای HTTP {resp.status_code}"
    except Exception as exc:  # noqa: BLE001
        logger.exception("ارسال پیامک کاوه‌نگار ناموفق بود")
        return False, str(exc)


async def send_sms(db: AsyncSession | None, phone: str, text: str) -> tuple[bool, str]:
    """ارسال پیامک با ارائه‌دهنده‌ی فعال.

    اولویت: ملی پیامک (اگر فعال) → کاوه‌نگار (اگر تنظیم شده) → mock.
    خروجی: (موفق؟، پیام — کد در صورت موفقیت، دلیل خطا در صورت شکست)
    """
    if await is_melipayamak_active(db):
        return await send_melipayamak(db, phone, text)

    if settings.SMS_PROVIDER == "kavenegar" and settings.SMS_API_KEY:
        return await _send_kavenegar(phone, text)

    logger.info("📱 [MOCK SMS] to=%s text=%s", phone, text)
    return True, "ارسال شد (حالت آزمایشی)"


# ---------------------------------------------------------------- بررسی/ابزار


async def check_connection(db: AsyncSession | None) -> dict[str, Any]:
    """بررسی اتصال و تنظیمات ملی پیامک — برای نمایش در پنل مدیریت."""
    cfg = await _melipayamak_config(db)
    missing = [k for k in ("user", "password", "sender") if not cfg[k]]
    if missing:
        labels = {"user": "نام کاربری", "password": "رمز", "sender": "شماره فرستنده"}
        return {
            "ok": False,
            "configured": False,
            "error": "فیلدهای لازم تکمیل نشده: " + "، ".join(labels[m] for m in missing),
        }

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_CREDIT,
        {"username": cfg["user"], "password": cfg["password"]},
    )
    if not ok:
        return {"ok": False, "configured": True, "error": msg}

    # موجودی: کلید Credit و در برخی پاسخ‌ها خودِ Value
    credit = data.get("Credit")
    if credit is None or str(credit).strip() == "":
        raw = data.get("Value")
        credit = raw if _is_number(raw) else None
    return {
        "ok": True,
        "configured": True,
        "credit": int(float(credit)) if _is_number(credit) else None,
        "message": "اتصال برقرار است",
    }


async def list_sender_numbers(db: AsyncSession | None) -> dict[str, Any]:
    """شماره‌های مجاز کاربر — کمک می‌کند شماره فرستنده درست انتخاب شود."""
    cfg = await _melipayamak_config(db)
    if not (cfg["user"] and cfg["password"]):
        return {"ok": False, "error": "نام کاربری و رمز ثبت نشده است"}

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_NUMBERS,
        {"username": cfg["user"], "password": cfg["password"]},
    )
    if not ok:
        return {"ok": False, "error": msg}

    raw = data.get("Data") or data.get("UserNumbers")
    numbers: list[dict[str, str]] = []
    if isinstance(raw, str):
        # قالب متنی: "10004346:5000678,..." — شماره:پیش‌شماره
        for chunk in raw.split(","):
            if ":" in chunk:
                num, sender = chunk.split(":", 1)
                numbers.append({"number": num.strip(), "sender": sender.strip()})
    elif isinstance(raw, list):
        for item in raw:
            if not isinstance(item, dict):
                continue
            sender = item.get("Sender") or item.get("sender") or item.get("Number") or item.get("number")
            number = item.get("Number") or item.get("number") or item.get("Sender")
            if sender:
                numbers.append({"number": str(number or "").strip(), "sender": str(sender).strip()})
    return {"ok": True, "numbers": numbers}


async def send_otp_sms(db: AsyncSession, phone: str) -> tuple[bool, str]:
    """تولید و ارسال کد تایید.

    در حالت DEBUG کد ثابت (DEBUG_FIXED_OTP - پیش‌فرض 12345) بدون ارسال پیامک
    پذیرفته می‌شود تا ورود آزمایشی همیشه کار کند.
    """
    from app.services.cache import cache

    if settings.DEBUG:
        code = settings.DEBUG_FIXED_OTP
        await cache.set(f"otp:{phone}", code, ttl=settings.OTP_EXPIRE_SECONDS)
        logger.warning(
            "🐞 DEBUG MODE — OTP ثابت فعال است. ورود با هر شماره و کد %s امکان‌پذیر است", code
        )
        return True, code

    code = _generate_otp()
    await cache.set(f"otp:{phone}", code, ttl=settings.OTP_EXPIRE_SECONDS)
    ok, msg = await send_sms(db, phone, f"کد ورود آفاق‌اپ: {code}")
    if not ok:
        # کد ساخته شده ولی به کاربر نرسیده؛ آن را باطل می‌کنیم
        await cache.delete(f"otp:{phone}")
        logger.warning("OTP phone=%s ارسال نشد: %s", phone, msg)
        return False, msg
    logger.info("OTP generated phone=%s sent via provider", phone)
    return True, code


# ---------------------------------------------------------------- اعلان سفارش

# متن اعلان هر وضعیت — قالب {code} شماره سفارش را می‌گیرد
ORDER_STATUS_SMS: dict[str, str] = {
    "accepted": "آفاق‌اپ: سفارش #{code} توسط اپراتور پذیرفته شد.",
    "invoiced": "آفاق‌اپ: برای سفارش #{code} فاکتور صادر شد. مبلغ را از کیف پول پرداخت کنید.",
    "paid": "آفاق‌اپ: پرداخت سفارش #{code} تایید شد.",
    "delivered": "آفاق‌اپ: کار سفارش #{code} تحویل داده شد. لطفاً بررسی و تایید کنید.",
    "completed": "آفاق‌اپ: سفارش #{code} تایید نهایی شد.",
    "cancelled": "آفاق‌اپ: سفارش #{code} لغو شد.",
    "disputed": "آفاق‌اپ: برای سفارش #{code} شکایت ثبت شد و در حال بررسی است.",
}


async def notify_order_status(
    db: AsyncSession | None,
    *,
    status: str,
    order_id: int,
    phones: list[str],
) -> None:
    """اعلام وضعیت سفارش با پیامک به طرفین (در صورت فعال بودن سرویس).

    خطا هرگز نباید جریان اصلی سفارش را متوقف کند، پس همه‌چیز اینجا
    در try/except مهار می‌شود و فقط لاگ می‌شود.
    """
    if not phones or not await is_melipayamak_active(db):
        return
    if not _on_off(await _get_setting(db, "sms_order_notifications")):
        return
    template = ORDER_STATUS_SMS.get(status)
    if not template:
        return
    text = template.format(code=order_id)
    for phone in dict.fromkeys(p for p in phones if p):
        try:
            ok, msg = await send_sms(db, phone, text)
            if not ok:
                logger.warning(
                    "📱 اعلام وضعیت سفارش %s به %s ارسال نشد: %s", order_id, phone, msg
                )
        except Exception:  # noqa: BLE001 — اعلان نباید سفارش را خراب کند
            logger.exception("خطا در ارسال اعلام وضعیت سفارش %s به %s", order_id, phone)