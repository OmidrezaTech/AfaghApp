"""Browser notification subscription endpoints."""
from __future__ import annotations

import ipaddress
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AnyHttpUrl, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.push_subscription import BrowserPushSubscription
from app.models.user import User
from app.services.web_push import get_vapid_keys

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def _validated_endpoint(value: AnyHttpUrl) -> str:
    endpoint = str(value)
    parts = urlsplit(endpoint)
    host = (parts.hostname or "").lower().rstrip(".")
    if parts.scheme != "https" or not host or host == "localhost" or host.endswith((".localhost", ".local")):
        raise HTTPException(400, "نشانی اشتراک اعلان معتبر نیست")
    try:
        address = ipaddress.ip_address(host)
        if not address.is_global:
            raise HTTPException(400, "نشانی اشتراک اعلان معتبر نیست")
    except ValueError:
        pass
    return endpoint


@router.get("/push-config")
async def push_config(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    public_key, _private_key = await get_vapid_keys(db)
    return {"enabled": True, "publicKey": public_key}


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=20, max_length=255)
    auth: str = Field(min_length=10, max_length=255)


class PushSubscriptionIn(BaseModel):
    endpoint: AnyHttpUrl
    keys: PushKeys


@router.post("/push-subscriptions")
async def save_push_subscription(
    body: PushSubscriptionIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    endpoint = _validated_endpoint(body.endpoint)
    subscription = await db.scalar(
        select(BrowserPushSubscription).where(
            BrowserPushSubscription.endpoint == endpoint
        )
    )
    if subscription is None:
        subscription = BrowserPushSubscription(
            user_id=user.id,
            endpoint=endpoint,
            p256dh=body.keys.p256dh,
            auth=body.keys.auth,
        )
        db.add(subscription)
    else:
        subscription.user_id = user.id
        subscription.p256dh = body.keys.p256dh
        subscription.auth = body.keys.auth
    await db.commit()
    return {"ok": True}


class PushSubscriptionDelete(BaseModel):
    endpoint: AnyHttpUrl


@router.delete("/push-subscriptions")
async def delete_push_subscription(
    body: PushSubscriptionDelete,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    subscription = await db.scalar(
        select(BrowserPushSubscription).where(
            BrowserPushSubscription.endpoint == _validated_endpoint(body.endpoint),
            BrowserPushSubscription.user_id == user.id,
        )
    )
    if subscription is not None:
        await db.delete(subscription)
        await db.commit()
    return {"ok": True}
