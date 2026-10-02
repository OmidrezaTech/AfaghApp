"""پروفایل کامل کاربر + مدیریت موسسه (ایجاد/دعوت/پیوست با کد)."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.documents import OperatorDocument
from app.models.institute import InstituteInvite
from app.models.order import Order
from app.models.user import AccountStatus, Institute, User, UserRole
from app.services import notify
from app.services.uploads import save_upload

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/me")
async def get_me(user: User = Depends(get_current_user)):
    return _profile_dict(user)


class UpdateProfile(BaseModel):
    fullName: str | None = None
    email: str | None = None
    birthDate: str | None = None
    address: str | None = None
    postalCode: str | None = None
    sheba: str | None = None
    nationalId: str | None = None


async def _check_national_id(db: AsyncSession, user: User, value: str) -> str:
    """کد ملی: ۱۰ رقم، یکتا در کل سیستم، و پس از ثبت غیرقابل تغییر."""
    nid = value.strip()
    if nid and (len(nid) != 10 or not nid.isdigit()):
        raise HTTPException(400, "کد ملی باید ۱۰ رقم باشد")
    if nid and user.national_id and user.national_id != nid:
        raise HTTPException(400, "کد ملی پس از ثبت قابل تغییر نیست؛ با پشتیبانی تماس بگیرید")
    if nid and nid != (user.national_id or ""):
        dup = await db.scalar(select(User).where(User.national_id == nid, User.id != user.id))
        if dup:
            raise HTTPException(400, "یک حساب دیگر این کد ملی را دارد")
    return nid or None


def _check_sheba_change(user: User, value: str) -> str:
    """شبا پس از ثبت توسط خود کاربر قابل تغییر نیست (فقط مالک از پنل)."""
    s = value.replace(" ", "").replace("-", "").upper()
    if s and (len(s) != 26 or not s.startswith("IR")):
        raise HTTPException(400, "شماره شبا معتبر نیست")
    if user.sheba and s and s != user.sheba:
        raise HTTPException(400, "شماره شبا پس از ثبت قابل تغییر نیست؛ برای اصلاح با پشتیبانی تماس بگیرید")
    return s or None


def _profile_complete(u: User) -> bool:
    """پروفایل کامل: نام + کد ملی (برای همه) + شبا (برای اپراتور/مدیر موسسه)."""
    if not (u.full_name or "").strip() or not (u.national_id or "").strip():
        return False
    if u.role in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER) and not (u.sheba or "").strip():
        return False
    return True


@router.patch("/me")
async def update_me(
    body: UpdateProfile,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if body.fullName is not None:
        user.full_name = body.fullName.strip()[:120]
    if body.email is not None:
        user.email = body.email.strip()[:120] or None
    if body.birthDate is not None:
        user.birth_date = body.birthDate.strip()[:10] or None
    if body.address is not None:
        user.address = body.address.strip()[:500]
    if body.postalCode is not None:
        pc = body.postalCode.strip()
        if pc and (not pc.isdigit() or len(pc) < 4):
            raise HTTPException(400, "کد پستی معتبر نیست")
        user.postal_code = pc
    if body.sheba is not None:
        user.sheba = _check_sheba_change(user, body.sheba) or None
    if body.nationalId is not None:
        user.national_id = await _check_national_id(db, user, body.nationalId)
    await db.commit()
    return _profile_dict(user)


@router.post("/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    url = await save_upload(file, subdir="avatars")
    user.avatar_file = url
    await db.commit()
    return {"ok": True, "fileUrl": url}


class OnlineToggle(BaseModel):
    online: bool


@router.post("/me/online")
async def toggle_online(
    body: OnlineToggle,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور")
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(403, "حساب شما در انتظار تایید ادمین است")
    if not _profile_complete(user):
        raise HTTPException(403, "ابتدا پروفایل خود را کامل کنید (نام، کد ملی و شبا)")
    user.is_online = body.online
    await db.commit()
    # اعلام حضور به همه برای نمایش زنده آنلاین/آفلاین
    from app.realtime.socket_server import sio

    await sio.emit("user:presence", {"userId": user.id, "isOnline": user.is_online})
    return {"ok": True, "isOnline": user.is_online}


@router.post("/me/national-card")
async def upload_national_card(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور")
    url = await save_upload(file, subdir="id-cards")
    user.national_card_file = url
    await db.commit()
    return {"ok": True, "fileUrl": url}


@router.get("/me/documents")
async def my_documents(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        (
            await db.execute(
                select(OperatorDocument)
                .where(OperatorDocument.user_id == user.id)
                .order_by(OperatorDocument.id)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": d.id,
            "docType": d.doc_type,
            "fileUrl": d.file_url,
            "fileName": d.file_name,
            "note": d.note,
        }
        for d in rows
    ]


def _profile_dict(u: User) -> dict:
    return {
        "id": u.id,
        "phone": u.phone,
        "fullName": u.full_name,
        "role": u.role.value,
        "status": u.status.value,
        "isOnline": u.is_online,
        "avgRating": round(u.avg_rating or 0, 2),
        "ratingCount": u.rating_count,
        "instituteId": u.institute_id,
        "sheba": u.sheba,
        "email": u.email,
        "birthDate": u.birth_date,
        "address": u.address,
        "postalCode": u.postal_code,
        "nationalId": u.national_id,
        "nationalCardFile": u.national_card_file,
        "avatarUrl": u.avatar_file,
        "profileComplete": _profile_complete(u),
    }


# ---------------- موسسه ----------------

def _require_institute_manager(user: User) -> None:
    if user.role != UserRole.INSTITUTE_MANAGER:
        raise HTTPException(403, "فقط مدیر موسسه")


@router.get("/my-institute")
async def my_institute(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    inst = await db.get(Institute, user.institute_id) if user.institute_id else None
    if inst is None:
        return None
    return {
        "id": inst.id,
        "name": inst.name,
        "status": inst.status.value,
        "sheba": inst.sheba,
        "isManager": inst.manager_id == user.id,
    }


@router.post("/institute")
async def create_institute(
    name: str = Form(...),
    foundedAt: str = Form(""),
    owners: str = Form(""),          # JSON list — در صورت انفرادی فقط یک اسم
    capacity: int = Form(1),
    description: str = Form(""),
    ownershipDoc: UploadFile | None = File(None),   # سند مالکیت / اجاره‌نامه (اجباری)
    licenseDoc: UploadFile | None = File(None),     # جواز کسب (اجباری)
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """فرم تاسیس موسسه — با مدارک اجباری سند مالکیت/اجاره‌نامه و جواز کسب."""
    import json as _json

    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور می‌تواند موسسه بسازد")
    if user.institute_id:
        raise HTTPException(400, "شما قبلاً عضو موسسه‌ای هستید؛ ابتدا از آن خارج شوید")

    name = (name or "").strip()
    if len(name) < 3:
        raise HTTPException(400, "نام موسسه کوتاه است")
    if ownershipDoc is None or not ownershipDoc.filename:
        raise HTTPException(400, "بارگذاری سند مالکیت/اجاره‌نامه اجباری است")
    if licenseDoc is None or not licenseDoc.filename:
        raise HTTPException(400, "بارگذاری جواز کسب اجباری است")
    if capacity < 1 or capacity > 500:
        raise HTTPException(400, "تعداد اپراتور قابل پشتیبانی باید بین ۱ تا ۵۰۰ باشد")

    # اسامی مالکیت: JSON لیست — انفرادی = تک‌عضوی
    try:
        owner_list = [o.strip() for o in _json.loads(owners or "[]") if o.strip()]
    except Exception:
        owner_list = [o.strip() for o in (owners or "").split(",") if o.strip()]
    if not owner_list:
        raise HTTPException(400, "حداقل یک نام مالک وارد کنید")

    ownership_url = await save_upload(ownershipDoc, subdir="institute-docs")
    license_url = await save_upload(licenseDoc, subdir="institute-docs")

    inst = Institute(
        name=name,
        manager_id=user.id,
        status=AccountStatus.PENDING,
        founded_at=(foundedAt or "").strip()[:10] or None,
        owners_json=_json.dumps(owner_list, ensure_ascii=False),
        capacity=capacity,
        description=(description or "").strip()[:2000] or None,
        ownership_doc_file=ownership_url,
        license_file=license_url,
    )
    db.add(inst)
    await db.flush()
    user.institute_id = inst.id
    user.role = UserRole.INSTITUTE_MANAGER
    await db.commit()
    await db.refresh(inst)
    return {"ok": True, "instituteId": inst.id, "name": inst.name}


@router.post("/institute/sheba")
async def set_institute_sheba(
    sheba: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _require_institute_manager(user)
    inst = await db.get(Institute, user.institute_id)
    if inst is None:
        raise HTTPException(404, "موسسه یافت نشد")
    s = sheba.replace(" ", "").replace("-", "").upper()
    if len(s) != 26 or not s.startswith("IR"):
        raise HTTPException(400, "شماره شبا معتبر نیست")
    inst.sheba = s
    await db.commit()
    return {"ok": True}


# ---------------- دعوت‌نامه ----------------


@router.get("/team")
async def my_team(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    _require_institute_manager(user)
    members = (
        (
            await db.execute(
                select(User).where(User.institute_id == user.institute_id).order_by(User.id)
            )
        )
        .scalars()
        .all()
    )
    return [_member_dict(m) for m in members]


class InviteMember(BaseModel):
    phone: str
    fullName: str = ""


@router.post("/team/invite")
async def invite_member(
    body: InviteMember,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """دعوت اپراتور آزاد به موسسه — اپراتور دعوت‌شده خودش تایید/رد می‌کند.
    برای شماره ثبت‌نام‌نکرده کد دعوت ساخته می‌شود (پیوست بعد از ثبت‌نام)."""
    _require_institute_manager(user)
    from app.routers.auth import normalize_phone

    phone = normalize_phone(body.phone)
    member = await db.scalar(select(User).where(User.phone == phone))

    if member is None:
        code = secrets.token_hex(4).upper()
        db.add(
            InstituteInvite(
                institute_id=user.institute_id,
                invited_by=user.id,
                phone=phone,
                code=code,
                status="pending",
            )
        )
        await db.commit()
        return {
            "ok": True,
            "pendingSignup": True,
            "inviteCode": code,
            "message": f"کاربر ثبت‌نام نکرده است. کد دعوت {code} را برایش بفرستید تا بعد از ثبت‌نام در پروفایلش بپذیرد.",
        }

    if member.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER, UserRole.CUSTOMER):
        raise HTTPException(400, "این شماره با نقش دیگری ثبت شده است")
    if member.institute_id == user.institute_id:
        raise HTTPException(400, "این کاربر از قبل عضو تیم شماست")
    if member.institute_id is not None:
        raise HTTPException(400, "این اپراتور عضو موسسه دیگری است")

    # اپراتور آزاد (یا مشتری) → دعوت‌نامه در انتظار پاسخ خودش؛
    # تبدیل نقش فقط بعد از پذیرش انجام می‌شود (respond_invite)
    code = secrets.token_hex(4).upper()
    db.add(
        InstituteInvite(
            institute_id=user.institute_id,
            invited_by=user.id,
            phone=phone,
            code=code,
            status="pending",
        )
    )
    await db.commit()
    # اطلاع زنده به اپراتور دعوت‌شده
    try:
        await notify.emit_to_user(member.id, "institute:invited", {"instituteName": (await db.get(Institute, user.institute_id)).name, "inviteId": code})
    except Exception:
        pass
    return {"ok": True, "pendingResponse": True, "message": f"دعوت‌نامه برای {member.full_name or phone} ارسال شد؛ منتظر تایید یا رد او."}


@router.delete("/team/{member_id}")
async def remove_member(
    member_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _require_institute_manager(user)
    member = await db.get(User, member_id)
    if member is None or member.institute_id != user.institute_id:
        raise HTTPException(404, "عضو یافت نشد")
    if member.id == user.id:
        raise HTTPException(400, "خودتان را نمی‌توانید حذف کنید")
    member.institute_id = None
    member.role = UserRole.OPERATOR
    await db.commit()
    return {"ok": True}


# --- پیوستن با کد دعوت (از پروفایل) ---


class JoinInstituteIn(BaseModel):
    code: str


@router.post("/institute/join")
async def join_institute(
    body: JoinInstituteIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if user.role not in (UserRole.OPERATOR, UserRole.CUSTOMER, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "این نقش نمی‌تواند به موسسه بپیوندد")
    if user.institute_id:
        raise HTTPException(400, "قبلاً عضو موسسه‌ای هستید")

    code = body.code.strip().upper()
    inv = await db.scalar(
        select(InstituteInvite).where(InstituteInvite.code == code, InstituteInvite.status == "pending")
    )
    if inv is None:
        raise HTTPException(400, "کد دعوت نامعتبر یا مصرف‌شده است")

    inst = await db.get(Institute, inv.institute_id)
    if inst is None or inst.status != AccountStatus.ACTIVE:
        raise HTTPException(400, "موسسه فعال نیست")

    user.institute_id = inst.id
    if user.role == UserRole.CUSTOMER:
        user.role = UserRole.OPERATOR
    inv.status = "accepted"
    await db.commit()
    return {"ok": True, "instituteId": inst.id, "instituteName": inst.name}


@router.get("/institute/invites")
async def my_pending_invites(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """دعوت‌نامه‌های در انتظار پاسخ من (تایید یا رد توسط خودم)."""
    from app.routers.auth import normalize_phone

    rows = (
        (
            await db.execute(
                select(InstituteInvite).where(
                    InstituteInvite.phone == normalize_phone(user.phone),
                    InstituteInvite.status == "pending",
                )
            )
        )
        .scalars()
        .all()
    )
    out = []
    for inv in rows:
        inst = await db.get(Institute, inv.institute_id)
        out.append(
            {
                "id": inv.id,
                "code": inv.code,
                "instituteName": inst.name if inst else None,
                "instituteId": inv.institute_id,
            }
        )
    return out


@router.post("/institute/invites/{invite_id}/respond")
async def respond_invite(
    invite_id: int,
    accept: bool = False,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """پاسخ اپراتور آزاد به دعوت: بله = عضو می‌شود، خیر = دعوت رد می‌شود."""
    from app.routers.auth import normalize_phone

    inv = await db.get(InstituteInvite, invite_id)
    if inv is None or inv.phone != normalize_phone(user.phone) or inv.status != "pending":
        raise HTTPException(404, "دعوت‌نامه یافت نشد یا قبلاً پاسخ داده شده")
    inst = await db.get(Institute, inv.institute_id)
    if inst is None or inst.status != AccountStatus.ACTIVE:
        raise HTTPException(400, "موسسه فعال نیست")
    if user.institute_id:
        raise HTTPException(400, "قبلاً عضو موسسه‌ای هستید")

    if accept:
        user.institute_id = inst.id
        if user.role == UserRole.CUSTOMER:
            user.role = UserRole.OPERATOR
        inv.status = "accepted"
        inv.responded_at = func.now()
        await db.commit()
        # اطلاع به مدیر موسسه
        try:
            await notify.emit_to_user(inst.manager_id, "institute:invite-accepted", {"userId": user.id, "fullName": user.full_name})
        except Exception:
            pass
        return {"ok": True, "accepted": True, "instituteName": inst.name}

    inv.status = "rejected"
    inv.responded_at = func.now()
    await db.commit()
    try:
        await notify.emit_to_user(inst.manager_id, "institute:invite-rejected", {"userId": user.id, "fullName": user.full_name})
    except Exception:
        pass
    return {"ok": True, "accepted": False}


def _member_dict(u: User) -> dict:
    return {
        "id": u.id,
        "fullName": u.full_name,
        "phone": u.phone,
        "role": u.role.value,
        "isOnline": u.is_online,
        "avgRating": round(u.avg_rating or 0, 2),
        "ratingCount": u.rating_count,
    }


# ---------------- آمار عملکرد اپراتور (نمودار) ----------------


def _orders_stats(orders: list, avg_rating: float, rating_count: int) -> dict:
    """ساخت آمار از لیست سفارش‌ها: وضعیت‌ها، مهارت‌ها (دسته‌بندی) و روند ۶ ماه اخیر.

    ماه‌ها به‌صورت میلادی YYYY-MM برمی‌گردند؛ فرانت با Intl تقویم شمسی نمایش می‌دهد.
    """
    by_status: dict[str, int] = {}
    by_category: dict[str, dict] = {}
    monthly: dict[str, int] = {}
    for o in orders:
        st = o.status.value
        by_status[st] = by_status.get(st, 0) + 1
        cname = o.service_type.name if o.service_type else "سفارشی"
        cat = by_category.setdefault(cname, {"total": 0, "completed": 0, "earned": 0})
        cat["total"] += 1
        if st == "completed":
            cat["completed"] += 1
            cat["earned"] += o.operator_amount or 0
        if o.created_at:
            key = o.created_at.astimezone(timezone.utc).strftime("%Y-%m")
            monthly[key] = monthly.get(key, 0) + 1

    # ۶ ماه اخیر شامل ماه‌های خالی
    now = datetime.now(timezone.utc)
    y, m = now.year, now.month
    keys: list[str] = []
    for _ in range(6):
        keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            m, y = 12, y - 1
    keys.reverse()

    return {
        "total": len(orders),
        "byStatus": by_status,
        "byCategory": sorted(
            ({"name": k, **v} for k, v in by_category.items()),
            key=lambda x: -x["total"],
        ),
        "monthly": [{"month": k, "count": monthly.get(k, 0)} for k in keys],
        "avgRating": round(avg_rating or 0, 2),
        "ratingCount": rating_count,
    }


async def operator_stats(db: AsyncSession, u: User) -> dict:
    """آمار و تاریخچه کارکرد یک اپراتور."""
    rows = (
        (
            await db.execute(
                select(Order).where(Order.operator_id == u.id).order_by(Order.created_at)
            )
        )
        .scalars()
        .all()
    )
    return _orders_stats(rows, u.avg_rating, u.rating_count)


@router.get("/me/stats")
async def my_stats(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """نمودار عملکرد خودم (اپراتور/مدیر موسسه)."""
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور")
    return await operator_stats(db, user)


@router.get("/team/{member_id}/stats")
async def member_stats(
    member_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """نمودار عملکرد یک عضو تیم — فقط مدیر موسسه و فقط برای اعضای خودش."""
    _require_institute_manager(user)
    member = await db.get(User, member_id)
    if member is None or member.institute_id != user.institute_id:
        raise HTTPException(404, "عضو یافت نشد")
    return await operator_stats(db, member)


@router.get("/institute/stats")
async def institute_stats(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """آمار تجمیعی کل موسسه (مدیر + اعضا) برای مدیر موسسه."""
    _require_institute_manager(user)
    members = (
        (
            await db.execute(select(User).where(User.institute_id == user.institute_id))
        )
        .scalars()
        .all()
    )
    member_ids = [m.id for m in members]
    orders: list = []
    if member_ids:
        orders = (
            (
                await db.execute(
                    select(Order).where(Order.operator_id.in_(member_ids)).order_by(Order.created_at)
                )
            )
            .scalars()
            .all()
        )
    rated = [m for m in members if m.rating_count > 0]
    avg = sum(m.avg_rating * m.rating_count for m in rated) / sum(m.rating_count for m in rated) if rated else 0.0
    total_ratings = sum(m.rating_count for m in members)
    return _orders_stats(orders, avg, total_ratings)


@router.get("/institute/worklog")
async def institute_worklog(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """گزارش دقیق کارکرد اپراتورهای موسسه: هر کار را چه اپراتوری، چه قدر و چه زمانی انجام داده.

    خروجی: لیست سفارش‌ها (جدید به قدیمی) با اپراتور، مبالغ، وضعیت و تاریخ شروع/آخرین تغییر.
    """
    _require_institute_manager(user)
    members = (
        (
            await db.execute(
                select(User.id).where(User.institute_id == user.institute_id)
            )
        )
        .scalars()
        .all()
    )
    if not members:
        return []
    from app.routers.orders import _order_dict

    rows = (
        (
            await db.execute(
                select(Order)
                .where(Order.operator_id.in_(members))
                .order_by(Order.created_at.desc())
                .limit(200)
            )
        )
        .scalars()
        .all()
    )
    return [_order_dict(o) for o in rows]
