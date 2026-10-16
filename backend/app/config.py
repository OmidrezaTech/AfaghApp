from functools import lru_cache
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "AfaghApp MVP"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://afaq:afaq123@localhost:5432/afaq_db"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Security
    JWT_SECRET: str = "dev-secret-change-me"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    RESET_TOKEN_EXPIRE_MINUTES: int = 15

    # OTP / SMS
    SMS_API_KEY: str = ""
    SMS_SENDER: str = ""
    SMS_PROVIDER: str = "mock"
    OTP_EXPIRE_SECONDS: int = 120
    # ملی پیامک — به‌صورت پیش‌فرض غیرفعال؛ از پنل مدیریت قابل فعال‌سازی است
    MELIPAYAMAK_ENABLED: bool = False
    MELIPAYAMAK_USER: str = ""
    MELIPAYAMAK_PASSWORD: str = ""
    # کلید API — جایگزین رمز عبور (پنل می‌تواند آن را الزامی کند)
    MELIPAYAMAK_API_KEY: str = ""
    MELIPAYAMAK_SENDER: str = ""
    WEBPUSH_SUBJECT: str = "mailto:admin@example.com"

    # Debug / توسعه
    DEBUG: bool = True
    DEBUG_FIXED_OTP: str = "12345"  # در حالت DEBUG این کد همیشه پذیرفته می‌شود
    # شمارهٔ پیش‌فرض مالک سیستم. با تغییر این مقدار، seed شمارهٔ قبلی را
    # به این شماره منتقل می‌کند (حساب و سابقه حفظ می‌شود).
    DEFAULT_ADMIN_PHONE: str = "09106105620"
    DEFAULT_ADMIN_NAME: str = "مدیر سیستم"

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

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
