"""ارسال پیامک (OTP و اعلان) — mock / کاوه‌نگار / ملی پیامک.

سه ارائه‌دهنده پشتیبانی می‌شود و انتخاب از پنل مدیریت (تنظیمات) انجام می‌شود:

  1) mock        — پیش‌فرض؛ فقط لاگ سرور (بدون ارسال واقعی)
  2) kavenegar   — سرویس قدیمی، تنظیم با env
  3) melipayamak — وب‌سرویس «ملی پیامک» روی rest.payamak-panel.com

نکات ملی پیامک که از مستندات رسمی (مستندات وب‌سرویس) استخراج شده:

* احراز هویت با ``username`` و ``password`` است؛ اگر API Key استفاده شود،
  کلید در فیلد ``password`` قرار می‌گیرد.
* OTP و اعلان کار جدید با متد REST الگوی خدماتی ``BaseServiceNumber`` و
  شناسه‌های bodyId مستقل ارسال می‌شوند.
"""
from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.settings import SystemSetting

from app.config import settings
from app.sms_protocol import valid_console_key as _console_key_valid, valid_body_id, parse_console_response

logger = logging.getLogger("afagh.sms")

# وب‌سرویس ملی پیامک (REST)
MELIPAYAMAK_BASE = "https://rest.payamak-panel.com/api/SendSMS"
MELIPAYAMAK_SEND = f"{MELIPAYAMAK_BASE}/SendSMS"
# وب‌سرویس خدماتی (الگو) — ارسال با متن پیش‌فرض تأییدشده توسط ملی پیامک.
# الگو در پنل (توسعه‌دهندگان ← وبسرویس خدماتی/الگو) ثبت و تأیید می‌شود و
# کد آن به‌عنوان bodyId فرستاده می‌شود؛ متغیرهای الگو با «;» جدا می‌شوند.
MELIPAYAMAK_PATTERN = f"{MELIPAYAMAK_BASE}/BaseServiceNumber"
MELIPAYAMAK_CREDIT = f"{MELIPAYAMAK_BASE}/GetCredit"
MELIPAYAMAK_NUMBERS = f"{MELIPAYAMAK_BASE}/GetUserNumbers"
MELIPAYAMAK_CONSOLE = "https://console.melipayamak.com/api"

# کد الگوی پیش‌فرض (رمز یکبار مصرف آفاق‌اپ)
DEFAULT_PATTERN_BODY_ID = "378438"

# کدهای خطای REST الگوی خدماتی مطابق رفتار WP-SMS
PATTERN_ERRORS: dict[int, str] = {
    0: "نام کاربری یا API Key اشتباه است",
    2: "اعتبار حساب کافی نیست",
    3: "محدودیت ارسال روزانه حساب به پایان رسیده است",
    4: "حجم ارسال از حد مجاز بیشتر است",
    5: "شماره فرستنده معتبر نیست",
    6: "سامانه ملی پیامک در حال به‌روزرسانی است",
    7: "متن شامل کلمه فیلترشده است",
    9: "ارسال با این خط عمومی از وب‌سرویس مجاز نیست",
    10: "حساب کاربری فعال نیست",
    11: "پیامک ارسال نشد",
    12: "مدارک حساب کاربری کامل نیست",
    14: "ارسال لینک در متغیرهای الگو مجاز نیست",
    15: "ارسال به چند شماره بدون لغو ۱۱ مجاز نیست",
    16: "شماره گیرنده پیدا نشد",
    17: "متن پیامک خالی است",
    18: "شماره موبایل نامعتبر است",
    35: "شماره گیرنده در لیست سیاه مخابرات است",
    -1: "دسترسی به وب‌سرویس الگو در پنل فعال نیست",
    -2: "در هر درخواست فقط یک شماره موبایل مجاز است",
    -3: "خط خدماتی در سامانه تعریف نشده است",
    -4: "کد الگو معتبر نیست یا هنوز تأیید نشده است",
    -5: "مقادیر متغیر با الگوی ثبت‌شده همخوانی ندارند",
    -6: "خطای داخلی ملی‌پیامک",
    -7: "خطای خط فرستنده؛ با پشتیبانی ملی‌پیامک تماس بگیرید",
    -10: "لینک در متغیرهای الگو مجاز نیست",
    108: "آی‌پی شما به‌دلیل استفاده نادرست مسدود شده است",
    -108: "IP سرور به‌دلیل درخواست‌های ناموفق مسدود شده است",
    -109: "IP سرور را در پنل ملی‌پیامک مجاز کنید",
    -110: "این پنل به API Key نیاز دارد؛ کلید را در تنظیمات ملی‌پیامک وارد کنید",
}

