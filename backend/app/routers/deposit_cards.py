"""کارت‌های واریز کیف پول.

کاربر فقط کارت‌های فعال را می‌بیند و می‌تواند یکی را برای واریز انتخاب کند.
مدیریت کامل (افزودن/ویرایش/حذف/فعال‌سازی) در پنل ادمین است.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_admin, get_current_user, require_permission
from app.database import get_db
from app.models.deposit_cards import DepositCard
from app.models.user import User

router = APIRouter(prefix="/api/deposit-cards", tags=["deposit-cards"])


def _digits(value: str) -> str:
    return "".join(ch for ch in (value or "") if ch.isdigit())


def _card_dict(c: DepositCard) -> dict:
    return {
        "id": c.id,
        "title": c.title,
        "cardNumber": c.card_number,
        "maskedNumber": c.masked_number,
        "holder": c.holder,
        "sheba": c.sheba,
        "bankName": c.bank_name,
        "note": c.note,
        "isActive": c.is_active,
        "sortOrder": c.sort_order,
    }


class CardIn(BaseModel):
    title: str = Field(default="", max_length=120)
    cardNumber: str
    holder: str = Field(default="", max_length=120)
    sheba: str | None = Field(default=None, max_length=26)
    bankName: str | None = Field(default=None, max_length=80)
    note: str | None = Field(default=None, max_length=300)
    isActive: bool = True
    sortOrder: int = 0


def _validate(body: CardIn) -> tuple[str, str, str | None, str | None]:
    number = _digits(body.cardNumber)
    if len(number) != 16:
        raise HTTPException(400, "شماره کارت باید ۱۶ رقم باشد")
    holder = (body.holder or "").strip()
    if not holder:
        raise HTTPException(400, "نام صاحب کارت را وارد کنید")

    sheba = _normalize_sheba(body.sheba)
    bank = (body.bankName or "").strip() or None
    return number, holder[:120], sheba, bank


def _normalize_sheba(value: str | None) -> str | None:
    s = (value or "").replace(" ", "").replace("-", "").upper()
    if not s:
        return None
    if len(s) != 26 or not s.startswith("IR") or not s[2:].isdigit():
        raise HTTPException(400, "شماره شبا معتبر نیست (باید IR + ۲۴ رقم باشد)")
    return s


# ---------- کاربر ----------


@router.get("")
async def list_cards(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """کارت‌های فعال برای واریز — همه کاربران می‌بینند."""
    rows = (
        (
            await db.execute(
                select(DepositCard)
                .where(DepositCard.is_active == True)  # noqa: E712
                .order_by(DepositCard.sort_order, DepositCard.id)
            )
        )
        .scalars()
        .all()
    )
    return [_card_dict(c) for c in rows]


# ---------- ادمین: مدیریت کارت‌ها ----------


@router.get("/admin/all")
async def admin_list_cards(
    admin=Depends(require_permission("finance")), db: AsyncSession = Depends(get_db)
):
    """همه کارت‌ها شامل غیرفعال‌ها."""
    rows = (
        (
            await db.execute(
                select(DepositCard).order_by(DepositCard.sort_order, DepositCard.id)
            )
        )
        .scalars()
        .all()
    )
    return [_card_dict(c) for c in rows]


@router.post("/admin")
async def admin_create_card(
    body: CardIn,
    admin=Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    number, holder, sheba, bank = _validate(body)
    card = DepositCard(
        title=(body.title or "").strip()[:120] or f"کارت {number[-4:]}",
        card_number=number,
        holder=holder,
        sheba=sheba,
        bank_name=bank,
        note=(body.note or "").strip()[:300] or None,
        is_active=body.isActive,
        sort_order=body.sortOrder,
    )
    db.add(card)
    await db.commit()
    await db.refresh(card)
    return _card_dict(card)


@router.patch("/admin/{card_id}")
async def admin_update_card(
    card_id: int,
    body: CardIn,
    admin=Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    card = await db.get(DepositCard, card_id)
    if card is None:
        raise HTTPException(404, "کارت یافت نشد")
    number, holder, sheba, bank = _validate(body)
    card.card_number = number
    card.holder = holder
    card.sheba = sheba
    card.bank_name = bank
    card.title = (body.title or "").strip()[:120] or card.title
    card.note = (body.note or "").strip()[:300] or None
    card.is_active = body.isActive
    card.sort_order = body.sortOrder
    await db.commit()
    await db.refresh(card)
    return _card_dict(card)


@router.delete("/admin/{card_id}")
async def admin_delete_card(
    card_id: int,
    admin=Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    card = await db.get(DepositCard, card_id)
    if card is None:
        raise HTTPException(404, "کارت یافت نشد")
    await db.delete(card)
    await db.commit()
    return {"ok": True}