"""Password primitives for the optional emergency owner login."""
from __future__ import annotations

import hashlib
import hmac
import secrets

_ITERATIONS = 600_000
_MAX_BYTES = 1024
_SCHEME = "pbkdf2_sha256"
# Same work factor for pre-authentication timing, never a valid user credential.
DUMMY_PASSWORD_HASH = f"{_SCHEME}${_ITERATIONS}${'00' * 16}${'00' * 32}"


def hash_password(password: str) -> str:
    encoded = password.encode("utf-8")
    if len(password) < 6 or len(encoded) > _MAX_BYTES or not password.strip():
        raise ValueError("Password must contain 6 or more characters and at most 1024 UTF-8 bytes")
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", encoded, salt, _ITERATIONS)
    return f"{_SCHEME}${_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        encoded = password.encode("utf-8")
        scheme, rounds, salt_hex, digest_hex = stored.split("$")
        if scheme != _SCHEME or int(rounds) != _ITERATIONS or len(encoded) > _MAX_BYTES:
            return False
        salt, expected = bytes.fromhex(salt_hex), bytes.fromhex(digest_hex)
        if len(salt) != 16 or len(expected) != 32:
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", encoded, salt, _ITERATIONS)
        return hmac.compare_digest(candidate, expected)
    except (ValueError, TypeError, AttributeError, UnicodeError):
        return False
