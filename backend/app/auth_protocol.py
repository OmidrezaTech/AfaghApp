"""Versioned OTP records and input-safe comparisons."""
import hashlib
import hmac
import json
import secrets
import re


def otp_digest(secret: str, purpose: str, phone: str, nonce: str, code: str) -> str:
    return hmac.new(
        secret.encode("utf-8"), f"otp-v2:{purpose}:{phone}:{nonce}:{code}".encode("utf-8"), hashlib.sha256,
    ).hexdigest()


def make_challenge(secret: str, purpose: str, phone: str, code: str, **extra) -> str:
    nonce = secrets.token_hex(16)
    return json.dumps({**extra, "nonce": nonce, "digest": otp_digest(secret, purpose, phone, nonce, code)})


def read_challenge(raw: str | None) -> dict:
    try:
        record = json.loads(raw) if raw else {}
        if (
            isinstance(record, dict)
            and isinstance(record.get("nonce"), str)
            and re.fullmatch(r"[a-f0-9]{32}", record["nonce"])
            and isinstance(record.get("digest"), str)
            and re.fullmatch(r"[a-f0-9]{64}", record["digest"])
        ):
            return record
    except (ValueError, TypeError):
        pass
    return {}


def verify_challenge(record: dict, secret: str, purpose: str, phone: str, code: str) -> bool:
    if not record or len(code) != 5 or not code.isascii() or not code.isdigit():
        return False
    return hmac.compare_digest(record["digest"], otp_digest(secret, purpose, phone, record["nonce"], code))
