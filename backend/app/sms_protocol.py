"""Pure validation and response parsing for MeliPayamak REST and Console APIs."""
from __future__ import annotations

import math
import re
from typing import Any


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
    19: "سقف روزانه ارسال از وب‌سرویس به پایان رسیده است",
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


def valid_console_key(value: str) -> bool:
    return bool(re.fullmatch(r"[A-Za-z0-9_-]{1,256}", value))


def valid_legacy_key(value: str) -> bool:
    """The REST credential is opaque; do not apply the Console path-key regex."""
    return (
        bool(value) and len(value.encode("utf-8")) <= 256
        and not value.lower().startswith(("http://", "https://", "enc:v1:"))
        and not any(character.isspace() or ord(character) < 32 or ord(character) == 127 for character in value)
    )


def parse_legacy_pattern_response(data: Any) -> tuple[bool, dict[str, Any], str]:
    """SharedNumber REST PDF, pages 6–7: positive receipt >15 digits, status 1 / OK."""
    if not isinstance(data, dict):
        return False, {}, "پاسخ وب‌سرویس خدماتی ملی‌پیامک نامعتبر بود"
    value = str(data.get("Value", "")).strip()
    if re.fullmatch(r"-?\d{1,5}", value, flags=re.ASCII):
        error = PATTERN_ERRORS.get(int(value))
        if error:
            return False, {}, error
    status = str(data.get("StrRetStatus", "")).strip().lower()
    receipt = bool(re.fullmatch(r"[1-9][0-9]{15,63}", value))
    if receipt and str(data.get("RetStatus", "")).strip() == "1" and status == "ok":
        return True, data, "ارسال شد"
    if status == "usernameandpasswordfailed":
        return False, {}, "نام کاربری یا API Key وب‌سرویس خدماتی را بررسی کنید"
    return False, {}, "ارسال الگوی وب‌سرویس خدماتی تایید نشد؛ وضعیت حساب، IP و شناسه الگو را بررسی کنید"


def valid_body_id(value: str) -> bool:
    return bool(1 <= len(value) <= 10 and value.isascii() and value.isdigit()
                and 0 < int(value) <= 2147483647)


def parse_console_response(
    operation: str, status_code: int, data: Any, api_key: str,
) -> tuple[bool, dict[str, Any], str]:
    """A 2xx response is insufficient; a send must have a positive receipt."""
    if not isinstance(data, dict):
        return False, {}, "پاسخ کنسول ملی‌پیامک نامعتبر بود"
    explicit_status = str(data.get("status", "")).strip().lower()
    contradictory_error = data.get("status") is False or explicit_status in {"false", "error", "failed", "invalid"} or (
        "کلید" in explicit_status and any(word in explicit_status for word in ("معتبر نیست", "نامعتبر", "اشتباه"))
    ) or any(word in explicit_status for word in ("invalid key", "invalid api key", "unauthorized"))
    if 200 <= status_code < 300 and not contradictory_error:
        if operation.startswith("send/"):
            try:
                receipt = int(str(data.get("recId")).strip())
            except (ValueError, TypeError):
                receipt = 0
            if receipt > 0:
                return True, data, "ارسال شد"
        if operation in {"receive/balance", "receive/credit"}:
            try:
                amount = float(str(data.get("amount")).strip())
            except (ValueError, TypeError):
                amount = math.nan
            status = str(data.get("status") or "").strip().lower()
            if math.isfinite(amount) and amount >= 0 and status in {"", "success", "ok", "true", "done"}:
                return True, data, "اتصال برقرار است"
    status = data.get("status")
    status_text = status.strip().lower() if isinstance(status, str) else ""
    key_rejected = (
        status_code == 401
        or ("کلید" in status_text and any(word in status_text for word in ("معتبر نیست", "نامعتبر", "اشتباه")))
        or any(word in status_text for word in ("invalid key", "invalid api key", "unauthorized"))
    )
    if key_rejected:
        message = "کلید کنسول رد شد. اگر API Key را از پنل وب‌سرویس خدماتی ملی‌پیامک گرفته‌اید، نوع اتصال REST را انتخاب کنید و نام کاربری همان حساب را وارد کنید."
    elif status_code == 403:
        message = "دسترسی کنسول رد شد؛ اعتبار کلید و IP مجاز سرور را بررسی کنید. کلید وب‌سرویس خدماتی باید در حالت REST وارد شود."
    elif isinstance(status, str) and status.strip():
        message = status.replace(api_key, "[redacted]")[:200]
    else:
        message = f"کنسول ملی‌پیامک درخواست را نپذیرفت (HTTP {status_code})"
    return False, {}, message
