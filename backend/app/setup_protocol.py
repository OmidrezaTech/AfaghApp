"""Dependency-free origin and owner password checks for first-run setup."""
from urllib.parse import urlsplit
import hashlib
import re

from app.passwords import hash_password, verify_password


def _origin_key(value: str) -> tuple[str, str, int] | None:
    try:
        if not value or any(character.isspace() or ord(character) < 32 or ord(character) == 127 for character in value):
            return None
        parsed = urlsplit(value)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path
            or parsed.query
            or parsed.fragment
        ):
            return None
        port = parsed.port
        if port == 0:
            return None
        if port is None:
            port = 443 if parsed.scheme == "https" else 80
        return parsed.scheme, parsed.hostname.lower().rstrip("."), port
    except ValueError:
        return None


def trusted_setup_origin(origin: str | None, configured_origins: str, *, allow_local: bool = True) -> bool:
    key = _origin_key(origin or "")
    if key is None:
        return False
    scheme, host, _ = key
    if host in {"localhost", "127.0.0.1", "::1"}:
        return allow_local or any(key == _origin_key(allowed.strip()) for allowed in configured_origins.split(","))
    return scheme == "https" and any(
        key == _origin_key(allowed.strip()) for allowed in configured_origins.split(",")
    )


# Colon separator avoids Docker Compose dotenv interpolation of `$`.
_OWNER_HASH = re.compile(r"pbkdf2_sha256:600000:[a-f0-9]{32}:[a-f0-9]{64}")


def valid_owner_password_hash(configured: str) -> bool:
    return isinstance(configured, str) and _OWNER_HASH.fullmatch(configured) is not None


def create_owner_password_hash(password: str) -> str:
    if len(password) < 12 or not password.strip() or len(password.encode("utf-8")) > 1024:
        raise ValueError("Owner password must have at least 12 characters and at most 1024 UTF-8 bytes")
    return hash_password(password).replace("$", ":")


def verify_owner_password(password: str | None, configured: str) -> bool:
    if not valid_owner_password_hash(configured) or not password or len(password) < 12:
        return False
    return verify_password(password, configured.replace(":", "$"))


def owner_password_version(configured: str) -> str:
    """Bind staged OTP to the currently authorized verifier (not the password)."""
    return hashlib.sha256(configured.encode("ascii")).hexdigest() if valid_owner_password_hash(configured) else ""
