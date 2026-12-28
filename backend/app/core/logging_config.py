"""لاگ‌گیری سطح برنامه - کنسول رنگی و خوانا برای توسعه."""
from __future__ import annotations

import logging
from logging.handlers import RotatingFileHandler
import os
import re
import sys

# رنگ‌های ANSI
RESET = "\033[0m"
DIM = "\033[2m"
BOLD = "\033[1m"
GREEN = "\033[32m"
YELLOW = "\033[33m"
RED = "\033[31m"
CYAN = "\033[36m"
MAGENTA = "\033[35m"
BLUE = "\033[94m"
GREY = "\033[90m"

_LEVEL_COLOR = {
    logging.DEBUG: GREY,
    logging.INFO: GREEN,
    logging.WARNING: YELLOW,
    logging.ERROR: RED,
    logging.CRITICAL: RED + BOLD,
}


class PrivacyFilter(logging.Filter):
    """Remove mobile numbers and console API credentials from logs."""
    _console_key = re.compile(r"(console\.melipayamak\.com/api/(?:send|receive)/[^/\s]+/)[^/?\s\x27\x22]+", re.I)
    _kavenegar_key = re.compile(r"(api\.kavenegar\.com/v1/)[^/\s]+", re.I)
    _phone = re.compile(r"(?<!\d)(?:\+?98|0)?9\d{9}(?!\d)")

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
            message = self._console_key.sub(r"\1[redacted]", message)
            message = self._kavenegar_key.sub(r"\1[redacted]", message)
            # SMS query strings can include plaintext OTP and phone; suppress the rest.
            message = re.sub(r"(api\.kavenegar\.com/v1/\[redacted\]/sms/send\.json)\?[^\s]+", r"\1?[redacted]", message, flags=re.I)
            record.msg = self._phone.sub("[mobile]", message)
            record.args = ()
        except Exception:
            record.msg = "[log message redacted]"
            record.args = ()
        return True


class ColorFormatter(logging.Formatter):
    """فرمت رنگی: زمان سطح ماژول پیام"""

    def format(self, record: logging.LogRecord) -> str:
        color = _LEVEL_COLOR.get(record.levelno, "")
        level = f"{color}{record.levelname:<8}{RESET}"
        time_s = f"{GREY}{self.formatTime(record, '%H:%M:%S')}{RESET}"
        name_s = f"{CYAN}{record.name}{RESET}"
        msg = record.getMessage()
        return f"{time_s} {level} {name_s} {msg}"


class SafeStreamHandler(logging.StreamHandler):
    """هندلر مقاوم به خطای انکودینگ کنسول ویندوز (cp1252 و...)."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            msg = self.format(record)
            stream = self.stream
            try:
                stream.write(msg + self.terminator)
            except UnicodeEncodeError:
                # کاراکترهای ایموجی/فارسی که کنسول پشتیبانی نمی‌کند را جایگزین کن
                enc = getattr(stream, "encoding", "ascii") or "ascii"
                stream.write(msg.encode(enc, errors="replace").decode(enc) + self.terminator)
            self.flush()
        except Exception:  # noqa
            self.handleError(record)


def setup_logging(debug: bool = False) -> None:
    """پیکربندی لاگ کل برنامه - یکبار در startup صدا زده می‌شود."""
    # خروجی UTF-8 روی ویندوز
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass

    root = logging.getLogger()
    root.setLevel(logging.DEBUG if debug else logging.INFO)

    # پاکسازی هندلرهای تکراری (reload حالت dev)
    for h in list(root.handlers):
        root.removeHandler(h)

    handler = SafeStreamHandler(sys.stdout)
    handler.addFilter(PrivacyFilter())
    handler.setFormatter(ColorFormatter())
    root.addHandler(handler)

    # Persistent backend log, rotated to keep disk usage bounded.
    log_dir = os.environ.get("LOG_DIR", "./logs")
    os.makedirs(log_dir, mode=0o700, exist_ok=True)
    try:
        os.chmod(log_dir, 0o700)
        file_handler = RotatingFileHandler(
            os.path.join(log_dir, "backend.log"),
            maxBytes=10 * 1024 * 1024,
            backupCount=5,
            encoding="utf-8",
        )
        os.chmod(file_handler.baseFilename, 0o600)
        file_handler.addFilter(PrivacyFilter())
        file_handler.setFormatter(logging.Formatter(
            "%(asctime)s %(levelname)s %(name)s %(message)s"
        ))
        root.addHandler(file_handler)
    except OSError:
        # Console logging remains available if the optional log mount is read-only.
        logging.getLogger("afagh.logging").exception("Could not initialize file logging")

    # لاگ‌های شلوغ کتابخانه‌ها را کم‌صدا کن
    for noisy in ("uvicorn.access", "sqlalchemy.engine.Engine", "socketio", "engineio", "aiosqlite", "httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    uv_err = logging.getLogger("uvicorn.error")
    uv_err.handlers.clear()
    uv_err.propagate = True

    logging.getLogger("afagh").debug("Logging initialized (debug=%s)", debug)


def banner(debug: bool, db_url: str) -> None:
    """بنر استارتاپ در کنسول."""
    log = logging.getLogger("afagh")
    lines = [
        "",
        f"{BOLD}{CYAN}  ╔══════════════════════════════════════════╗{RESET}",
        f"{BOLD}{CYAN}  ║        🚀  آفاق‌اپ  —  MVP Backend        ║{RESET}",
        f"{BOLD}{CYAN}  ╚══════════════════════════════════════════╝{RESET}",
        f"  DB     : {db_url}",
        f"  DEBUG  : {'🟠 روشن' if debug else '⚪ خاموش'}",
        f"  Docs   : http://localhost:8000/docs",
        f"  Health : http://localhost:8000/api/health",
        "",
    ]
    for line in lines:
        log.info(line)