# ملی پیامک وضعیت را در قالب زیر برمی‌گرداند (واقعی، مشاهده‌شده از سرویس):
#   {"Value": "-108", "RetStatus": 35, "StrRetStatus": "InvalidData"}
#   {"Value": "0",    "RetStatus": 0,  "StrRetStatus": "UserNameAndPasswordFailed"}
# موفقیت یعنی StrRetStatus خالی یا "Success" است؛ عدد RetStatus به‌تنهایی
# نشانه‌ی موفقیت نیست (بعضی خطاها مثل 35 عدد مثبت دارند).
MELI_SUCCESS_STATUS = {"", "success", "ok", "true", "done"}

MELIPAYAMAK_ERRORS: dict[str, str] = {
    "usernameandpasswordfailed": "نام کاربری یا API Key ملی‌پیامک را بررسی کنید",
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
    return f"{secrets.randbelow(90000) + 10000}"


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


def _as_int(value: Any) -> int | None:
    """مقدار عددی صحیح، یا None اگر عدد نباشد."""
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return None


async def _get_setting(db: AsyncSession | None, key: str) -> str | None:
    """مقدار تنظیم از دیتابیس (پنل مدیریت) — اولویت با env."""
    if db is None:
        return None
    from app.models.settings import SystemSetting

    try:
        value = await db.scalar(select(SystemSetting.value).where(SystemSetting.key == key))
        if key.lower() == "melipayamak_api_key":
            from app.core.setting_secrets import decrypt_setting
            value = decrypt_setting(key, value)
    except Exception:  # noqa: BLE001 — دیتابیس در دسترس نبود
        logger.exception("خواندن تنظیم %s ناموفق بود", key)
        return None
    if value is None or value == "":
        return None
    return value


async def _melipayamak_config(db: AsyncSession | None) -> dict[str, str]:
    """Keep the legacy transport for existing installations; select console explicitly."""
    return {
        "mode": (await _get_setting(db, "melipayamak_api_mode")) or "legacy",
        "user": (await _get_setting(db, "melipayamak_user")) or settings.MELIPAYAMAK_USER,
        # The provider REST protocol names this request field `password`; its value is the API Key.
        "api_key": (await _get_setting(db, "melipayamak_api_key")) or settings.MELIPAYAMAK_API_KEY,
        "sender": (await _get_setting(db, "melipayamak_sender"))
        or settings.MELIPAYAMAK_SENDER,
    }


def _auth_fields(cfg: dict[str, str]) -> dict[str, str]:
    """Return provider REST auth fields, using the API Key as its credential value."""
    return {"username": cfg["user"], "password": cfg["api_key"]}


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
        logger.warning("Legacy SMS HTTP status=%s", exc.response.status_code)
        return False, {}, f"خطای HTTP {exc.response.status_code} از سرویس"
    except ValueError:
        logger.error("ملی پیامک پاسخ JSON معتبر نداد")
        return False, {}, "پاسخ سرویس ملی پیامک قابل خواندن نبود"
    except Exception as exc:  # noqa: BLE001
        logger.warning("Legacy SMS connection failed (%s)", type(exc).__name__)
        return False, {}, "اتصال به سرویس ملی پیامک برقرار نشد"

    if not isinstance(data, dict):
        return False, {}, "پاسخ سرویس ملی پیامک نامعتبر بود"

    # بعضی endpointها وضعیت را داخل «MyBase» می‌گذارند: {"MyBase": {...}, "Data": [...]}
    nested = data.get("MyBase")
    if isinstance(nested, dict):
        data = {**nested, **{k: v for k, v in data.items() if k != "MyBase"}}

    # WP-SMS-compatible parsing: for BaseServiceNumber, Value itself is the
    # send result. Known provider error codes fail; any other nonempty Value is
    # the returned message/receipt id.
    raw_status = str(data.get("StrRetStatus") or "").strip().lower().replace(" ", "")
    value_int = _as_int(data.get("Value"))
    if url.rstrip("/").endswith("/BaseServiceNumber"):
        if value_int in PATTERN_ERRORS:
            msg = PATTERN_ERRORS[value_int]
            return False, data, msg
        if value_int is not None and value_int > 0 and raw_status in MELI_SUCCESS_STATUS:
            return True, data, "ارسال شد"
        # Never let an explicit pattern rejection fall through to generic success.
        return False, data, MELIPAYAMAK_ERRORS.get(raw_status, "ارسال الگوی ملی‌پیامک ناموفق بود")
    if raw_status in MELI_SUCCESS_STATUS - {""}:
        return True, data, "ارسال شد"
    if _as_int(data.get("RetStatus")) == 1:
        return True, data, "ارسال شد"
    if value_int is not None and value_int > 0 and len(str(data.get("Value", ""))) > 15:
        return True, data, "ارسال شد"

    # وب‌سرویس خدماتی (الگو) کد خطای عددی را در «Value» برمی‌گرداند و
    # پیام فارسیِ دقیق‌تری نسبت به StrRetStatus دارد.
    message = None
    if value_int:
        message = PATTERN_ERRORS.get(value_int)
    if not message:
        message = MELIPAYAMAK_ERRORS.get(raw_status) or (
            "خطای سرویس ملی پیامک"
            if data.get("StrRetStatus")
            else "ارسال ناموفق بود"
        )
    logger.warning("Legacy SMS rejected (status=%s)", _as_int(data.get("RetStatus")))
    return False, data, message


async def _call_meli_console(
    operation: str, api_key: str, payload: dict | None = None,
) -> tuple[bool, dict[str, Any], str]:
    """Console transport. Never log the URL, response body or exception text."""
    if not _console_key_valid(api_key):
        return False, {}, "کلید کنسول نامعتبر است؛ فقط خود API Key را وارد کنید، نه URL"
    url = f"{MELIPAYAMAK_CONSOLE}/{operation}/{api_key}"
    try:
        async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
            if operation.startswith("send/"):
                response = await client.post(url, json=payload or {})
            else:
                response = await client.get(url)
        data = response.json()
    except httpx.RequestError as exc:
        logger.warning("Console SMS network failure (%s)", type(exc).__name__)
        return False, {}, "اتصال به کنسول ملی‌پیامک برقرار نشد؛ شبکه و IP سرور را بررسی کنید"
    except ValueError:
        return False, {}, "پاسخ کنسول ملی‌پیامک قابل خواندن نبود"
    return parse_console_response(operation, response.status_code, data, api_key)


def _meli_config_error(cfg: dict[str, str], *, need_sender: bool = True) -> str | None:
    """پیام خطای ناقص بودن تنظیمات، یا None اگر کامل باشد.

    وب‌سرویس خدماتی (الگو) از خط خدماتی اشتراکی خودِ ملی پیامک استفاده می‌کند،
    پس برای آن شماره فرستنده لازم نیست.
    """
    if cfg.get("mode", "legacy") == "legacy" and not cfg["user"]:
        return "نام کاربری وب‌سرویس قدیمی ملی پیامک ثبت نشده است"
    if not cfg["api_key"]:
        return "API Key ملی پیامک ثبت نشده است"
    if cfg.get("mode") == "console" and not _console_key_valid(cfg["api_key"]):
        return "فقط API Key کنسول ملی‌پیامک را وارد کنید، نه URL"
    if need_sender and not cfg["sender"]:
        return "شماره فرستنده ملی پیامک ثبت نشده است"
    return None


async def send_melipayamak(
    db: AsyncSession | None, phone: str, text: str
) -> tuple[bool, str]:
    """ارسال متن آزاد با ملی پیامک — خروجی (موفق؟، پیام خطا)."""
    cfg = await _melipayamak_config(db)
    problem = _meli_config_error(cfg)
    if problem:
        return False, problem

    if cfg.get("mode") == "console":
        ok, _, msg = await _call_meli_console(
            "send/simple", cfg["api_key"], {"to": phone, "from": cfg["sender"], "text": text},
        )
        return ok, msg

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_SEND,
        {
            **_auth_fields(cfg),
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


async def pattern_body_id(db: AsyncSession | None) -> str:
    """کد الگوی خدماتی (bodyId) که در پنل تأیید شده است."""
    return (
        (await _get_setting(db, "melipayamak_otp_body_id"))
        or (await _get_setting(db, "melipayamak_body_id"))
        or DEFAULT_PATTERN_BODY_ID
    )


async def new_jobs_pattern_body_id(db: AsyncSession | None) -> str:
    return (await _get_setting(db, "melipayamak_job_body_id")) or ""


async def send_melipayamak_pattern(
    db: AsyncSession | None,
    phone: str,
    variables: list[str],
    *,
    body_id: str | None = None,
    config: dict[str, str] | None = None,
) -> tuple[bool, str]:
    """ارسال پیامک با وب‌سرویس خدماتی (الگو).

    متن پیامک از الگوی تأییدشده در پنل ملی پیامک می‌آید و ما فقط مقادیر
    متغیرها را می‌فرستیم؛ متغیرها طبق مستندات با «;» جدا می‌شوند.

    مزیت این روش نسبت به متن آزاد: پیامک از خط خدماتی اشتراکی ارسال می‌شود
    و برای پیامک‌های احراز هویت مسیر تحویل مناسب‌تری دارد.
    """
    cfg = config if config is not None else await _melipayamak_config(db)
    # الگو از خط خدماتی اشتراکی ملی پیامک می‌رود؛ شماره فرستنده لازم نیست
    problem = _meli_config_error(cfg, need_sender=False)
    if problem:
        return False, problem

    body_id = body_id or await pattern_body_id(db)
    if not valid_body_id(body_id):
        return False, "شناسه الگوی ملی‌پیامک باید یک عدد مثبت معتبر باشد"
    if cfg.get("mode") == "console":
        ok, _, msg = await _call_meli_console(
            "send/shared", cfg["api_key"],
            {"to": phone, "bodyId": int(body_id), "args": [str(value) for value in variables]},
        )
        return ok, msg

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_PATTERN,
        {
            **_auth_fields(cfg),
            "to": phone,
            "bodyId": int(body_id),
            "text": ";".join(str(value) for value in variables),
        },
    )
    if ok:
        logger.info(
            "📱 الگوی خدماتی ارسال شد → %s (bodyId=%s ref=%s)",
            phone, body_id, data.get("Value"),
        )
    else:
        logger.warning("📱 الگوی خدماتی ارسال نشد → %s : %s", phone, msg)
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
    problem = _meli_config_error(cfg, need_sender=False)
    if problem:
        return {"ok": False, "configured": False, "error": problem}
    if cfg.get("mode") == "console":
        ok, data, msg = await _call_meli_console("receive/credit", cfg["api_key"])
        if not ok:
            return {"ok": False, "configured": True, "error": msg}
        return {"ok": True, "configured": True, "credit": int(float(data["amount"])), "message": msg}

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_CREDIT,
        {"UserName": cfg["user"], "PassWord": cfg["api_key"]},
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
    if cfg.get("mode") == "console":
        return {"ok": False, "error": "سرشماره مجاز را از کنسول ملی‌پیامک در تنظیمات وارد کنید"}
    if not (cfg["user"] and cfg["api_key"]):
        return {"ok": False, "error": "نام کاربری یا API Key ثبت نشده است"}

    ok, data, msg = await _post_melipayamak(
        MELIPAYAMAK_NUMBERS,
        {"username": cfg["user"], "password": cfg["api_key"]},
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


async def debug_otp_mode(db: AsyncSession | None) -> bool:
    """آیا ورود با کد ثابت آزمایشی فعال است؟

    در توسعه، اگر هیچ درگاه واقعی فعالی وجود نداشته باشد، ورود با کد تست
    فعال می‌ماند تا خاموش‌کردن تصادفی درگاه، حساب مدیر را قفل نکند. وقتی
    درگاه واقعی فعال شد، فقط تنظیم صریح پنل اجازهٔ کد تست می‌دهد.

    شرط دوم باعث می‌شود با فعال‌شدن سرویس پیامک، حالت آزمایشی همان لحظه
    خاموش شود — بدون ری‌استارت کانتینر یا تغییر متغیر محیطی.
    """
    has_live_provider = await is_melipayamak_active(db) or (
        settings.SMS_PROVIDER == "kavenegar" and bool(settings.SMS_API_KEY)
    )
    # Production only permits test OTP when an administrator explicitly enabled it.
    if has_live_provider:
        return _on_off(await _get_setting(db, "sms_debug_mode"))
    if _on_off(await _get_setting(db, "sms_debug_mode")):
        return True
    if settings.DEBUG:
        return True
    return False


async def disable_debug_otp_mode(db: AsyncSession) -> bool:
    """خاموش‌کردن حالت آزمایشی. اگر از قبل خاموش بود، False برمی‌گرداند."""
    if not _on_off(await _get_setting(db, "sms_debug_mode")):
        return False
    row = await db.scalar(
        select(SystemSetting).where(SystemSetting.key == "sms_debug_mode")
    )
    if row is None:
        db.add(SystemSetting(key="sms_debug_mode", value="false"))
    else:
        row.value = "false"
    await db.commit()
    logger.warning(
        "حالت آزمایشی ورود خاموش شد — از این پس کد ورود واقعی با پیامک می‌رسد"
    )
    return True


async def enable_debug_otp_mode(db: AsyncSession) -> bool:
    """Explicitly fall back to visible test OTP when an administrator disables SMS."""
    if _on_off(await _get_setting(db, "sms_debug_mode")):
        return False
    row = await db.scalar(
        select(SystemSetting).where(SystemSetting.key == "sms_debug_mode")
    )
    if row is None:
        db.add(SystemSetting(key="sms_debug_mode", value="true"))
    else:
        row.value = "true"
    await db.commit()
    logger.warning("SMS gateway disabled; explicit test OTP fallback is active")
    return True


async def send_otp_sms(db: AsyncSession, phone: str) -> tuple[bool, str]:
    """تولید و ارسال کد تایید.

    درگاه فعال از الگوی خدماتی OTP استفاده می‌کند.

    تا وقتی حالت آزمایشی روشن است، کد ثابت (DEBUG_FIXED_OTP - پیش‌فرض
    12345) بدون ارسال پیامک پذیرفته می‌شود تا راه‌اندازی اولیهٔ سرویس پیامک
    ممکن باشد. با فعال‌شدن ملی پیامک، حالت آزمایشی خودکار خاموش می‌شود.
    """
    from app.services.cache import cache

    if await debug_otp_mode(db):
        code = settings.DEBUG_FIXED_OTP
        await cache.set(f"otp:{phone}", code, ttl=settings.OTP_EXPIRE_SECONDS)
        logger.warning(
            "حالت آزمایشی — کد ثابت فعال است. ورود با هر شماره و کد %s ممکن است",
            code,
        )
        return True, code

    has_kavenegar = settings.SMS_PROVIDER == "kavenegar" and bool(settings.SMS_API_KEY)
    if not await is_melipayamak_active(db) and not has_kavenegar:
        return False, "درگاه پیامک فعال نیست؛ ملی‌پیامک را در تنظیمات فعال کنید"

    code = _generate_otp()
    await cache.set(f"otp:{phone}", code, ttl=settings.OTP_EXPIRE_SECONDS)

    if await is_melipayamak_active(db):
        ok, msg = await send_melipayamak_pattern(db, phone, [code])
    else:
        ok, msg = await send_sms(db, phone, f"کد ورود آفاق‌اپ: {code}")

    if not ok:
        # کد ساخته شده ولی به کاربر نرسیده؛ آن را باطل می‌کنیم
        await cache.delete(f"otp:{phone}")
        logger.warning("OTP phone=%s ارسال نشد: %s", phone, msg)
        return False, msg
    logger.info("OTP generated phone=%s sent", phone)
    return True, code


# ---------------------------------------------------------------- اعلان سفارش

# بازه پیش‌فرض اعلان کار جدید، قابل تغییر از تنظیمات مدیر
DEFAULT_JOB_ALERT_INTERVAL_MINUTES = 60
DEFAULT_JOB_ALERT_MIN_PENDING = 1
DEFAULT_JOB_ALERT_START_TIME = "08:00"
DEFAULT_JOB_ALERT_END_TIME = "22:00"


async def _positive_setting(db: AsyncSession | None, key: str, default: int, maximum: int) -> int:
    value = _as_int(await _get_setting(db, key))
    return value if value is not None and 1 <= value <= maximum else default


async def otp_resend_cooldown_seconds(db: AsyncSession | None) -> int:
    """Owner-configured resend wait, expressed in minutes in the admin UI."""
    minutes = await _positive_setting(db, "sms_otp_resend_minutes", 3, 60)
    return minutes * 60


def _in_job_alert_window(start: str, end: str) -> bool:
    """پیامک کار جدید فقط در بازهٔ روزانهٔ تهران ارسال شود؛ بازه شبانه هم پشتیبانی می‌شود."""
    try:
        start_at = datetime.strptime(start, "%H:%M").time()
        end_at = datetime.strptime(end, "%H:%M").time()
    except ValueError:
        start_at = datetime.strptime(DEFAULT_JOB_ALERT_START_TIME, "%H:%M").time()
        end_at = datetime.strptime(DEFAULT_JOB_ALERT_END_TIME, "%H:%M").time()
    tehran_timezone = timezone(timedelta(hours=3, minutes=30))
    now = datetime.now(tehran_timezone).time().replace(tzinfo=None)
    if start_at == end_at:
        return True
    if start_at < end_at:
        return start_at <= now < end_at
    return now >= start_at or now < end_at


async def notify_new_jobs_offline(
    db: AsyncSession | None, *, user_ids: list[int], pending: int
) -> None:
    """به اپراتورهای آفلاین خبر می‌دهد که چند کار در صف منتظرشان است.

    برای کنترل مصرف اعتبار، هر اپراتور آفلاین حداکثر یک‌بار در بازه تنظیم‌شده
    پیام می‌گیرد؛ صف در worker پس‌زمینه هم دوباره بررسی می‌شود.
    """
    from app.services.cache import cache

    if not user_ids or pending <= 0:
        return
    minimum = await _positive_setting(db, "sms_new_job_min_count", DEFAULT_JOB_ALERT_MIN_PENDING, 10000)
    if pending < minimum:
        return
    interval = await _positive_setting(db, "sms_new_job_interval_minutes", DEFAULT_JOB_ALERT_INTERVAL_MINUTES, 10080)

    # اعلان مرورگر برای کاربران مشترک، مستقل از روشن بودن درگاه پیامک.
    from app.services.web_push import send_push_to_users

    push_users = []
    for uid in dict.fromkeys(u for u in user_ids if u):
        if await cache.set_if_absent(f"webpush:new-job:{uid}", "1", ttl=interval * 60):
            push_users.append(uid)
    await send_push_to_users(
        db,
        push_users,
        title="کار جدید در آفاق‌اپ",
        body=f"{pending} کار در صف انتظار اپراتورهاست.",
        url="/operator",
    )

    if not await is_melipayamak_active(db):
        return
    if not _on_off(await _get_setting(db, "sms_new_job_alert")):
        return
    start_time = (await _get_setting(db, "sms_new_job_start_time")) or DEFAULT_JOB_ALERT_START_TIME
    end_time = (await _get_setting(db, "sms_new_job_end_time")) or DEFAULT_JOB_ALERT_END_TIME
    if not _in_job_alert_window(start_time, end_time):
        return
    body_id = await new_jobs_pattern_body_id(db)
    if not body_id.isdigit():
        logger.warning("الگوی اعلان کار جدید تنظیم نشده یا معتبر نیست؛ bodyId=%r", body_id)
        return

    for uid in dict.fromkeys(u for u in user_ids if u):
        key = f"sms:new-job:v2:{uid}:{interval}"
        # اگر در بازه تنظیم‌شده تلاش شده، دوباره فرستاده نمی‌شود.
        # کلید پیش از ارسال ثبت می‌شود تا اگر سرویس موقتاً قطع بود، هر سفارش
        # تازه دوباره به سرویس درخواست نزند.
        phone = await _user_phone(db, uid)
        if not phone:
            continue
        if not await cache.set_if_absent(key, "1", ttl=interval * 60):
            continue
        ok, msg = await send_melipayamak_pattern(
            db,
            phone,
            [str(pending)],
            body_id=body_id,
        )
        if ok:
            logger.info("📱 اعلان کار جدید برای اپراتور %s ارسال شد", uid)
        else:
            logger.warning("📱 اعلان کار جدید برای اپراتور %s ارسال نشد: %s", uid, msg)


async def _user_phone(db: AsyncSession | None, user_id: int) -> str:
    from app.models.user import User

    if db is None:
        return ""
    user = await db.get(User, user_id)
    return user.phone if user else ""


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
