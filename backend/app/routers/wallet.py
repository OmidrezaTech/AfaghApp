"""کیف پول همه نقش‌ها: شارژ (کارت‌به‌کارت + رسید → تایید ادمین)، پرداخت سفارش از کیف پول،
تاریخچه تراکنش‌ها، کیف پول اپراتور/موسسه و درخواست تسویه به شبا."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user, require_permission
from app.database import get_db
from app.models.order import Order, OrderStatus
from app.models.payment import Settlement, Transaction, WalletCharge
from app.models.user import User, UserRole
from app.services import notify, wallet
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/wallet", tags=["wallet"])


def _tx_dict(t: Transaction, **extra) -> dict:
    d = {
        "id": t.id,
        "kind": t.kind,
        "amount": t.amount,
        "description": t.description,
        "orderId": t.order_id,
        "createdAt": t.created_at.isoformat() if t.created_at else None,
    }
    d.update(extra)
    return d


async def _wallet_payload(db: AsyncSession, user: User) -> dict:
    """پیلود کیف پول برای هر نقش."""
    is_earner = user.role in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER)
    if is_earner:
        balance = await wallet.wallet_balance(db, user.id)
        pending_settlement = await db.scalar(
            select(Settlement).where(Settlement.user_id == user.id, Settlement.status == "pending")
        )
        kinds = None  # همه
    else:
        balance = await wallet.customer_balance(db, user.id)
        pending_settlement = None
        kinds = ["wallet_charge", "wallet_payment", "wallet_refund"]

    q = select(Transaction).where(Transaction.user_id == user.id)
    if kinds:
        q = q.where(Transaction.kind.in_(kinds))
    rows = (
        (await db.execute(q.order_by(Transaction.id.desc()).limit(100))).scalars().all()
    )
    return {
        "role": user.role.value,
        "balance": balance,
        "sheba": user.sheba,
        "hasPendingSettlement": pending_settlement is not None,
        "pendingSettlementAmount": pending_settlement.amount if pending_settlement else 0,
        "transactions": [_tx_dict(t) for t in rows],
    }


@router.get("")
async def my_wallet(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _wallet_payload(db, user)


# ---------- شارژ کیف پول (کارت‌به‌کارت + رسید → تایید ادمین) ----------


@router.post("/charges")
async def request_charge(
    amount: int = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if amount <= 0:
        raise HTTPException(400, "مبلغ نامعتبر است")
    url = await save_upload(file, subdir=f"charges/{user.id}")
    ch = WalletCharge(user_id=user.id, amount=amount, receipt_file=url, status="pending")
    db.add(ch)
    await db.commit()
    await db.refresh(ch)
    await notify.emit_to_staff(
        "wallet:charge-new", {"chargeId": ch.id, "userId": user.id, "amount": amount}
    )
    return {"ok": True, "chargeId": ch.id, "status": ch.status}


@router.get("/charges")
async def my_charges(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        (
            await db.execute(
                select(WalletCharge)
                .where(WalletCharge.user_id == user.id)
                .order_by(WalletCharge.id.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": c.id,
            "amount": c.amount,
            "declaredAmount": c.original_amount or c.amount,
            "amountEdited": bool(c.original_amount and c.original_amount != c.amount),
            "receiptUrl": c.receipt_file,
            "status": c.status,
            "reviewNote": c.review_note,
            "createdAt": c.created_at.isoformat() if c.created_at else None,
        }
        for c in rows
    ]


@router.delete("/charges/{charge_id}")
async def cancel_charge(
    charge_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """ابطال درخواست شارژ توسط خود کاربر.

    فقط درخواست‌های «در انتظار بررسی» قابل ابطال‌اند؛ پس از اینکه ادمین
    تأیید یا رد کرد، دیگر قابل ابطال نیست. درخواست ابطال‌شده دیگر در صف
    پنل مالک نمی‌آید تا کاربر بتواند درخواست درست را دوباره ثبت کند.
    """
    ch = await db.get(WalletCharge, charge_id, with_for_update=True)
    if ch is None or ch.user_id != user.id:
        raise HTTPException(404, "درخواست شارژ یافت نشد")
    if ch.status != "pending":
        raise HTTPException(400, "این درخواست قبلاً بررسی شده و قابل ابطال نیست")

    ch.status = "cancelled"
    ch.review_note = "درخواست توسط کاربر ابطال شد"
    await db.commit()

    # صف پنل مالک را به‌روز می‌کنیم تا درخواست بلافاصله از آن حذف شود
    await notify.emit_to_staff("wallet:charge-cancelled", {"chargeId": ch.id})
    return {"ok": True, "status": "cancelled"}


# ---------- ادمین: بررسی شارژها ----------


def _charge_dict(c: WalletCharge, u: User | None) -> dict:
    return {
        "id": c.id,
        "userId": c.user_id,
        "userName": u.full_name if u else None,
        "userPhone": u.phone if u else None,
        "amount": c.amount,
        # مبلغ اعلامی کاربر (اگر ادمین اصلاح کرده باشد با مبلغ فعلی فرق دارد)
        "declaredAmount": c.original_amount or c.amount,
        "amountEdited": bool(c.original_amount and c.original_amount != c.amount),
        "receiptUrl": c.receipt_file,
        "createdAt": c.created_at.isoformat() if c.created_at else None,
    }


@router.get("/charges/pending")
async def pending_charges(admin: User = Depends(require_permission("finance")), db: AsyncSession = Depends(get_db)):
    rows = (
        (
            await db.execute(
                select(WalletCharge)
                .where(WalletCharge.status == "pending")
                .order_by(WalletCharge.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    # نام و شماره کاربران با یک کوئری دسته‌ای (بدون N+1)
    by_id: dict[int, User] = {}
    if rows:
        users = (
            (await db.execute(select(User).where(User.id.in_({c.user_id for c in rows}))))
            .scalars()
            .all()
        )
        by_id = {u.id: u for u in users}
    return [_charge_dict(c, by_id.get(c.user_id)) for c in rows]


class EditChargeAmount(BaseModel):
    amount: int


@router.patch("/charges/{charge_id}/amount")
async def edit_charge_amount(
    charge_id: int,
    body: EditChargeAmount,
    admin: User = Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    """اصلاح مبلغ درخواست شارژ — مبلغ اعلامی کاربر دست‌نخورده حفظ می‌شود.

    فقط در وضعیت «در انتظار بررسی» ممکن است؛ پس از تایید/رد، مبلغ نهایی است.
    """
    ch = await db.get(WalletCharge, charge_id, with_for_update=True)
    if ch is None:
        raise HTTPException(404, "درخواست شارژ یافت نشد")
    if ch.status != "pending":
        raise HTTPException(400, "این درخواست قبلاً بررسی شده است")
    if body.amount <= 0:
        raise HTTPException(400, "مبلغ نامعتبر است")

    # بار اول اصلاح: مبلغ اعلامی کاربر ثبت و از این پس تغییر نمی‌کند
    if not ch.original_amount:
        ch.original_amount = ch.amount
    ch.amount = body.amount
    ch.amount_edited_by = admin.id
    await db.commit()
    await db.refresh(ch)

    u = await db.get(User, ch.user_id)
    return {"ok": True, **_charge_dict(ch, u)}


class ReviewCharge(BaseModel):
    approve: bool
    note: str = Field(default="", max_length=500)
    # مبلغ نهایی (اختیاری) — اگر ارسال شود همان لحظه جای مبلغ قبلی می‌نشیند
    amount: int | None = None


@router.post("/charges/{charge_id}/review")
async def review_charge(
    charge_id: int,
    body: ReviewCharge,
    admin: User = Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    ch = await db.get(WalletCharge, charge_id, with_for_update=True)
    if ch is None:
        raise HTTPException(404, "درخواست شارژ یافت نشد")
    if ch.status != "pending":
        raise HTTPException(400, "این درخواست قبلاً بررسی شده است")

    # امکان اصلاح مبلغ در همان درخواست تایید (اگر مستقیم تایید کرد)
    if body.amount is not None:
        if body.amount <= 0:
            raise HTTPException(400, "مبلغ نامعتبر است")
        if not ch.original_amount:
            ch.original_amount = ch.amount
        ch.amount = body.amount
        ch.amount_edited_by = admin.id

    note = body.note.strip()
    if not body.approve and not note:
        raise HTTPException(400, "برای رد درخواست، نوشتن دلیل الزامی است")

    ch.reviewed_by = admin.id
    ch.review_note = note or None

    if body.approve:
        ch.status = "approved"
        tx = await wallet.add_transaction(
            db,
            ch.user_id,
            None,
            "wallet_charge",
            ch.amount,
            f"شارژ کیف پول (رسید #{ch.id})",
        )
        ch.transaction_id = tx.id
        await db.commit()
        await notify.emit_to_user(
            ch.user_id,
            "wallet:charge-approved",
            {"chargeId": ch.id, "amount": ch.amount, "note": ch.review_note},
        )
    else:
        ch.status = "rejected"
        await db.commit()
        await notify.emit_to_user(
            ch.user_id,
            "wallet:charge-rejected",
            {"chargeId": ch.id, "amount": ch.amount, "note": ch.review_note},
        )
    return {"ok": True, "status": ch.status, "amount": ch.amount}


# ---------- ادمین: شارژ دستی ----------


class ManualCharge(BaseModel):
    userId: int
    amount: int
    note: str = ""


@router.post("/charges/manual")
async def manual_charge(
    body: ManualCharge,
    admin: User = Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    if body.amount <= 0:
        raise HTTPException(400, "مبلغ نامعتبر است")
    target = await db.get(User, body.userId)
    if target is None:
        raise HTTPException(404, "کاربر یافت نشد")
    tx = await wallet.add_transaction(
        db, target.id, None, "wallet_charge", body.amount, body.note or "شارژ دستی توسط ادمین"
    )
    await db.commit()
    await notify.emit_to_user(target.id, "wallet:charge-approved", {"txId": tx.id})
    return {"ok": True, "txId": tx.id}


# ---------- تسویه اپراتور/موسسه ----------


class SettlementIn(BaseModel):
    amount: int


@router.post("/settlements")
async def request_settlement(
    body: SettlementIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور/موسسه")
    if not user.sheba:
        raise HTTPException(400, "ابتدا شماره شبا را در پروفایل ثبت کنید")

    balance = await wallet.wallet_balance(db, user.id)
    if body.amount <= 0 or body.amount > balance:
        raise HTTPException(400, "مبلغ بیشتر از موجودی است")

    existing = await db.scalar(
        select(Settlement).where(Settlement.user_id == user.id, Settlement.status == "pending")
    )
    if existing:
        raise HTTPException(400, "درخواست تسویه باز دارید")

    s = Settlement(user_id=user.id, amount=body.amount, sheba=user.sheba)
    db.add(s)
    await db.commit()
    await notify.emit_to_staff("settlement:new", {"settlementId": s.id, "userId": user.id})
    return {"ok": True, "settlementId": s.id}


@router.get("/settlements")
async def my_settlements(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        (
            await db.execute(
                select(Settlement)
                .where(Settlement.user_id == user.id)
                .order_by(Settlement.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": s.id,
            "amount": s.amount,
            "sheba": s.sheba,
            "status": s.status,
            "createdAt": s.created_at.isoformat() if s.created_at else None,
        }
        for s in rows
    ]


# ---------- ادمین: تسویه‌ها ----------


@router.get("/settlements/pending")
async def pending_settlements(admin: User = Depends(require_permission("finance")), db: AsyncSession = Depends(get_db)):
    rows = (
        (
            await db.execute(
                select(Settlement).where(Settlement.status == "pending").order_by(Settlement.id)
            )
        )
        .scalars()
        .all()
    )
    out = []
    for s in rows:
        u = await db.get(User, s.user_id)
        out.append(
            {
                "id": s.id,
                "userId": s.user_id,
                "userName": u.full_name if u else None,
                "amount": s.amount,
                "sheba": s.sheba,
                "status": s.status,
                "createdAt": s.created_at.isoformat() if s.created_at else None,
            }
        )
    return out


class ReviewSettlement(BaseModel):
    approve: bool
    note: str = ""


@router.post("/settlements/{settlement_id}/review")
async def review_settlement(
    settlement_id: int,
    body: ReviewSettlement,
    admin: User = Depends(require_permission("finance")),
    db: AsyncSession = Depends(get_db),
):
    s = await db.get(Settlement, settlement_id, with_for_update=True)
    if s is None:
        raise HTTPException(404, "درخواست یافت نشد")
    if s.status != "pending":
        raise HTTPException(400, "قبلاً بررسی شده")

    if body.approve:
        await db.get(User, s.user_id, with_for_update=True)
        balance = await wallet.wallet_balance(db, s.user_id)
        if s.amount > balance:
            raise HTTPException(400, "موجودی کافی نیست")
        s.status = "paid"
        await wallet.add_transaction(
            db, s.user_id, None, "settlement", s.amount, "تسویه با شبا " + s.sheba
        )
        await db.commit()
        await notify.emit_to_user(s.user_id, "settlement:paid", {"settlementId": s.id})
    else:
        s.status = "rejected"
        await db.commit()
        await notify.emit_to_user(s.user_id, "settlement:rejected", {"settlementId": s.id})
    return {"ok": True, "status": s.status}
