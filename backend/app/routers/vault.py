"""بانک مدارک — فضای اختصاصی مشتری برای نگه‌داری فرم‌های اطلاعاتی و فایل‌ها.

مشتری یک‌بار اطلاعاتش را وارد می‌کند و بعداً هر زمان خواست بدون تایپ دوباره،
همان قلم‌ها را برای اپراتورِ سفارش می‌فرستد. مالک (ادمین) فقط برای پشتیبانی و
رسیدگی به شکایت دسترسی خواندن دارد.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user, require_permission
from app.database import get_db
from app.models.chat import Conversation, Message
from app.models.order import Order
from app.models.user import User, UserRole
from app.models.vault import VaultItem
from app.services import notify
from app.services.uploads import save_upload

router = APIRouter(tags=["vault"])

DEFAULT_GROUP = "عمومی"
MAX_ITEMS = 200


def _item_dict(it: VaultItem) -> dict:
    return {
        "id": it.id,
        "groupName": it.group_name,
        "label": it.label,
        "value": it.value,
        "fileUrl": it.file_url,
        "fileName": it.file_name,
        "kind": it.kind,
        "isShared": it.is_shared,
        "createdAt": it.created_at.isoformat() if it.created_at else None,
        "updatedAt": it.updated_at.isoformat() if it.updated_at else None,
    }


def _counts(items: list[VaultItem]) -> dict:
    """شمار دو بخش بانک مدارک: متن‌های مهم و فایل‌های مهم."""
    texts = sum(1 for it in items if it.kind == "info")
    return {"texts": texts, "files": len(items) - texts}


def _grouped(items: list[VaultItem]) -> list[dict]:
    """فهرست گروه‌بندی‌شده برای نمایش (ترتیب گروه‌ها: پرکاربردترین اول)."""
    groups: dict[str, list[VaultItem]] = {}
    for it in items:
        groups.setdefault(it.group_name, []).append(it)
    out = []
    for name, rows in groups.items():
        out.append(
            {
                "name": name,
                "count": len(rows),
                "items": [_item_dict(r) for r in rows],
            }
        )
    out.sort(key=lambda g: (-g["count"], g["name"]))
    return out


class VaultItemIn(BaseModel):
    label: str
    value: str = ""
    groupName: str = DEFAULT_GROUP


# ----------------------------- مشتری -----------------------------


@router.get("/api/vault")
async def list_vault(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """همه قلم‌های بانک مدارک کاربر، گروه‌بندی‌شده."""
    rows = (
        (
            await db.execute(
                select(VaultItem)
                .where(VaultItem.user_id == user.id)
                .order_by(VaultItem.group_name, VaultItem.id)
            )
        )
        .scalars()
        .all()
    )
    return {
        "items": [_item_dict(r) for r in rows],
        "groups": _grouped(list(rows)),
        "counts": _counts(list(rows)),
    }


@router.post("/api/vault")
async def create_item(
    body: VaultItemIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """افزودن یک فیلد اطلاعاتی."""
    label = (body.label or "").strip()[:120]
    if len(label) < 2:
        raise HTTPException(400, "عنوان فیلد را کامل بنویسید")
    if len(await _own_items(db, user.id)) >= MAX_ITEMS:
        raise HTTPException(400, "ظرفیت بانک مدارک پر است؛ قلم‌های قدیمی را حذف کنید")
    it = VaultItem(
        user_id=user.id,
        label=label,
        value=(body.value or "").strip()[:2000],
        group_name=(body.groupName or DEFAULT_GROUP).strip()[:60] or DEFAULT_GROUP,
    )
    db.add(it)
    await db.commit()
    await db.refresh(it)
    return _item_dict(it)


async def _own_items(db: AsyncSession, user_id: int) -> list[VaultItem]:
    return list(
        (await db.execute(select(VaultItem).where(VaultItem.user_id == user_id))).scalars().all()
    )


@router.post("/api/vault/file")
async def upload_file_item(
    label: str = Form(""),
    groupName: str = Form(DEFAULT_GROUP),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """افزودن فایل مدرک به بانک مدارک."""
    name = (label or "").strip() or (file.filename or "مدرک").strip()
    url = await save_upload(file, subdir=f"vault/{user.id}")
    it = VaultItem(
        user_id=user.id,
        label=name[:120],
        group_name=(groupName or DEFAULT_GROUP).strip()[:60] or DEFAULT_GROUP,
        file_url=url,
        file_name=(file.filename or "")[:255],
    )
    db.add(it)
    await db.commit()
    await db.refresh(it)
    return _item_dict(it)


@router.patch("/api/vault/{item_id}")
async def update_item(
    item_id: int,
    body: VaultItemIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    it = await db.get(VaultItem, item_id)
    if it is None or it.user_id != user.id:
        raise HTTPException(404, "قلم یافت نشد")
    if body.label.strip():
        it.label = body.label.strip()[:120]
    it.value = (body.value or "").strip()[:2000]
    if body.groupName.strip():
        it.group_name = body.groupName.strip()[:60]
    await db.commit()
    await db.refresh(it)
    return _item_dict(it)


@router.delete("/api/vault/{item_id}")
async def delete_item(
    item_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    it = await db.get(VaultItem, item_id)
    if it is None or it.user_id != user.id:
        raise HTTPException(404, "قلم یافت نشد")
    await db.delete(it)
    await db.commit()
    return {"ok": True}


class ShareIn(BaseModel):
    orderId: int
    itemIds: list[int] = []
    # قلم‌های تازه: همان لحظه در بانک مدارک ذخیره و ارسال می‌شوند (بدون نیاز به آپلود)
    newItems: list[VaultItemIn] = []


def _vault_message(conv: Conversation, user: User, it: VaultItem) -> Message:
    """پیام حاوی یک قلم بانک مدارک — عنوان، گروه و مقدار همه با هم می‌رود.

    فایل مدرک (مثل تصویر کارت ملی) با وضعیت «در انتظار بررسی» فرستاده می‌شود تا
    اپراتورِ سفارش بتواند در همان چت آن را تایید یا رد کند. متن‌های اطلاعاتی
    نیازی به ریویو ندارند.
    """
    group = (it.group_name or DEFAULT_GROUP).strip() or DEFAULT_GROUP
    is_file = bool(it.file_url)
    return Message(
        conversation_id=conv.id,
        sender_id=user.id,
        # عنوان و گروه جدا از متن تا حباب پیام ساختارمند باشد
        title=(it.label or "").strip()[:160] or None,
        meta=f"بانک مدارک · {group}",
        body=(it.value or "").strip()[:2000],
        file_url=it.file_url,
        file_name=it.file_name,
        kind="file" if is_file else "text",
        review_status="pending" if is_file else "none",
    )


def _message_dict(m: Message) -> dict:
    return {
        "id": m.id,
        "conversationId": m.conversation_id,
        "senderId": m.sender_id,
        "body": m.body,
        "title": m.title,
        "meta": m.meta,
        "fileUrl": m.file_url,
        "fileName": m.file_name,
        "kind": m.kind,
        "reviewStatus": m.review_status or "none",
        "reviewNote": m.review_note,
        "reviewedAt": m.reviewed_at.isoformat() if m.reviewed_at else None,
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }


@router.post("/api/vault/share")
async def share_to_chat(
    body: ShareIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """فرستادن قلم‌های بانک مدارک به گفتگوی سفارش — بدون تایپ دوباره.

    هم قلم‌های موجود و هم قلم‌های تازه (که همین‌جا ساخته می‌شوند) با عنوان و گروه ارسال می‌شوند.
    """
    order = await db.get(Order, body.orderId)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if user.id not in (order.customer_id, order.operator_id):
        raise HTTPException(403, "فقط طرفین سفارش دسترسی دارند")

    ids = [i for i in dict.fromkeys(body.itemIds)][:20]
    rows: list[VaultItem] = []
    if ids:
        rows = list(
            (
                await db.execute(
                    select(VaultItem).where(VaultItem.user_id == user.id, VaultItem.id.in_(ids))
                )
            )
            .scalars()
            .all()
        )

    # قلم‌های تازه: اول در بانک مدارک ذخیره می‌شوند، بعد همان لحظه ارسال
    for new in body.newItems[:10]:
        label = (new.label or "").strip()[:120]
        if len(label) < 2:
            continue
        it = VaultItem(
            user_id=user.id,
            label=label,
            value=(new.value or "").strip()[:2000],
            group_name=(new.groupName or DEFAULT_GROUP).strip()[:60] or DEFAULT_GROUP,
        )
        db.add(it)
        await db.flush()
        await db.refresh(it)
        rows.append(it)

    if not rows:
        raise HTTPException(400, "قلمی انتخاب نشده است")

    conv = await db.scalar(select(Conversation).where(Conversation.order_id == body.orderId))
    if conv is None:
        raise HTTPException(404, "گفتگوی این سفارش هنوز شروع نشده است")
    if user.id not in (conv.customer_id, conv.operator_id):
        raise HTTPException(403, "ارسال فقط از طرفین گفتگو")

    sent = []
    # دیکشنری قلم‌ها همین حالا و پیش از هر flush بعدی ساخته می‌شود؛ چون پس از flush
    # صفت‌های ORM ممکن است expire شوند و خواندنشان نیاز به IO در بیرون از حلقه دارد.
    item_dicts = [_item_dict(r) for r in rows]
    for it, meta in zip(rows, item_dicts):
        msg = _vault_message(conv, user, it)
        db.add(msg)
        it.is_shared = True
        meta["isShared"] = True
        await db.flush()
        await db.refresh(msg)
        sent.append(_message_dict(msg))

    await db.commit()
    parties = [conv.customer_id, conv.operator_id]
    for data in sent:
        await notify.emit_message_new(body.orderId, data, parties)
    return {
        "sent": len(sent),
        "messages": sent,
        "items": item_dicts,
    }


# ----------------------------- مالک -----------------------------


@router.get("/api/admin/vault/{user_id}")
async def admin_user_vault(
    user_id: int,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """مالک: مشاهده بانک مدارک یک مشتری (برای پشتیبانی و رسیدگی به شکایت)."""
    owner = await db.get(User, user_id)
    if owner is None:
        raise HTTPException(404, "کاربر یافت نشد")
    rows = (
        (
            await db.execute(
                select(VaultItem)
                .where(VaultItem.user_id == user_id)
                .order_by(VaultItem.group_name, VaultItem.id)
            )
        )
        .scalars()
        .all()
    )
    return {
        "user": {
            "id": owner.id,
            "fullName": owner.full_name,
            "phone": owner.phone,
            "role": owner.role.value,
        },
        "items": [_item_dict(r) for r in rows],
        "groups": _grouped(list(rows)),
        "counts": _counts(list(rows)),
    }
