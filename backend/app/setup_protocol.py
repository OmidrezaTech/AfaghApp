"""Pure origin validation for the initial setup request."""
from urllib.parse import urlsplit


def _origin_key(value: str) -> tuple[str, str, int] | None:
    try:
        if not value or any(character.isspace() for character in value):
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


def trusted_setup_origin(origin: str | None, configured_origins: str) -> bool:
    key = _origin_key(origin or "")
    if key is None:
        return False
    scheme, host, _ = key
    if host in {"localhost", "127.0.0.1", "::1"}:
        return True
    return scheme == "https" and any(
        key == _origin_key(allowed.strip()) for allowed in configured_origins.split(",")
    )
