from __future__ import annotations

import hashlib
import json
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.mobile_operation import MobileOperationReceipt
from app.models.user import AccountStatus, User, UserRole
from app.routers import chat, orders

router = APIRouter(prefix="/api/mobile/outbox", tags=["mobile-outbox"])


class MobileOrder(BaseModel):
    serviceTypeId: int | None = Field(default=None, gt=0)
    description: str = Field(default="", max_length=3000)


class MobileMessage(BaseModel):
    body: str = Field(min_length=1, max_length=3000)


class MobileCapabilities(BaseModel):
    version: int


class MobileReceipt(BaseModel):
    operationId: UUID
    entityId: int


@router.get("")
async def capabilities(user: User = Depends(get_current_user)) -> MobileCapabilities:
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب شما فعال نیست")
    return MobileCapabilities(version=1)


async def _claim(
    db: AsyncSession, user: User, operation_id: UUID, kind: str, payload: dict,
) -> tuple[MobileOperationReceipt, bool]:
    # The unique key is claimed in the same transaction as the entity write.
    # Failed validation or a failed commit rolls back both rows.
    key = str(operation_id)
    fingerprint = hashlib.sha256(
        json.dumps([kind, payload], sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()
    dialect = db.get_bind().dialect.name
    insert = {"postgresql": pg_insert, "sqlite": sqlite_insert}.get(dialect)
    if insert is None:
        raise HTTPException(503, "همگام‌سازی در این سرور در دسترس نیست")
    result = await db.execute(
        insert(MobileOperationReceipt)
        .values(user_id=user.id, operation_id=key, fingerprint=fingerprint)
        .on_conflict_do_nothing(index_elements=["user_id", "operation_id"])
        .returning(MobileOperationReceipt.operation_id)
    )
    created = result.scalar_one_or_none() is not None
    receipt = await db.get(MobileOperationReceipt, (user.id, key))
    if receipt is None:
        raise HTTPException(503, "تأیید عملیات در دسترس نیست")
    if receipt.fingerprint != fingerprint:
        raise HTTPException(409, "شناسهٔ عملیات قبلاً برای درخواست دیگری استفاده شده است")
    return receipt, created


def _acknowledge(receipt: MobileOperationReceipt, response: Response, created: bool) -> MobileReceipt:
    if receipt.entity_id is None:
        raise HTTPException(503, "تأیید عملیات در دسترس نیست")
    response.status_code = 201 if created else 200
    return MobileReceipt(operationId=UUID(receipt.operation_id), entityId=receipt.entity_id)


outbox_responses = {
    200: {"model": MobileReceipt, "description": "The same operation was already applied"},
    409: {"description": "The key already belongs to a different operation"},
}


@router.post("/orders", status_code=201, responses=outbox_responses)
async def create_order(
    body: MobileOrder,
    response: Response,
    operation_id: UUID = Header(alias="Idempotency-Key", description="Reuse this UUID when retrying the same operation."),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MobileReceipt:
    if user.status != AccountStatus.ACTIVE or user.role != UserRole.CUSTOMER:
        raise HTTPException(403, "فقط مشتری فعال می‌تواند درخواست ثبت کند")
    description = body.description.strip()
    if not description and body.serviceTypeId is None:
        raise HTTPException(422, "خدمت یا توضیح درخواست را وارد کنید")
    receipt, created = await _claim(db, user, operation_id, "order", {
        "serviceTypeId": body.serviceTypeId, "description": description,
    })
    if created:
        await orders._new_order(user, db, body.serviceTypeId, description, None, None, receipt=receipt)
    return _acknowledge(receipt, response, created)


@router.post("/orders/{order_id}/messages", status_code=201, responses=outbox_responses)
async def create_message(
    order_id: int,
    body: MobileMessage,
    response: Response,
    operation_id: UUID = Header(alias="Idempotency-Key", description="Reuse this UUID when retrying the same operation."),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MobileReceipt:
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب شما فعال نیست")
    conv = await chat._get_conversation(order_id, user, db)
    if not chat._can_send(user, conv):
        raise HTTPException(403, "ارسال پیام فقط برای طرفین سفارش")
    text = body.body.strip()
    if not text:
        raise HTTPException(422, "پیام خالی است")
    receipt, created = await _claim(db, user, operation_id, "message", {"orderId": order_id, "body": text})
    if created:
        await chat._send_message(conv, user, db, body=text, receipt=receipt)
    return _acknowledge(receipt, response, created)
