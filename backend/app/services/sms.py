"""ارسال پیامک - در MVP حالت mock (چاپ در کنسول) + آماده اتصال به کاوه‌نگار."""
import logging
import random

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings

logger = logging.getLogger("afagh.sms")


def _generate_otp() -> str:
    return f"{random.randint(10000, 99999)}"


async def send_sms(phone: str, text: str) -> bool:
    """ارسال SMS واقعی در صورت وجود کلید، وگرنه mock."""
    if settings.SMS_PROVIDER == "kavenegar" and settings.SMS_API_KEY:
        try:
            url = (
                f"https://api.kavenegar.com/v1/{settings.SMS_API_KEY}"
                f"/sms/send.json?receptor={phone}&sender={settings.SMS_SENDER}&message={text}"
            )
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.get(url)
                return resp.status_code == 200
        except Exception as exc:  # noqa
            logger.exception("SMS send failed: %s", exc)
            return False
    logger.info("📱 [MOCK SMS] to=%s text=%s", phone, text)
    return True


async def send_otp_sms(db: AsyncSession, phone: str) -> tuple[bool, str]:
    """تولید و ارسال کد تایید.

    در حالت DEBUG کد ثابت (DEBUG_FIXED_OTP - پیش‌فرض 12345) بدون ارسال پیامک
    پذیرفته می‌شود تا ورود آزمایشی همیشه کار کند.
    """
    from app.services.cache import cache

    if settings.DEBUG:
        code = settings.DEBUG_FIXED_OTP
        await cache.set(f"otp:{phone}", code, ttl=settings.OTP_EXPIRE_SECONDS)
        logger.warning(
            "🐞 DEBUG MODE — OTP ثابت فعال است. ورود با هر شماره و کد %s امکان‌پذیر است", code
        )
        return True, code

    code = _generate_otp()
    await cache.set(f"otp:{phone}", code, ttl=settings.OTP_EXPIRE_SECONDS)
    ok = await send_sms(phone, f"کد ورود آفاق‌اپ: {code}")
    logger.info("OTP generated phone=%s", phone)
    return ok, code
