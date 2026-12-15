from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.security import get_current_user, staff_permissions
from app.database import get_db
from app.models.chat import Message
from app.models.payment import WalletCharge
from app.models.user import AccountStatus, User, UserRole
from app.models.vault import VaultItem
from app.routers.chat import _get_conversation

IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif"}

router = APIRouter(
    prefix="/api/mobile/files",
    tags=["mobile-files"],
    responses={
        200: {"content": {
            media_type: {"schema": {"type": "string", "format": "binary"}}
            for media_type in sorted(set(IMAGE_TYPES.values()))
        }},
        403: {"description": "File access is forbidden"},
        404: {"description": "File not found"},
        415: {"description": "Image preview is unavailable for this format"},
    },
)


def _image_response(stored_url: str | None) -> FileResponse:
    if not stored_url or not stored_url.startswith("/uploads/") or "\\" in stored_url:
        raise HTTPException(404, "فایل پیدا نشد")
    root = Path(settings.UPLOAD_DIR).resolve()
    path = (root / stored_url.removeprefix("/uploads/")).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise HTTPException(404, "فایل پیدا نشد")
    media_type = IMAGE_TYPES.get(path.suffix.lower())
    if media_type is None:
        raise HTTPException(415, "پیش‌نمایش این فرمت در دسترس نیست")
    return FileResponse(path, media_type=media_type, headers={
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    })


def _active(user: User) -> None:
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب شما فعال نیست")


@router.get("/wallet/charges/{charge_id}", response_class=FileResponse)
async def receipt_image(charge_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    _active(user)
    charge = await db.get(WalletCharge, charge_id)
    if charge is None:
        raise HTTPException(404, "رسید پیدا نشد")
    if charge.user_id != user.id and not staff_permissions(user).get("finance"):
        raise HTTPException(403, "دسترسی به رسید مجاز نیست")
    return _image_response(charge.receipt_file)


@router.get("/vault/{item_id}", response_class=FileResponse)
async def vault_image(item_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    _active(user)
    item = await db.get(VaultItem, item_id)
    if item is None:
        raise HTTPException(404, "مدرک پیدا نشد")
    if item.user_id != user.id and not staff_permissions(user).get("users"):
        raise HTTPException(403, "دسترسی به مدرک مجاز نیست")
    return _image_response(item.file_url)


@router.get("/orders/{order_id}/messages/{message_id}", response_class=FileResponse)
async def chat_image(order_id: int, message_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    _active(user)
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT) and not staff_permissions(user).get("orders"):
        raise HTTPException(403, "دسترسی به پیوست مجاز نیست")
    conversation = await _get_conversation(order_id, user, db)
    message = await db.get(Message, message_id)
    if message is None or message.conversation_id != conversation.id:
        raise HTTPException(404, "پیوست پیدا نشد")
    return _image_response(message.file_url)
