"""Pure validation and response parsing for the MeliPayamak Console API."""
from __future__ import annotations

import math
import re
from typing import Any


def valid_console_key(value: str) -> bool:
    return bool(re.fullmatch(r"[A-Za-z0-9_-]{1,256}", value))


def valid_body_id(value: str) -> bool:
    return bool(1 <= len(value) <= 10 and value.isascii() and value.isdigit()
                and 0 < int(value) <= 2147483647)


def parse_console_response(
    operation: str, status_code: int, data: Any, api_key: str,
) -> tuple[bool, dict[str, Any], str]:
    """A 2xx response is insufficient; a send must have a positive receipt."""
    if not isinstance(data, dict):
        return False, {}, "پاسخ کنسول ملی‌پیامک نامعتبر بود"
    if 200 <= status_code < 300:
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
    if isinstance(status, str) and status.strip():
        message = status.replace(api_key, "[redacted]")[:200]
    elif status_code in (401, 403):
        message = "کلید کنسول یا مجوز IP سرور را بررسی کنید"
    else:
        message = f"کنسول ملی‌پیامک درخواست را نپذیرفت (HTTP {status_code})"
    return False, {}, message
