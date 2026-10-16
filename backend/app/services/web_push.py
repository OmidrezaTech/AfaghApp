"""Web Push delivery for installed/browser Afagh clients."""
from __future__ import annotations

import asyncio
import base64
import json
import logging

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.push_subscription import BrowserPushSubscription
from app.models.settings import SystemSetting
from app.config import settings

logger = logging.getLogger("afagh.webpush")
VAPID_PRIVATE_KEY_SETTING = "webpush_vapid_private_key"
VAPID_PUBLIC_KEY_SETTING = "webpush_vapid_public_key"
VAPID_SUBJECT_SETTING = "webpush_vapid_subject"
DEFAULT_VAPID_SUBJECT = settings.WEBPUSH_SUBJECT


def _b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


async def get_vapid_keys(db: AsyncSession) -> tuple[str, str]:
    private = await db.get(SystemSetting, VAPID_PRIVATE_KEY_SETTING)
    public = await db.get(SystemSetting, VAPID_PUBLIC_KEY_SETTING)
    if private and public and private.value and public.value:
        return public.value, private.value

    key = ec.generate_private_key(ec.SECP256R1())
    private_pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    public_raw = key.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    # pywebpush expects the VAPID private key as PEM, while the browser needs
    # the public uncompressed point in base64url form.
    private_value, public_value = private_pem, _b64url(public_raw)
    db.add_all(
        [
            SystemSetting(
                key=VAPID_PRIVATE_KEY_SETTING,
                value=private_value,
                label="کلید خصوصی اعلان مرورگر",
                is_public=False,
            ),
            SystemSetting(
                key=VAPID_PUBLIC_KEY_SETTING,
                value=public_value,
                label="کلید عمومی اعلان مرورگر",
                is_public=False,
            ),
        ]
    )
    try:
        await db.commit()
    except IntegrityError:
        # Two first-time subscribers can race; use the key pair that won.
        await db.rollback()
        private = await db.get(SystemSetting, VAPID_PRIVATE_KEY_SETTING)
        public = await db.get(SystemSetting, VAPID_PUBLIC_KEY_SETTING)
        if private and public and private.value and public.value:
            return public.value, private.value
        raise
    return public_value, private_value


async def send_push_to_users(
    db: AsyncSession,
    user_ids: list[int],
    *,
    title: str,
    body: str,
    url: str,
) -> None:
    ids = list(dict.fromkeys(uid for uid in user_ids if uid))
    if not ids:
        return
    try:
        private_row = await db.get(SystemSetting, VAPID_PRIVATE_KEY_SETTING)
        if private_row is None or not private_row.value:
            return
        subscriptions = (
            await db.execute(
                select(BrowserPushSubscription).where(
                    BrowserPushSubscription.user_id.in_(ids)
                )
            )
        ).scalars().all()
        if not subscriptions:
            return

        from pywebpush import WebPushException, webpush

        subject_row = await db.get(SystemSetting, VAPID_SUBJECT_SETTING)
        subject = (subject_row.value if subject_row else "") or DEFAULT_VAPID_SUBJECT
        payload = json.dumps(
            {"title": title, "body": body, "url": url}, ensure_ascii=False
        )
        for subscription in subscriptions:
            info = {
                "endpoint": subscription.endpoint,
                "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
            }
            try:
                await asyncio.to_thread(
                    webpush,
                    subscription_info=info,
                    data=payload,
                    vapid_private_key=private_row.value,
                    vapid_claims={"sub": subject},
                    ttl=60 * 60 * 12,
                    timeout=15,
                )
            except WebPushException as exc:
                status = getattr(getattr(exc, "response", None), "status_code", None)
                if status in (404, 410):
                    await db.delete(subscription)
                logger.warning("ارسال Web Push ناموفق بود (status=%s): %s", status, exc)
            except Exception:  # noqa: BLE001 — اعلان نباید درخواست اصلی را خراب کند
                logger.exception("ارسال Web Push ناموفق بود")
        await db.commit()
    except Exception:  # noqa: BLE001 — اعلان نباید درخواست اصلی را خراب کند
        logger.exception("خطا در آماده‌سازی Web Push")
