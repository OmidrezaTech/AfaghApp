from functools import lru_cache
import os
from pathlib import Path
import secrets
from pydantic import SecretStr
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "AfaghApp MVP"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://afaq:afaq123@localhost:5432/afaq_db"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Security
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    RESET_TOKEN_EXPIRE_MINUTES: int = 15
    DOCS_PASSWORD: SecretStr = SecretStr("")
    PRODUCTION: bool = False
    # Internal proxy-to-backend authentication; never sent to the browser.
    SETUP_TOKEN: SecretStr = SecretStr("")
    # Explicit demo opt-in; production always prohibits fixed OTPs.
    ALLOW_TEST_OTP: bool = False

    # OTP / SMS
    SMS_API_KEY: str = ""
    SMS_SENDER: str = ""
    SMS_PROVIDER: str = "mock"
    OTP_EXPIRE_SECONDS: int = 120
    # ملی پیامک — به‌صورت پیش‌فرض غیرفعال؛ از پنل مدیریت قابل فعال‌سازی است
    MELIPAYAMAK_ENABLED: bool = False
    MELIPAYAMAK_USER: str = ""
    MELIPAYAMAK_API_KEY: str = ""
    MELIPAYAMAK_SENDER: str = ""
    WEBPUSH_SUBJECT: str = "mailto:admin@example.com"

    # Debug / توسعه
    DEBUG: bool = True
    DEBUG_FIXED_OTP: str = "12345"  # در حالت DEBUG این کد همیشه پذیرفته می‌شود
    # Payments
    COMMISSION_PERCENT: int = 15

    # Categories (comma-separated)
    DEFAULT_CATEGORIES: str = (
        "امور مالیاتی,تعویض پلاک,ثبت شرکت,استعلام خلافی,انواع بیمه,محضر و اسناد رسمی,سایر"
    )

    # Uploads
    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_SIZE_MB: int = 10

    # CORS
    CORS_ORIGINS: str = "http://localhost:3000"

    LOG_DIR: str = "./logs"


def _runtime_jwt_secret() -> str:
    """Use an injected secret, or create a persistent local key outside source control."""
    configured = os.environ.get("JWT_SECRET", "").strip()
    if configured:
        if len(configured) < 32:
            raise RuntimeError("JWT_SECRET must contain at least 32 characters")
        return configured
    secret_dir = Path(__file__).resolve().parents[1] / "secrets"
    secret_path = secret_dir / "jwt-secret"
    secret_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        fd = os.open(secret_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="ascii") as secret_file:
            secret_file.write(secrets.token_urlsafe(48))
    except FileExistsError:
        pass
    os.chmod(secret_path, 0o600)
    return secret_path.read_text(encoding="ascii").strip()


@lru_cache
def get_settings() -> Settings:
    config = Settings(JWT_SECRET=_runtime_jwt_secret())
    if config.PRODUCTION and len(config.SETUP_TOKEN.get_secret_value()) < 32:
        raise RuntimeError("Production requires an internal setup proxy secret of at least 32 characters")
    return config


settings = get_settings()
