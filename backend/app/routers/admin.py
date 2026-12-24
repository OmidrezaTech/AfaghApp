"""پنل ادمین: آمار، تایید کاربران، نظارت چت‌ها، تنظیمات."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone

# Offset ثابت ایران (+03:30) برای مرز روزِ فیلتر تاریخ
TEHRAN_TZ = timezone(timedelta(hours=3, minutes=30))

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import (
    ALL_PERMISSION_KEYS,
    ROLE_LABELS,
    normalize_permissions,
    permission_catalog,
)
from app.core.security import PERMISSION_LABELS, require_permission, staff_permissions
from app.database import get_db
from app.models.chat import Conversation, Message
from app.models.documents import OperatorDocument
from app.models.order import Order, OrderStatus
from app.models.payment import (
    Invoice,
    PaymentReceipt,
    Settlement,
    Transaction,
    WalletCharge,
)
from app.models.support import (
    Complaint,
    ComplaintItemVerdict,
    ComplaintStatus,
    Dispute,
    SupportConversation,
    SupportMessage,
)
from app.models.user import AccountStatus, Institute, User, UserRole
from app.services import notify, wallet
from app.services.wallet import customer_balance, wallet_balance

# برچسب فارسی نوع مدرک اپراتور (برای نمایش در پنل مدیریت)
DOC_TYPE_FA: dict[str, str] = {
    "ownership_lease": "اجاره‌نامه",
    "ownership_deed": "سند مالکیت",
    "national_card": "تصویر کارت ملی",
    "technical_cert": "مدرک فنی",
    "work_history": "سابقه کار",
    "other": "سایر",
}

logger = logging.getLogger("afagh.admin")

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/dashboard")
async def dashboard(admin: User = Depends(require_permission("dashboard")), db: AsyncSession = Depends(get_db)):
    async def count(model, *conds):
        q = select(func.count()).select_from(model)
        for c in conds:
            q = q.where(c)
        return (await db.execute(q)).scalar_one()

    total_users = await count(User)
    customers = await count(User, User.role == UserRole.CUSTOMER)
    operators = await count(User, User.role == UserRole.OPERATOR)
    online_operators = await count(
        User,
        User.role.in_([UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER]),
        User.status == AccountStatus.ACTIVE,
        User.is_online == True,  # noqa: E712
    )
    active_operators = await count(
        User,
        User.role.in_([UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER]),
        User.status == AccountStatus.ACTIVE,
    )
    institutes = await count(Institute)
    active_orders = await count(Order, Order.status.in_(
        [OrderStatus.CREATED, OrderStatus.ACCEPTED, OrderStatus.INVOICED,
         OrderStatus.PAID, OrderStatus.IN_PROGRESS, OrderStatus.DELIVERED, OrderStatus.DISPUTED]
    ))
    completed = await count(Order, Order.status == OrderStatus.COMPLETED)

    escrow_sum = await db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(Transaction.kind == "escrow")
    )
    commission_sum = await db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(Transaction.kind == "commission")
    )
    pending_settlements = await db.scalar(
        select(func.coalesce(func.sum(Settlement.amount), 0)).where(Settlement.status == "pending")
    )
    open_tickets = await count(SupportConversation, SupportConversation.status == "open")
    open_complaints = await count(Complaint, Complaint.status != ComplaintStatus.RESOLVED)
    pending_receipts = await count(PaymentReceipt, PaymentReceipt.status == "pending")
    pending_charges = await count(WalletCharge, WalletCharge.status == "pending")

    return {
        "users": {
            "total": total_users,
            "customers": customers,
            "operators": operators,
            "institutes": institutes,
            "onlineOperators": online_operators,
            "activeOperators": active_operators,
        },
        "orders": {"active": active_orders, "completed": completed},
        "money": {
            "escrow": int(escrow_sum or 0),
            "commission": int(commission_sum or 0),
            "pendingSettlements": int(pending_settlements or 0),
        },
        "alerts": {
            "openTickets": open_tickets,
            "openComplaints": open_complaints,
            "pendingReceipts": pending_receipts,
            "pendingCharges": pending_charges,
        },
    }


@router.get("/users")
async def list_users(
    role: str | None = None,
    search: str | None = None,
    status: str | None = None,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """لیست کاربران با جست‌وجو (نام/موبایل) و فیلتر نقش/وضعیت + تاریخ عضویت."""
    q = select(User).order_by(User.id.desc())
    if role:
        try:
            q = q.where(User.role == UserRole(role))
        except ValueError:
            raise HTTPException(400, "نقش نامعتبر")
    if status:
        try:
            q = q.where(User.status == AccountStatus(status))
        except ValueError:
            raise HTTPException(400, "وضعیت نامعتبر")
    if search and search.strip():
        term = f"%{search.strip()}%"
        q = q.where((User.full_name.ilike(term)) | (User.phone.ilike(term)))
    rows = (await db.execute(q.limit(500))).scalars().all()
    return [
        {
            "id": u.id,
            "phone": u.phone,
            "fullName": u.full_name,
            "role": u.role.value,
            "status": u.status.value,
            "isOnline": u.is_online,
            "avgRating": round(u.avg_rating or 0, 2),
            "ratingCount": u.rating_count,
            "nationalCardFile": u.national_card_file,
            "sheba": u.sheba,
            "instituteId": u.institute_id,
            "createdAt": u.created_at.isoformat() if u.created_at else None,
            "lastSeenAt": u.updated_at.isoformat() if u.updated_at else None,
        }
        for u in rows
    ]


async def _user_detail_dict(u: User, db: AsyncSession) -> dict:
    """جزئیات کامل کاربر + تاریخچه فعالیت + موجودی کیف پول."""
    orders_q = select(Order).where(
        (Order.customer_id == u.id) | (Order.operator_id == u.id)
    )
    orders = (await db.execute(orders_q.order_by(Order.id.desc()).limit(50))).scalars().all()
    txs = (
        (
            await db.execute(
                select(Transaction)
                .where(Transaction.user_id == u.id)
                .order_by(Transaction.id.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    tickets = (
        (
            await db.execute(
                select(SupportConversation)
                .where(SupportConversation.user_id == u.id)
                .order_by(SupportConversation.id.desc())
                .limit(10)
            )
        )
        .scalars()
        .all()
    )
    charges = (
        (
            await db.execute(
                select(WalletCharge)
                .where(WalletCharge.user_id == u.id)
                .order_by(WalletCharge.id.desc())
                .limit(20)
            )
        )
        .scalars()
        .all()
    )
    balance = (
        await wallet_balance(db, u.id)
        if u.role in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER)
        else await customer_balance(db, u.id)
    )
    institute = await db.get(Institute, u.institute_id) if u.institute_id else None

    return {
        "id": u.id,
        "phone": u.phone,
        "fullName": u.full_name,
        "role": u.role.value,
        "status": u.status.value,
        "isOnline": u.is_online,
        "avgRating": round(u.avg_rating or 0, 2),
        "ratingCount": u.rating_count,
        "nationalId": u.national_id,
        "email": u.email,
        "birthDate": u.birth_date,
        "address": u.address,
        "postalCode": u.postal_code,
        "nationalCardFile": u.national_card_file,
        "sheba": u.sheba,
        "avatarFile": u.avatar_file,
        "instituteId": u.institute_id,
        "instituteName": institute.name if institute else None,
        "createdAt": u.created_at.isoformat() if u.created_at else None,
        "updatedAt": u.updated_at.isoformat() if u.updated_at else None,
        "walletBalance": balance,
        "activity": {
            "orders": [
                {
                    "id": o.id,
                    "title": o.title,
                    "status": o.status.value,
                    "amount": o.amount,
                    "role": (
                        "customer"
                        if o.customer_id == u.id
                        else ("operator" if o.operator_id == u.id else None)
                    ),
                    "createdAt": o.created_at.isoformat() if o.created_at else None,
                }
                for o in orders
            ],
            "transactions": [
                {
                    "id": t.id,
                    "kind": t.kind,
                    "amount": t.amount,
                    "description": t.description,
                    "createdAt": t.created_at.isoformat() if t.created_at else None,
                }
                for t in txs
            ],
            "supportChats": [
                {
                    "id": tk.id,
                    "status": tk.status,
                    "createdAt": tk.created_at.isoformat() if tk.created_at else None,
                }
                for tk in tickets
            ],
            "walletCharges": [
                {
                    "id": c.id,
                    "amount": c.amount,
                    "status": c.status,
                    "createdAt": c.created_at.isoformat() if c.created_at else None,
                }
                for c in charges
            ],
        },
    }


@router.get("/users/{user_id}")
async def user_detail(
    user_id: int,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    u = await db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "کاربر یافت نشد")
    return await _user_detail_dict(u, db)


class EditUser(BaseModel):
    fullName: str | None = None
    phone: str | None = None
    email: str | None = None
    nationalId: str | None = None
    address: str | None = None
    postalCode: str | None = None
    sheba: str | None = None
    role: str | None = None


async def _guard_owner_only(actor: User, target: User, action: str) -> None:
    """کارمند نباید بتواند به حساب هم‌تیمی یا مالک دست ببرد.

    بدون این محافظ، کارمندی که دسترسی «کاربران» دارد می‌توانست از مسیر
    ویرایش کاربر، نقش خودش (یا نقش دیگری) را به مالک تغییر دهد و اختیارهای
    نامحدود بگیرد. تغییر نقش و دسترسی‌ها فقط کارِ مالک است.
    """
    if actor.role == UserRole.ADMIN:
        return
    if target.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(403, "ویرایش حساب‌های کارمند و مالک فقط برای مالک سیستم است")
    if action == "delete" and target.id == actor.id:
        raise HTTPException(400, "نمی‌توانید حساب خودتان را حذف کنید")


@router.get("/users/{user_id}/documents")
async def user_documents(
    user_id: int,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """مدارک ثبت‌نام اپراتور — فقط خواندنی، برای بررسی در پنل مدیریت."""
    u = await db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "کاربر یافت نشد")

    rows = (
        (
            await db.execute(
                select(OperatorDocument)
                .where(OperatorDocument.user_id == user_id)
                .order_by(OperatorDocument.id)
            )
        )
        .scalars()
        .all()
    )
    docs = [
        {
            "id": d.id,
            "docType": d.doc_type,
            "label": DOC_TYPE_FA.get(d.doc_type, d.doc_type),
            "fileUrl": d.file_url,
            "fileName": d.file_name,
            "note": d.note,
            "createdAt": d.created_at.isoformat() if d.created_at else None,
        }
        for d in rows
    ]
    # کارت ملی که هنگام ثبت‌نام روی خود کاربر ذخیره می‌شود
    national_card = None
    if u.national_card_file:
        national_card = {
            "id": None,
            "docType": "national_card",
            "label": "تصویر کارت ملی",
            "fileUrl": u.national_card_file,
            "fileName": "",
            "note": "",
            "createdAt": None,
        }
    if national_card:
        docs.insert(0, national_card)

    return {
        "user": {
            "id": u.id,
            "fullName": u.full_name,
            "phone": u.phone,
            "role": u.role.value,
        },
        "documents": docs,
    }


@router.patch("/users/{user_id}")
async def edit_user(
    user_id: int,
    body: EditUser,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """ویرایش اطلاعات کاربر توسط ادمین."""
    u = await db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "کاربر یافت نشد")
    await _guard_owner_only(admin, u, "edit")

    if body.phone and body.phone.strip() and body.phone.strip() != u.phone:
        from app.routers.auth import normalize_phone

        new_phone = normalize_phone(body.phone)
        dup = await db.scalar(select(User).where(User.phone == new_phone, User.id != u.id))
        if dup:
            raise HTTPException(400, "این شماره قبلاً ثبت شده است")
        u.phone = new_phone
    if body.fullName is not None:
        u.full_name = body.fullName.strip()
    if body.email is not None:
        u.email = body.email.strip() or None
    if body.nationalId is not None:
        nid = body.nationalId.strip() or None
        if nid and (len(nid) != 10 or not nid.isdigit()):
            raise HTTPException(400, "کد ملی باید ۱۰ رقم باشد")
        if nid:
            dup = await db.scalar(select(User).where(User.national_id == nid, User.id != u.id))
            if dup:
                raise HTTPException(400, "یک حساب دیگر این کد ملی را دارد")
        u.national_id = nid
    if body.address is not None:
        u.address = body.address.strip()
    if body.postalCode is not None:
        u.postal_code = body.postalCode.strip()
    if body.sheba is not None:
        s = body.sheba.replace(" ", "").replace("-", "").upper()
        if s and (len(s) != 26 or not s.startswith("IR")):
            raise HTTPException(400, "شماره شبا معتبر نیست")
        u.sheba = s or None
    if body.role and body.role.strip():
        # تغییر نقش یعنی اعطای اختیار؛ فقط مالک می‌تواند آن را انجام دهد
        if admin.role != UserRole.ADMIN:
            raise HTTPException(403, "تغییر نقش کاربران فقط برای مالک سیستم است")
        try:
            new_role = UserRole(body.role)
        except ValueError:
            raise HTTPException(400, "نقش نامعتبر")
        if u.id == admin.id and new_role != UserRole.ADMIN:
            raise HTTPException(400, "نمی‌توانید نقش خودتان را تغییر دهید")
        if u.role == UserRole.ADMIN and new_role != UserRole.ADMIN:
            admins = await db.scalar(
                select(func.count()).select_from(User).where(User.role == UserRole.ADMIN)
            )
            if admins and admins <= 1:
                raise HTTPException(400, "حداقل یک ادمین باید باقی بماند")
        u.role = new_role

    await db.commit()
    return {"ok": True}


class CreateUser(BaseModel):
    phone: str
    fullName: str
    role: str = "operator"  # customer | operator | institute_manager
    nationalId: str | None = None
    sheba: str | None = None


@router.post("/users")
async def create_user(
    body: CreateUser,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """ایجاد دستی کاربر (اپراتور، مدیر مؤسسه یا مشتری) توسط ادمین."""
    if body.role not in ("customer", "operator", "institute_manager"):
        raise HTTPException(400, "نقش کاربر باید مشتری، اپراتور یا مدیر مؤسسه باشد")
    from app.routers.auth import normalize_phone

    phone = normalize_phone(body.phone)
    dup = await db.scalar(select(User).where(User.phone == phone))
    if dup:
        raise HTTPException(400, "این شماره موبایل قبلاً ثبت شده است")

    user = User(
        phone=phone,
        full_name=body.fullName.strip() or "کاربر",
        role=UserRole(body.role),
        status=AccountStatus.ACTIVE,
    )
    if body.nationalId and body.nationalId.strip():
        nid = body.nationalId.strip()
        if len(nid) != 10 or not nid.isdigit():
            raise HTTPException(400, "کد ملی باید ۱۰ رقم باشد")
        dup_nid = await db.scalar(select(User).where(User.national_id == nid))
        if dup_nid:
            raise HTTPException(400, "یک حساب دیگر این کد ملی را دارد")
        user.national_id = nid

    if body.sheba and body.sheba.strip():
        s = body.sheba.replace(" ", "").replace("-", "").upper()
        if len(s) != 26 or not s.startswith("IR"):
            raise HTTPException(400, "شماره شبا معتبر نیست")
        user.sheba = s

    db.add(user)
    await db.commit()
    await db.refresh(user)

    logger.info("👤 حساب کاربر جدید ساخته شد: %s (%s - نقش: %s) توسط %s", user.full_name, phone, user.role.value, admin.full_name)
    return {"ok": True, "userId": user.id, "phone": user.phone, "role": user.role.value}


class SetUserStatus(BaseModel):
    status: str  # active | suspended | rejected


@router.post("/users/{user_id}/status")
async def set_user_status(
    user_id: int,
    body: SetUserStatus,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "کاربر یافت نشد")
    if body.status not in ("active", "suspended", "rejected", "pending"):
        raise HTTPException(400, "وضعیت نامعتبر")
    if user.id == admin.id:
        raise HTTPException(400, "نمی‌توانید وضعیت خودتان را تغییر دهید")
    await _guard_owner_only(admin, user, "edit")
    user.status = AccountStatus(body.status)
    await db.commit()
    await notify.emit_to_user(
        user.id,
        "account:status",
        {"status": user.status.value},
    )
    return {"ok": True, "status": user.status.value}


@router.delete("/users/{user_id}")
async def delete_user(
    user_id: int,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """حذف کاربر - ادمین قابل حذف نیست (به‌جای آن وضعیت را تغییر دهید)."""
    u = await db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "کاربر یافت نشد")
    if u.role == UserRole.ADMIN:
        raise HTTPException(400, "ادمین قابل حذف نیست")
    await _guard_owner_only(admin, u, "delete")
    await db.delete(u)
    await db.commit()
    return {"ok": True}


# ---------- حساب‌های کارمندی ----------


STAFF_ROLES = {"support", "admin"}


def _normalize_permissions(perms: dict | None) -> dict:
    """فقط کلیدهای مجاز کاتالوگ؛ کلیدهای قدیمی مهاجرت داده می‌شوند."""
    return normalize_permissions(perms)


def _guard_no_escalation(
    perms: dict, actor: User, target: User | None = None
) -> None:
    """کارمند فقط می‌تواند دسترسی‌هایی را بدهد که خودش دارد.

    این تنها قاعده‌ای است که جلوی «کارمند با دسترسی کارمندان، خودش را مالک
    می‌کند» را می‌گیرد. مالک سیستم از این قاعده مستثنی است.
    """
    if actor.role == UserRole.ADMIN:
        return
    if target is not None and target.id == actor.id:
        raise HTTPException(403, "نمی‌توانید دسترسی‌های خودتان را تغییر دهید")
    own = staff_permissions(actor)
    extra = sorted(k for k, v in perms.items() if v and not own.get(k))
    if extra:
        raise HTTPException(
            403,
            "نمی‌توانید دسترسی‌ای را بدهید که خودتان ندارید: "
            + "، ".join(ROLE_LABELS.get(e, PERMISSION_LABELS.get(e, e)) for e in extra),
        )


def _staff_permissions(user: User) -> dict:
    """دسترسی‌های ذخیره‌شده با مهاجرت کلیدهای قدیمی."""
    try:
        raw = json.loads(user.permissions_json or "{}")
    except Exception:  # noqa
        raw = {}
    return normalize_permissions(raw)


def _staff_row(u: User, db: AsyncSession | None = None) -> dict:
    """یک سطر فهرست/جزئیات کارمند."""
    perms = _staff_permissions(u) if u.role == UserRole.SUPPORT else None
    return {
        "id": u.id,
        "phone": u.phone,
        "fullName": u.full_name,
        "role": u.role.value,
        "roleLabel": ROLE_LABELS.get(u.role.value, u.role.value),
        "status": u.status.value,
        "email": u.email,
        "isOnline": u.is_online,
        "createdAt": u.created_at.isoformat() if u.created_at else None,
        "updatedAt": u.updated_at.isoformat() if u.updated_at else None,
        "permissions": perms,
        # مالک همیشه همه دسترسی‌ها را دارد؛ برای UI یکدست شده
        "effectivePermissions": (
            {k: True for k in ALL_PERMISSION_KEYS}
            if u.role == UserRole.ADMIN
            else {k: bool((perms or {}).get(k, False)) for k in ALL_PERMISSION_KEYS}
        ),
        "permissionCount": (
            len(ALL_PERMISSION_KEYS) if u.role == UserRole.ADMIN else sum(1 for v in (perms or {}).values() if v)
        ),
    }


@router.get("/staff/permissions-catalog")
async def staff_permissions_catalog(
    admin: User = Depends(require_permission("staff")),
):
    """فهرست دسترسی‌ها با گروه‌بندی — منبع مشترک جدول انتخاب دسترسی."""
    return permission_catalog()


class CreateStaff(BaseModel):
    phone: str
    fullName: str
    role: str = "support"  # support (کارمند) | admin (مالک)
    permissions: dict | None = None


@router.post("/staff")
async def create_staff(
    body: CreateStaff,
    admin: User = Depends(require_permission("staff")),
    db: AsyncSession = Depends(get_db),
):
    """ایجاد حساب کارمند.

    ساخت حساب «مالک» و اعطای دسترسی‌هایی که خودِ کارمند ندارد فقط برای
    مالک سیستم ممکن است تا کارمند نتواند اختیار خودش را بالا ببرد.
    """
    if body.role not in STAFF_ROLES:
        raise HTTPException(400, "نقش باید «کارمند» یا «مالک» باشد")

    if body.role == "admin" and admin.role != UserRole.ADMIN:
        raise HTTPException(403, "ساخت حساب مالک فقط برای مالک فعلی سیستم است")

    perms = _normalize_permissions(body.permissions)
    if admin.role != UserRole.ADMIN:
        _guard_no_escalation(perms, admin)

    from app.routers.auth import normalize_phone

    phone = normalize_phone(body.phone)
    existing = await db.scalar(select(User).where(User.phone == phone))
    if existing:
        raise HTTPException(400, "این شماره قبلاً ثبت شده است")

    user = User(
        phone=phone,
        full_name=body.fullName.strip() or "کارمند",
        role=UserRole(body.role),
        status=AccountStatus.ACTIVE,
    )
    if body.role == "support":
        user.permissions_json = json.dumps(perms, ensure_ascii=False)

    db.add(user)
    await db.commit()
    await db.refresh(user)

    logger.info(
        "👤 حساب کارمندی ساخته شد: %s (%s) توسط %s", user.full_name, phone, admin.full_name
    )
    return {"ok": True, "userId": user.id, "phone": user.phone, "role": user.role.value}


@router.get("/staff")
async def list_staff(
    admin: User = Depends(require_permission("staff")),
    db: AsyncSession = Depends(get_db),
):
    """فهرست کارمندان و مالکان."""
    rows = (
        (
            await db.execute(
                select(User)
                .where(User.role.in_([UserRole.ADMIN, UserRole.SUPPORT]))
                .order_by(User.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_staff_row(u) for u in rows]


@router.get("/staff/{user_id}")
async def staff_detail(
    user_id: int,
    admin: User = Depends(require_permission("staff")),
    db: AsyncSession = Depends(get_db),
):
    """جزئیات یک کارمند: پروفایل، دسترسی‌ها و آمار فعالیت."""
    u = await db.get(User, user_id)
    if u is None or u.role not in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(404, "کارمند یافت نشد")

    row = _staff_row(u)

    # آمار فعالیت: فقط شمارش روی ستون‌های موجود — بدون N+1
    answered = await db.scalar(
        select(func.count())
        .select_from(SupportMessage)
        .where(SupportMessage.sender_id == u.id, SupportMessage.sender_role == "staff")
    )
    resolved = await db.scalar(
        select(func.count()).select_from(Complaint).where(Complaint.resolved_by == u.id)
    )
    decided = await db.scalar(
        select(func.count()).select_from(Dispute).where(Dispute.decided_by == u.id)
    )
    row["stats"] = {
        "messagesSent": int(answered or 0),
        "complaintsResolved": int(resolved or 0),
        "disputesDecided": int(decided or 0),
        "permissions": row["permissionCount"],
        "totalPossible": len(ALL_PERMISSION_KEYS),
    }
    return row


class EditStaff(BaseModel):
    fullName: str | None = None
    phone: str | None = None
    role: str | None = None
    status: str | None = None


@router.patch("/staff/{user_id}")
async def edit_staff(
    user_id: int,
    body: EditStaff,
    admin: User = Depends(require_permission("staff")),
    db: AsyncSession = Depends(get_db),
):
    """ویرایش حساب کارمند: نام، شماره، نقش یا وضعیت."""
    u = await db.get(User, user_id)
    if u is None or u.role not in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(404, "کارمند یافت نشد")

    is_owner = admin.role == UserRole.ADMIN
    if u.id == admin.id and (body.role or body.status):
        raise HTTPException(400, "نمی‌توانید نقش یا وضعیت حساب خودتان را تغییر دهید")

    # ارتقا/تنزل نقش یعنی تغییر سطح اختیار ⇒ فقط مالک
    if body.role and body.role.strip() and body.role.strip() != u.role.value:
        if not is_owner:
            raise HTTPException(403, "تغییر نقش کارمندان فقط برای مالک سیستم است")
        if body.role not in STAFF_ROLES:
            raise HTTPException(400, "نقش باید «کارمند» یا «مالک» باشد")
        new_role = UserRole(body.role)
        if new_role == UserRole.ADMIN:
            # نباید آخرین مالک فعال را تنزل داد
            if u.role == UserRole.ADMIN:
                admins = await db.scalar(
                    select(func.count())
                    .select_from(User)
                    .where(
                        User.role == UserRole.ADMIN,
                        User.status == AccountStatus.ACTIVE,
                        User.id != u.id,
                    )
                )
                if not admins:
                    raise HTTPException(400, "حداقل یک مالک فعال باید باقی بماند")
        u.role = new_role
        if new_role == UserRole.ADMIN:
            u.permissions_json = "{}"

    if body.phone and body.phone.strip() and body.phone.strip() != u.phone:
        from app.routers.auth import normalize_phone

        new_phone = normalize_phone(body.phone)
        dup = await db.scalar(select(User).where(User.phone == new_phone, User.id != u.id))
        if dup:
            raise HTTPException(400, "این شماره قبلاً ثبت شده است")
        u.phone = new_phone

    if body.fullName is not None and body.fullName.strip():
        u.full_name = body.fullName.strip()

    if body.status and body.status.strip():
        status = body.status.strip()
        if status not in ("active", "suspended"):
            raise HTTPException(400, "وضعیت کارمند باید فعال یا تعلیق باشد")
        if u.role == UserRole.ADMIN:
            admins = await db.scalar(
                select(func.count())
                .select_from(User)
                .where(
                    User.role == UserRole.ADMIN,
                    User.status == AccountStatus.ACTIVE,
                    User.id != u.id,
                )
            )
            if status != "active" and not admins:
                raise HTTPException(400, "حداقل یک مالک فعال باید باقی بماند")
        u.status = AccountStatus(status)

    # تعلیق کارمند باید فوراً در نشست جاری هم اعمال شود.
    # این کار پیش از commit انجام می‌شود؛ commit ویژگی‌های شیء را منقضی
    # می‌کند و دسترسی به آن‌ها بعد از آن نیاز به بارگذاری دوباره دارد.
    if body.status and body.status.strip() != "active":
        u.is_online = False

    await db.commit()
    await db.refresh(u)

    return {"ok": True, "staff": _staff_row(u)}


@router.delete("/staff/{user_id}")
async def delete_staff(
    user_id: int,
    admin: User = Depends(require_permission("staff")),
    db: AsyncSession = Depends(get_db),
):
    """حذف حساب کارمند — حساب خودتان و آخرین مالک قابل حذف نیست."""
    u = await db.get(User, user_id)
    if u is None or u.role not in (UserRole.ADMIN, UserRole.SUPPORT):
        raise HTTPException(404, "کارمند یافت نشد")
    if u.id == admin.id:
        raise HTTPException(400, "نمی‌توانید حساب خودتان را حذف کنید")
    if admin.role != UserRole.ADMIN and u.role == UserRole.ADMIN:
        raise HTTPException(403, "حذف حساب مالک فقط برای مالک سیستم است")

    if u.role == UserRole.ADMIN:
        admins = await db.scalar(
            select(func.count())
            .select_from(User)
            .where(User.role == UserRole.ADMIN, User.id != u.id)
        )
        if not admins:
            raise HTTPException(400, "حداقل یک مالک باید باقی بماند")

    # ارجاع‌های تاریخی (گفتگو/شکایات/داوری) نباید حذف شوند؛ حساب مالک را
    # فقط تعلیق می‌کنیم تا سابقهٔ مالی و تصمیم‌های داوری دست‌نخورده بماند.
    if u.role == UserRole.ADMIN:
        u.status = AccountStatus.SUSPENDED
        u.is_online = False
        await db.commit()
        return {
            "ok": True,
            "softDeleted": True,
            "message": "حساب مالک تعلیق شد؛ سابقهٔ مالی و داوری برای حفظ ارجاع حذف نشد",
        }

    # نام را پیش از حذف می‌خوانیم؛ بعد از commit شیء منقضی می‌شود
    name = u.full_name
    await db.delete(u)
    await db.commit()
    logger.info("🗑️ حساب کارمند حذف شد: %s توسط %s", name, admin.full_name)
    return {"ok": True, "softDeleted": False}


class SetPermissions(BaseModel):
    permissions: dict


@router.post("/staff/{user_id}/permissions")
async def set_staff_permissions(
    user_id: int,
    body: SetPermissions,
    admin: User = Depends(require_permission("staff")),
    db: AsyncSession = Depends(get_db),
):
    """تعیین دسترسی‌های یک کارمند.

    کارمند نمی‌تواند دسترسی‌ای را بدهد که خودش ندارد؛ در نتیجه هیچ کارمندی
    نمی‌تواند از این مسیر اختیار خودش را بالا ببرد.
    """
    u = await db.get(User, user_id)
    if u is None or u.role != UserRole.SUPPORT:
        raise HTTPException(404, "کارمند یافت نشد")

    perms = _normalize_permissions(body.permissions)
    if admin.role != UserRole.ADMIN:
        _guard_no_escalation(perms, admin, target=u)

    u.permissions_json = json.dumps(perms, ensure_ascii=False)
    await db.commit()
    return {"ok": True, "permissions": _staff_permissions(u)}


@router.get("/institutes")
async def list_institutes(admin: User = Depends(require_permission("institutes")), db: AsyncSession = Depends(get_db)):
    """لیست موسسات برای تایید/رد — بهینه: مدیران و تعداد اعضا با ۲ کوئری (بدون N+1)."""
    rows = (await db.execute(select(Institute).order_by(Institute.id.desc()))).scalars().all()
    if not rows:
        return []

    # مدیران همه موسسات در یک کوئری
    manager_ids = {i.manager_id for i in rows if i.manager_id}
    managers_map: dict[int, User] = {}
    if manager_ids:
        managers_map = {
            u.id: u
            for u in (
                (await db.execute(select(User).where(User.id.in_(manager_ids)))).scalars().all()
            )
        }

    # تعداد اعضای همه موسسات در یک کوئری
    member_rows = (
        await db.execute(
            select(User.institute_id, func.count())
            .where(User.institute_id.isnot(None))
            .group_by(User.institute_id)
        )
    ).all()
    members_map: dict[int, int] = {iid: cnt for iid, cnt in member_rows}

    out = []
    import json as _json

    for i in rows:
        manager = managers_map.get(i.manager_id)
        try:
            owners = _json.loads(i.owners_json or "[]")
        except Exception:
            owners = []
        out.append(
            {
                "id": i.id,
                "name": i.name,
                "status": i.status.value,
                "managerName": manager.full_name if manager else None,
                "managerPhone": manager.phone if manager else None,
                "memberCount": members_map.get(i.id, 0),
                "foundedAt": i.founded_at,
                "owners": owners,
                "capacity": i.capacity,
                "description": i.description,
                "sheba": i.sheba,
                "ownershipDocUrl": i.ownership_doc_file,
                "licenseDocUrl": i.license_file,
                "createdAt": i.created_at.isoformat() if i.created_at else None,
            }
        )
    return out


class SetInstituteStatus(BaseModel):
    status: str  # active | rejected | suspended


class EditInstitute(BaseModel):
    """ویرایش جزئیات موسسه توسط مالک (مثلا پس از تماس با پشتیبانی)."""

    name: str | None = None
    sheba: str | None = None
    capacity: int | None = None
    description: str | None = None
    foundedAt: str | None = None
    owners: list[str] | None = None


@router.patch("/institutes/{institute_id}")
async def edit_institute(
    institute_id: int,
    body: EditInstitute,
    admin: User = Depends(require_permission("institutes")),
    db: AsyncSession = Depends(get_db),
):
    inst = await db.get(Institute, institute_id)
    if inst is None:
        raise HTTPException(404, "موسسه یافت نشد")
    import json as _json

    if body.name is not None:
        name = body.name.strip()
        if len(name) < 3:
            raise HTTPException(400, "نام موسسه کوتاه است")
        inst.name = name[:150]
    if body.sheba is not None:
        s = body.sheba.replace(" ", "").replace("-", "").upper()
        if s and (len(s) != 26 or not s.startswith("IR")):
            raise HTTPException(400, "شماره شبا معتبر نیست")
        inst.sheba = s or None
    if body.capacity is not None:
        if body.capacity < 1 or body.capacity > 500:
            raise HTTPException(400, "ظرفیت باید بین ۱ تا ۵۰۰ باشد")
        inst.capacity = body.capacity
    if body.description is not None:
        inst.description = body.description.strip()[:2000] or None
    if body.foundedAt is not None:
        inst.founded_at = body.foundedAt.strip()[:10] or None
    if body.owners is not None:
        owners = [o.strip() for o in body.owners if o.strip()]
        if not owners:
            raise HTTPException(400, "حداقل یک نام مالک وارد کنید")
        inst.owners_json = _json.dumps(owners, ensure_ascii=False)
    await db.commit()
    return {"ok": True}


@router.get("/users/{user_id}/stats")
async def user_stats(
    user_id: int,
    admin: User = Depends(require_permission("users")),
    db: AsyncSession = Depends(get_db),
):
    """نمودار عملکرد اپراتور برای مالک: تاریخچه کارها، مهارت‌ها و روند ۶ ماه."""
    u = await db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "کاربر یافت نشد")
    from app.routers.users import operator_stats

    return await operator_stats(db, u)


@router.post("/institutes/{institute_id}/status")
async def set_institute_status(
    institute_id: int,
    body: SetInstituteStatus,
    admin: User = Depends(require_permission("institutes")),
    db: AsyncSession = Depends(get_db),
):
    inst = await db.get(Institute, institute_id)
    if inst is None:
        raise HTTPException(404, "موسسه یافت نشد")
    if body.status not in ("active", "rejected", "suspended", "pending"):
        raise HTTPException(400, "وضعیت نامعتبر")
    inst.status = AccountStatus(body.status)
    # تایید موسسه = تایید مدیر هم (مدارکش با موسسه بررسی شده)
    if body.status == "active":
        manager = await db.get(User, inst.manager_id)
        if manager and manager.status == AccountStatus.PENDING:
            manager.status = AccountStatus.ACTIVE
    await db.commit()
    return {"ok": True, "status": inst.status.value}


@router.get("/orders")
async def all_orders(admin: User = Depends(require_permission("orders")), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(Order).order_by(Order.id.desc()).limit(500))).scalars().all()
    return [
        {
            "id": o.id,
            "customerId": o.customer_id,
            "operatorId": o.operator_id,
                "categoryName": o.service_type.name if o.service_type else None,
            "status": o.status.value,
            "amount": o.amount,
            "commission": o.commission,
            "rating": o.rating,
            "createdAt": o.created_at.isoformat() if o.created_at else None,
        }
        for o in rows
    ]


@router.get("/orders/{order_id}/chat")
async def read_order_chat(
    order_id: int,
    admin: User = Depends(require_permission("orders")),
    db: AsyncSession = Depends(get_db),
):
    """دسترسی فقط-خواندنی ادمین به تمام چت‌ها."""
    conv = await db.scalar(select(Conversation).where(Conversation.order_id == order_id))
    if conv is None:
        return []
    rows = (
        (
            await db.execute(select(Message).where(Message.conversation_id == conv.id).order_by(Message.id))
        )
        .scalars()
        .all()
    )
    # نام و نقش فرستنده‌ها برای نمایش دوطرفه در پنل ادمین
    sender_ids = {m.sender_id for m in rows if m.sender_id}
    senders: dict[int, User] = {}
    if sender_ids:
        senders = {
            u.id: u
            for u in (
                (await db.execute(select(User).where(User.id.in_(sender_ids)))).scalars().all()
            )
        }
    return [
        {
            "id": m.id,
            "senderId": m.sender_id,
            "senderName": senders[m.sender_id].full_name if m.sender_id in senders else None,
            "senderRole": senders[m.sender_id].role.value if m.sender_id in senders else None,
            "body": m.body,
            "title": m.title,
            "meta": m.meta,
            "fileUrl": m.file_url,
            "fileName": m.file_name,
            "kind": m.kind,
            "createdAt": m.created_at.isoformat() if m.created_at else None,
        }
        for m in rows
    ]


@router.get("/conversations")
async def list_conversations(
    q: str = "",
    date_from: str = "",
    date_to: str = "",
    admin: User = Depends(require_permission("chats")),
    db: AsyncSession = Depends(get_db),
):
    """لیست تمام گفتگوها (جدید به قدیمی) با نام طرفین + شروع/آخرین پیام.
    فیلترها: q (سرچ نام/موبایل/عنوان سفارش)، date_from/date_to (شمسی YYYY-MM-DD؛
    فرانت با Intl fa-IR-u-ca-persian تبدیل به میلادی می‌کند و اینجا ISO مقایسه می‌شود).
    بهینه: کل لیست با ~۵ کوئری ساخته می‌شود (بدون N+1)."""
    convs = (
        (await db.execute(select(Conversation).order_by(Conversation.id.desc()))).scalars().all()
    )
    if not convs:
        return []

    conv_ids = [c.id for c in convs]

    # همه کاربرانِ درگیر در یک کوئری
    user_ids = {c.customer_id for c in convs} | {c.operator_id for c in convs}
    user_ids.discard(None)
    users_map: dict[int, User] = {}
    if user_ids:
        users_map = {
            u.id: u
            for u in (
                (await db.execute(select(User).where(User.id.in_(user_ids)))).scalars().all()
            )
        }

    # آخرین پیام هر گفتگو در یک کوئری (max id به‌ازای هر conversation)
    last_ids = (
        (
            await db.execute(
                select(func.max(Message.id))
                .where(Message.conversation_id.in_(conv_ids))
                .group_by(Message.conversation_id)
            )
        )
        .scalars()
        .all()
    )
    last_map: dict[int, Message] = {}
    if last_ids:
        last_map = {
            m.conversation_id: m
            for m in (
                (await db.execute(select(Message).where(Message.id.in_(last_ids)))).scalars().all()
            )
        }

    # تعداد پیام هر گفتگو در یک کوئری
    count_rows = (
        await db.execute(
            select(Message.conversation_id, func.count())
            .where(Message.conversation_id.in_(conv_ids))
            .group_by(Message.conversation_id)
        )
    ).all()
    count_map: dict[int, int] = {cid: cnt for cid, cnt in count_rows}

    out = []
    for c in convs:
        order = c.order  # lazy="selectin" — یک کوئری برای همه سفارش‌ها
        cust = users_map.get(c.customer_id)
        op = users_map.get(c.operator_id)
        last = last_map.get(c.id)
        out.append(
            {
                "id": c.id,
                "orderId": c.order_id,
                "customerId": c.customer_id,
                "operatorId": c.operator_id,
                "orderTitle": order.title if order else None,
                "orderStatus": order.status.value if order else None,
                "customerName": cust.full_name if cust else None,
                "customerPhone": cust.phone if cust else None,
                "customerOnline": bool(cust.is_online) if cust else False,
                "operatorName": op.full_name if op else None,
                "operatorPhone": op.phone if op else None,
                "operatorOnline": bool(op.is_online) if op else False,
                "startedAt": c.created_at.isoformat() if c.created_at else None,
                "lastMessageAt": last.created_at.isoformat() if last else (c.created_at.isoformat() if c.created_at else None),
                "lastMessageBody": (last.body or ("📎 " + last.file_name if last.file_name else "")) if last else None,
                "messageCount": count_map.get(c.id, 0),
                "isClosed": c.is_closed,
            }
        )
    needle = q.strip()
    if needle:
        out = [
            c
            for c in out
            if needle in (c["customerName"] or "")
            or needle in (c["customerPhone"] or "")
            or needle in (c["operatorName"] or "")
            or needle in (c["operatorPhone"] or "")
            or needle in (c["orderTitle"] or "")
            or needle in str(c["orderId"])
        ]
    # مرز روز بر اساس ساعت ایران (+03:30) محاسبه می‌شود تا گفتگوهای «امروز» درست بیفتند
    if date_from:
        try:
            d = datetime.strptime(date_from, "%Y-%m-%d").replace(tzinfo=TEHRAN_TZ)
            out = [c for c in out if c["startedAt"] and datetime.fromisoformat(c["startedAt"]) >= d]
        except ValueError:
            pass
    if date_to:
        try:
            d = datetime.strptime(date_to, "%Y-%m-%d").replace(hour=23, minute=59, second=59, tzinfo=TEHRAN_TZ)
            out = [c for c in out if c["startedAt"] and datetime.fromisoformat(c["startedAt"]) <= d]
        except ValueError:
            pass
    return out


# ---------- بازرسی و داوری (مالک) ----------


async def _arbitration_invoice_items(
    c: Complaint, order: Order | None, db: AsyncSession
) -> list[dict]:
    """اقلام فاکتور سفارش به‌همراه رأی ثبت‌شده (اگر وجود داشته باشد).

    داور با خواندن این فهرست مشخص می‌کند کدام قلم درست انجام شده و کدام قلم
    مورد شکایت است؛ سپس برای قلم‌های مورد شکایت درصد تقسیم را تعیین می‌کند.
    """
    if order is None:
        return []
    invoices = (
        await db.scalars(
            select(Invoice)
            .where(Invoice.order_id == order.id, Invoice.status != "cancelled")
            .order_by(Invoice.id)
        )
    ).all()
    if not invoices:
        return []
    verdicts = {
        v.invoice_item_id: v
        for v in (
            await db.scalars(
                select(ComplaintItemVerdict).where(ComplaintItemVerdict.complaint_id == c.id)
            )
        ).all()
    }
    return [
        {
            "invoiceItemId": it.id,
            "title": it.title,
            "quantity": it.quantity,
            "unitPrice": it.unit_price,
            "total": it.total,
            "note": it.note,
            "verdict": verdicts[it.id].verdict if it.id in verdicts else None,
            "operatorPercent": verdicts[it.id].operator_percent if it.id in verdicts else None,
            "operatorShare": verdicts[it.id].operator_share if it.id in verdicts else None,
            "customerShare": verdicts[it.id].customer_share if it.id in verdicts else None,
            "verdictNote": verdicts[it.id].note if it.id in verdicts else None,
        }
        for inv in invoices
        for it in inv.items
    ]


async def _arbitration_payload(c: Complaint, db: AsyncSession) -> dict:
    """یک پرونده شکایت به‌همراه طرفین، سفارش، دفاعیه و رأی — برای پنل داوری."""
    order = await db.get(Order, c.order_id)
    filer = await db.get(User, c.filed_by)
    against = await db.get(User, c.against_user_id) if c.against_user_id else None
    defender = await db.get(User, c.defense_by) if c.defense_by else None
    resolver = await db.get(User, c.resolved_by) if c.resolved_by else None
    dispute = await db.scalar(select(Dispute).where(Dispute.complaint_id == c.id))
    customer = await db.get(User, order.customer_id) if order and order.customer_id else None
    operator = await db.get(User, order.operator_id) if order and order.operator_id else None

    # تعداد پیام‌های گفتگوی همین سفارش — برای نشان‌دادن حجم مدرک
    message_count = 0
    if order is not None:
        message_count = int(
            await db.scalar(
                select(func.count())
                .select_from(Message)
                .join(Conversation, Conversation.id == Message.conversation_id)
                .where(Conversation.order_id == order.id)
            )
            or 0
        )

    return {
        "id": c.id,
        "orderId": c.order_id,
        "orderTitle": order.title if order else None,
        "orderStatus": order.status.value if order else None,
        "orderAmount": order.amount if order else 0,
        "operatorAmount": order.operator_amount if order else 0,
        "commission": order.commission if order else 0,
        "reason": c.reason,
        "status": c.status.value,
        "filedById": c.filed_by,
        "filedByName": filer.full_name if filer else None,
        "filedByRole": filer.role.value if filer else None,
        "filedByPhone": filer.phone if filer else None,
        "againstUserId": c.against_user_id,
        "againstName": against.full_name if against else None,
        "againstRole": against.role.value if against else None,
        "againstPhone": against.phone if against else None,
        "customerId": customer.id if customer else None,
        "customerName": customer.full_name if customer else None,
        "customerPhone": customer.phone if customer else None,
        "operatorId": operator.id if operator else None,
        "operatorName": operator.full_name if operator else None,
        "operatorPhone": operator.phone if operator else None,
        "defenseText": c.defense_text,
        "defenseById": c.defense_by,
        "defenseByName": defender.full_name if defender else None,
        "defenseAt": c.defense_at.isoformat() if c.defense_at else None,
        "verdict": dispute.verdict if dispute else None,
        "outcome": dispute.outcome if dispute else None,
        "decidedByName": (await db.get(User, dispute.decided_by)).full_name
        if dispute and dispute.decided_by
        else None,
        "decidedAt": dispute.decided_at.isoformat() if dispute and dispute.decided_at else None,
        "resolvedByName": resolver.full_name if resolver else None,
        "messageCount": message_count,
        "invoiceItems": await _arbitration_invoice_items(c, order, db),
        "createdAt": c.created_at.isoformat() if c.created_at else None,
    }


@router.get("/arbitration")
async def arbitration_list(
    status: str = "",
    q: str = "",
    admin: User = Depends(require_permission("arbitration")),
    db: AsyncSession = Depends(get_db),
):
    """فهرست پرونده‌های شکایت برای مالک — با طرفین، دفاعیه، رأی و تعداد پیام‌ها."""
    rows = (await db.execute(select(Complaint).order_by(Complaint.id.desc()))).scalars().all()
    out = []
    for c in rows:
        d = await _arbitration_payload(c, db)
        if status and d["status"] != status:
            continue
        needle = q.strip()
        if needle:
            haystack = " ".join(
                str(x or "")
                for x in (
                    d["orderId"],
                    d["orderTitle"],
                    d["reason"],
                    d["filedByName"],
                    d["againstName"],
                    d["customerName"],
                    d["operatorName"],
                )
            )
            if needle not in haystack:
                continue
        out.append(d)
    return out


@router.get("/arbitration/{complaint_id}/messages")
async def arbitration_messages(
    complaint_id: int,
    admin: User = Depends(require_permission("arbitration")),
    db: AsyncSession = Depends(get_db),
):
    """پیام‌های گفتگوی سفارشِ شکایتی — مدرک اصلی داوری (فقط‌خواندنی)."""
    complaint = await db.get(Complaint, complaint_id)
    if complaint is None:
        raise HTTPException(404, "شکایت یافت نشد")

    conv = await db.scalar(select(Conversation).where(Conversation.order_id == complaint.order_id))
    if conv is None:
        return []
    rows = (
        (
            await db.execute(
                select(Message).where(Message.conversation_id == conv.id).order_by(Message.id)
            )
        )
        .scalars()
        .all()
    )
    sender_ids = {m.sender_id for m in rows if m.sender_id}
    senders: dict[int, User] = {}
    if sender_ids:
        senders = {
            u.id: u
            for u in (
                (await db.execute(select(User).where(User.id.in_(sender_ids)))).scalars().all()
            )
        }
    return [
        {
            "id": m.id,
            "senderId": m.sender_id,
            "senderName": senders[m.sender_id].full_name if m.sender_id in senders else None,
            "senderRole": senders[m.sender_id].role.value if m.sender_id in senders else None,
            "body": m.body,
            "title": m.title,
            "meta": m.meta,
            "fileUrl": m.file_url,
            "fileName": m.file_name,
            "kind": m.kind,
            "createdAt": m.created_at.isoformat() if m.created_at else None,
        }
        for m in rows
    ]


class ArbitrationReview(BaseModel):
    """تغییر وضعیت پرونده توسط بازرس."""

    action: str  # start | reject


# ---------------- داوری بر اساس اقلام فاکتور ----------------


class VerdictItemIn(BaseModel):
    """رأی داور روی یک قلم فاکتور."""

    invoiceItemId: int
    verdict: str = "ok"            # ok = درست انجام شده | disputed = مورد شکایت
    operatorPercent: int = 100     # سهم اپراتور از همین قلم (۰ تا ۱۰۰)
    note: str = ""


class ArbitrationDecision(BaseModel):
    verdict: str = ""              # متن رأی برای نمایش به طرفین
    note: str = ""                 # یادداشت داخلی داور
    items: list[VerdictItemIn]


@router.post("/arbitration/{complaint_id}/decision")
async def arbitration_decision(
    complaint_id: int,
    body: ArbitrationDecision,
    admin: User = Depends(require_permission("arbitration")),
    db: AsyncSession = Depends(get_db),
):
    """صدور رأی نهایی و تسویه‌ی مالی بر اساس اقلام فاکتور.

    داور برای هر قلم فاکتور تعیین می‌کند که درست انجام شده یا مورد شکایت است.
    قلم‌های «درست» کامل به اپراتور می‌رسد. برای قلم‌های «مورد شکایت»،
    درصدِ تعیین‌شده به اپراتور و باقی‌مانده به مشتری برمی‌گردد.

    پول پیش‌تر در صندوق (escrow) است؛ تسویه به‌صورت دو تراکنش انجام می‌شود.
    """
    complaint = await db.get(Complaint, complaint_id, with_for_update=True)
    if complaint is None:
        raise HTTPException(404, "شکایت یافت نشد")
    if complaint.status in (ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED):
        raise HTTPException(400, "این پرونده قبلاً بسته شده است")

    order = await db.get(Order, complaint.order_id, with_for_update=True)
    if order is None:
        raise HTTPException(404, "سفارش یافت نشد")
    if order.status != OrderStatus.DISPUTED:
        raise HTTPException(400, "این سفارش در وضعیت شکایت نیست")
    if not order.customer_id:
        raise HTTPException(400, "سفارش مشتری ندارد")

    invoices = (
        await db.scalars(
            select(Invoice)
            .where(Invoice.order_id == order.id, Invoice.status != "cancelled")
            .order_by(Invoice.id)
        )
    ).all()
    if not invoices:
        raise HTTPException(400, "فاکتوری برای این سفارش صادر نشده است")

    valid_ids = {it.id for inv in invoices for it in inv.items}
    if not body.items:
        raise HTTPException(400, "برای حداقل یک قلم فاکتور باید تعیین تکلیف شود")
    if len({i.invoiceItemId for i in body.items}) != len(body.items):
        raise HTTPException(400, "یک قلم بیش از یک‌بار ارسال شده است")

    # اقلام رأی‌نداده = پیش‌فرض «درست انجام شده» و سهم کامل اپراتور
    decisions: dict[int, VerdictItemIn] = {i.invoiceItemId: i for i in body.items}
    for item_id in decisions:
        if item_id not in valid_ids:
            raise HTTPException(400, "یکی از اقلام ارسالی متعلق به فاکتور این سفارش نیست")

    # ردیف‌های رأی قبلی پاک می‌شوند تا رأی قابل اصلاح باشد
    for old in (
        await db.scalars(
            select(ComplaintItemVerdict).where(ComplaintItemVerdict.complaint_id == complaint.id)
        )
    ).all():
        await db.delete(old)
    await db.flush()

    pct = await wallet.commission_percent_for_role(db, "operator")
    operator_total = 0
    customer_total = 0

    for it in inv.items:
        d = decisions.get(it.id)
        verdict = d.verdict if d else "ok"
        if verdict not in ("ok", "disputed"):
            raise HTTPException(400, f"رأی قلم «{it.title}» نامعتبر است")
        # قلم سالم → ۱۰۰٪ سهم اپراتور؛ قلم مورد شکایت → درصد تعیین‌شده داور
        if verdict == "ok":
            op_pct = 100
        else:
            op_pct = d.operatorPercent if d else 0
            if op_pct < 0 or op_pct > 100:
                raise HTTPException(400, f"درصد سهم اپراتور برای «{it.title}» باید بین ۰ تا ۱۰۰ باشد")

        gross = it.total
        op_share = gross * op_pct // 100
        cust_share = gross - op_share
        # کمیسیون پلتفرم فقط از سهمی گرفته می‌شود که واقعاً به اپراتور می‌رسد
        commission = op_share * pct // 100
        net_operator = op_share - commission

        operator_total += net_operator
        customer_total += cust_share

        db.add(
            ComplaintItemVerdict(
                complaint_id=complaint.id,
                invoice_item_id=it.id,
                verdict=verdict,
                operator_percent=op_pct,
                operator_share=net_operator,
                customer_share=cust_share,
                note=(d.note if d else "").strip()[:500],
            )
        )

    if customer_total > 0:
        await wallet.add_transaction(
            db, order.customer_id, order.id, "refund",
            customer_total, f"بازگشت وجه بخش مورد شکایت — سفارش #{order.id}",
        )
    if operator_total > 0:
        target = order.institute_id or order.operator_id
        await wallet.add_transaction(
            db, target, order.id, "operator_credit",
            operator_total, f"سهم اپراتور از داوری سفارش #{order.id}",
        )

    # جمع کل فاکتور تغییر نمی‌کند؛ فقط سهم هر طرف پس از داوری به‌روز می‌شود
    order.operator_amount = operator_total
    order.commission = max(order.amount - operator_total - customer_total, 0)
    order.status = OrderStatus.COMPLETED
    await db.flush()

    dispute = await db.scalar(select(Dispute).where(Dispute.complaint_id == complaint.id))
    if dispute is None:
        dispute = Dispute(
            order_id=order.id, complaint_id=complaint.id, opened_by=complaint.filed_by
        )
        db.add(dispute)
    dispute.verdict = (body.verdict or "").strip()[:2000] or "داوری بر اساس اقلام فاکتور انجام شد"
    # ستون outcome یک مقدار کوتاه از فهرست ثابت است؛ مبلغ‌های تفکیک‌شده در
    # ردیف‌های ComplaintItemVerdict ذخیره می‌شوند (نه در این ستون که فقط ۳۰
    # کاراکتر جا دارد و در Postgres باعط خطای برش رشته می‌شد).
    dispute.outcome = "split"
    dispute.decided_by = admin.id
    dispute.decided_at = datetime.now(timezone.utc)

    complaint.status = ComplaintStatus.RESOLVED
    complaint.resolved_by = admin.id
    await db.commit()

    await notify.emit_to_user(order.customer_id, "complaint:resolved", {"orderId": order.id, "complaintId": complaint.id})
    if order.operator_id:
        await notify.emit_to_user(order.operator_id, "complaint:resolved", {"orderId": order.id, "complaintId": complaint.id})
    await notify.emit_to_staff("complaint:status", {"complaintId": complaint.id, "status": complaint.status.value})
    return {
        "ok": True,
        "operatorAmount": operator_total,
        "customerAmount": customer_total,
    }


@router.post("/arbitration/{complaint_id}/review")
async def arbitration_review(
    complaint_id: int,
    body: ArbitrationReview,
    admin: User = Depends(require_permission("arbitration")),
    db: AsyncSession = Depends(get_db),
):
    """بازرس پرونده را «در حال بررسی» می‌کند یا رد می‌کند (بدون صدور رأی مالی)."""
    complaint = await db.get(Complaint, complaint_id, with_for_update=True)
    if complaint is None:
        raise HTTPException(404, "شکایت یافت نشد")
    if complaint.status in (ComplaintStatus.RESOLVED, ComplaintStatus.REJECTED):
        raise HTTPException(400, "این پرونده بسته شده است")

    if body.action == "start":
        complaint.status = ComplaintStatus.UNDER_REVIEW
    elif body.action == "reject":
        complaint.status = ComplaintStatus.REJECTED
        complaint.resolved_by = admin.id
        # سفارش از حالت «شکایت» خارج می‌شود؛ وگرنه برای همیشه قفل می‌ماند
        order = await db.get(Order, complaint.order_id)
        if order is not None and order.status == OrderStatus.DISPUTED:
            order.status = OrderStatus.COMPLETED
    else:
        raise HTTPException(400, "اقدام نامعتبر")

    await db.commit()
    await notify.emit_to_staff(
        "complaint:status",
        {"complaintId": complaint.id, "status": complaint.status.value},
    )
    return {"ok": True, "status": complaint.status.value}
