"""Encryption for the MeliPayamak API Key stored in system_settings."""
from __future__ import annotations

import os
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken

SECRET_SETTING_KEYS = {"melipayamak_api_key"}
_PREFIX = "enc:v1:"


def _key_path() -> Path:
    return Path(__file__).resolve().parents[2] / "secrets" / "sms-settings.key"


def _cipher() -> Fernet:
    path = _key_path()
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(Fernet.generate_key())
    except FileExistsError:
        pass
    os.chmod(path, 0o600)
    return Fernet(path.read_bytes())


def encrypt_setting(key: str, value: str) -> str:
    if key.lower() not in SECRET_SETTING_KEYS or not value or value.startswith(_PREFIX):
        return value
    return _PREFIX + _cipher().encrypt(value.encode("utf-8")).decode("ascii")


def decrypt_setting(key: str, value: str | None) -> str | None:
    if not value or key.lower() not in SECRET_SETTING_KEYS or not value.startswith(_PREFIX):
        return value
    try:
        return _cipher().decrypt(value[len(_PREFIX):].encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError, UnicodeError) as exc:
        raise RuntimeError(f"Could not decrypt protected setting: {key}") from exc
