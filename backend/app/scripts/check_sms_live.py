"""Interactive SMS check. No credentials persist and nothing writes to the database."""
import asyncio
import getpass
import secrets

from app.core.logging_config import setup_logging
from app.routers.setup import _normalize_phone
from app.services.sms import send_melipayamak_pattern, _meli_config_error
from app.sms_protocol import valid_body_id


async def run() -> int:
    setup_logging(debug=False)
    mode = input("API connection type (legacy/console) [legacy]: ").strip() or "legacy"
    if mode not in {"console", "legacy"}:
        print("Invalid connection type")
        return 1
    user = input("Legacy username: ").strip() if mode == "legacy" else ""
    key = getpass.getpass("API Key (hidden): ").strip()
    phone = _normalize_phone(input("Your own mobile number: ").strip())
    digits = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    body_id = input("Approved OTP body ID: ").translate(digits).strip()
    config = {"mode": mode, "user": user, "api_key": key, "sender": ""}
    problem = _meli_config_error(config, need_sender=False)
    if problem or not valid_body_id(body_id):
        print(problem or "Invalid body ID")
        return 1
    if input("Send one real SMS to this number? May incur a charge. Type YES: ") != "YES":
        print("Cancelled")
        return 1
    code = f"{secrets.randbelow(90000) + 10000:05d}"
    ok, message = await send_melipayamak_pattern(None, phone, [code], body_id=body_id, config=config)
    if not ok:
        print("Provider rejected the request:", message)
        return 1
    entered = getpass.getpass("Enter actual SMS code (hidden): ").translate(digits).strip()
    if not entered.isascii() or not secrets.compare_digest(entered, code):
        print("FAIL: the received code did not match; delivery not verified")
        return 1
    print("PASS: provider accepted API Key and the real OTP arrived")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
