"""پروفایل کامل کاربر + مدیریت موسسه (ایجاد/دعوت/پیوست با کد)."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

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
    from app.realtime.socket_server import set_operator_room, sio

    await set_operator_room(user.id, user.is_online)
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
    """دعوت اپراتور به موسسه همراه با شرایط قرارداد (فقط با شماره)."""

    phone: str
    payType: str = "commission"        # commission | salary
    commissionPercent: int | None = None
    fixedSalary: int | None = None
    benefits: str = ""
    workingHours: str = ""
    legalTerms: str = ""
    durationMonths: int | None = None   # مدت قرارداد (ماه)
    trialDays: int | None = None        # دوره آزمایشی (روز)
    monthlyLeaveDays: int | None = None # مرخصی ماهانه (روز)""


DEFAULT_LEGAL_TERMS = (
    "این قرارداد بر اساس قانون کار جمهوری اسلامی ایران منعقد می‌شود:\n"
    "۱) ساعات کار هفتگی ۴۴ ساعت طبق قانون کار است؛ اضافه‌کار با توکن طرفین و ۴۰٪ اضافه بر مزد پرداخت می‌شود.\n"
    "۲) مرخصی استحقاقی سالانه ۲۶ روز کاری و جمعه‌ها تعطیل رسمی است.\n"
    "۳) بیمه تامین اجتماعی از اولین روز کاری بر عهده موسسه (سهم کارفرما) و اپراتور (سهم بیمه‌شده) است.\n"
    "۴) عیدی، پاداش نهضت سوادآموزی و سنوات خروج طبق قانون کار محاسبه و پرداخت می‌شود.\n"
    "۵) فسخ قرارداد فقط طبق فصل نهم قانون کار (با اخطار قبلی و رعایت مهلت) امکان‌پذیر است.\n"
    "۶) هرگونه اختلاف از طریق هیئت تشخیص و حل اختلاف اداره کار رسیدگی می‌شود."
)


def _contract_terms(body: InviteMember) -> dict:
    """اعتبارسنجی و نرمال‌سازی شرایط قرارداد."""
    pay_type = body.payType if body.payType in ("commission", "salary") else "commission"
    percent = salary = None
    if pay_type == "commission":
        percent = body.commissionPercent
        if percent is None or not (0 <= percent <= 100):
            raise HTTPException(400, "درصد کارمزد باید بین ۰ تا ۱۰۰ باشد")
    else:
        salary = body.fixedSalary
        if salary is None or salary < 0:
            raise HTTPException(400, "حقوق ثابت معتبر وارد کنید")
    duration = body.durationMonths
    if duration is not None and not (1 <= duration <= 120):
        raise HTTPException(400, "مدت قرارداد باید بین ۱ تا ۱۲۰ ماه باشد")
    trial = body.trialDays
    if trial is not None and not (0 <= trial <= 90):
        raise HTTPException(400, "دوره آزمایشی حداکثر ۹۰ روز است (طبق قانون کار)")
    monthly_leave = body.monthlyLeaveDays
    if monthly_leave is not None and not (0 <= monthly_leave <= 31):
        raise HTTPException(400, "مرخصی ماهانه نامعتبر است")
    return {
        "pay_type": pay_type,
        "commission_percent": percent,
        "fixed_salary": salary,
        "benefits": (body.benefits or "").strip()[:2000],
        "working_hours": (body.workingHours or "").strip()[:200],
        "legal_terms": (body.legalTerms or "").strip()[:4000] or DEFAULT_LEGAL_TERMS,
        "duration_months": duration,
        "trial_days": trial,
        "monthly_leave_days": monthly_leave,
    }


@router.post("/team/invite")
async def invite_member(
    body: InviteMember,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """دعوت اپراتور به موسسه (فقط با شماره) همراه شرایط قرارداد.

    برای شماره ثبت‌نام‌نکرده کد دعوت ساخته می‌شود (پیوست بعد از ثبت‌نام).
    برای اپراتور ثبت‌نام‌شده، درخواست به‌صورت زنده ارسال و در پروفایلش با جزئیات قرارداد نمایش داده می‌شود.
    """
    _require_institute_manager(user)
    from app.routers.auth import normalize_phone

    phone = normalize_phone(body.phone)
    terms = _contract_terms(body)

    # جلوگیری از دعوت تکراری در انتظار پاسخ (باگ دعوت مجدد)
    dup = await db.scalar(
        select(InstituteInvite).where(
            InstituteInvite.institute_id == user.institute_id,
            InstituteInvite.phone == phone,
            InstituteInvite.status == "pending",
        )
    )
    if dup:
        raise HTTPException(400, "برای این شماره یک دعوت‌نامه در انتظار پاسخ قبلاً ارسال شده است")

    member = await db.scalar(select(User).where(User.phone == phone))
    if member is not None:
        if member.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER, UserRole.CUSTOMER):
            raise HTTPException(400, "این شماره با نقش دیگری ثبت شده است")
        if member.institute_id == user.institute_id:
            raise HTTPException(400, "این کاربر از قبل عضو تیم شماست")
        if member.institute_id is not None:
            raise HTTPException(400, "این اپراتور عضو موسسه دیگری است")

    code = secrets.token_hex(4).upper()
    inv = InstituteInvite(
        institute_id=user.institute_id,
        invited_by=user.id,
        phone=phone,
        code=code,
        status="pending",
        **terms,
    )
    db.add(inv)
    await db.commit()

    inst = await db.get(Institute, user.institute_id)
    inst_name = inst.name if inst else "موسسه"

    if member is not None:
        # اطلاع زنده به اپراتور ثبت‌نام‌شده
        try:
            await notify.emit_to_user(member.id, "institute:invited", {"instituteName": inst_name, "inviteId": code})
        except Exception:
            pass
        return {
            "ok": True,
            "pendingResponse": True,
            "message": f"درخواست همکاری برای {member.full_name or phone} ارسال شد؛ پس از بررسی قرارداد، تایید یا رد می‌کند.",
        }

    return {
        "ok": True,
        "pendingSignup": True,
        "inviteCode": code,
        "message": f"این شماره ثبت‌نام نکرده است. کد دعوت {code} را برایش بفرستید؛ پس از ثبت‌نام با همان شرایط قرارداد پیوستن را می‌پذیرد.",
    }


@router.get("/team/pending-invites")
async def pending_invites_list(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """دعوت‌نامه‌های در انتظار پاسخ این موسسه (برای نمایش به مدیر)."""
    _require_institute_manager(user)
    rows = (
        (
            await db.execute(
                select(InstituteInvite)
                .where(InstituteInvite.institute_id == user.institute_id, InstituteInvite.status == "pending")
                .order_by(InstituteInvite.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": inv.id,
            "code": inv.code,
            "phone": inv.phone,
            "createdAt": inv.created_at.isoformat() if inv.created_at else None,
            "payType": inv.pay_type,
            "commissionPercent": inv.commission_percent,
            "fixedSalary": inv.fixed_salary,
            "workingHours": inv.working_hours,
            "durationMonths": inv.duration_months,
            "trialDays": inv.trial_days,
            "monthlyLeaveDays": inv.monthly_leave_days,
        }
        for inv in rows
    ]


@router.delete("/team/pending-invites/{invite_id}")
async def cancel_invite(
    invite_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """لغو دعوت‌نامه در انتظار پاسخ توسط مدیر."""
    _require_institute_manager(user)
    inv = await db.get(InstituteInvite, invite_id)
    if inv is None or inv.institute_id != user.institute_id or inv.status != "pending":
        raise HTTPException(404, "دعوت‌نامه یافت نشد")
    inv.status = "cancelled"
    await db.commit()
    return {"ok": True}


@router.delete("/team/{member_id}")
async def remove_member(
    member_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """خروج/حذف عضو از تیم — قرارداد فعال او فسخ (terminated) می‌شود."""
    _require_institute_manager(user)
    member = await db.get(User, member_id)
    if member is None or member.institute_id != user.institute_id:
        raise HTTPException(404, "عضو یافت نشد")
    if member.id == user.id:
        raise HTTPException(400, "خودتان را نمی‌توانید حذف کنید")

    # فسخ قرارداد فعال
    from app.models.institute import InstituteContract

    contracts = (
        (
            await db.execute(
                select(InstituteContract).where(
                    InstituteContract.operator_id == member.id,
                    InstituteContract.institute_id == user.institute_id,
                    InstituteContract.status == "active",
                )
            )
        )
        .scalars()
        .all()
    )
    for c in contracts:
        c.status = "terminated"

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
    inv.responded_at = func.now()
    await _materialize_contract(db, inv, user.id, status="active")
    await db.commit()
    return {"ok": True, "instituteId": inst.id, "instituteName": inst.name}


@router.get("/institute/invites")
async def my_pending_invites(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """دعوت‌نامه‌های در انتظار پاسخ من (تایید یا رد توسط خودم) با جزئیات قرارداد."""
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
        manager = await db.get(User, inv.invited_by)
        out.append(
            {
                "id": inv.id,
                "code": inv.code,
                "instituteName": inst.name if inst else None,
                "instituteId": inv.institute_id,
                "managerName": manager.full_name if manager else None,
                "managerPhone": manager.phone if manager else None,
                # شرایط قرارداد
                "payType": inv.pay_type,
                "commissionPercent": inv.commission_percent,
                "fixedSalary": inv.fixed_salary,
                "benefits": inv.benefits,
                "workingHours": inv.working_hours,
                "legalTerms": inv.legal_terms,
                "durationMonths": inv.duration_months,
                "trialDays": inv.trial_days,
                "monthlyLeaveDays": inv.monthly_leave_days,
            }
        )
    return out


async def _materialize_contract(db: AsyncSession, inv: InstituteInvite, operator_id: int, status: str) -> None:
    """تبدیل شرایط دعوت‌نامه به قرارداد رسمی (فعال/ردشده)."""
    from app.models.institute import InstituteContract

    db.add(
        InstituteContract(
            institute_id=inv.institute_id,
            operator_id=operator_id,
            invite_id=inv.id,
            pay_type=inv.pay_type,
            commission_percent=inv.commission_percent,
            fixed_salary=inv.fixed_salary,
            benefits=inv.benefits,
            working_hours=inv.working_hours,
            legal_terms=inv.legal_terms,
            duration_months=inv.duration_months,
            trial_days=inv.trial_days,
            monthly_leave_days=inv.monthly_leave_days,
            status=status,
            invited_by=inv.invited_by,
        )
    )


@router.post("/institute/invites/{invite_id}/respond")
async def respond_invite(
    invite_id: int,
    accept: bool = False,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """پاسخ اپراتور به دعوت: بله = عضویت + قرارداد فعال، خیر = قرارداد ردشده (برای سوابق)."""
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
        await _materialize_contract(db, inv, user.id, status="active")
        await db.commit()
        # اطلاع به مدیر موسسه
        try:
            await notify.emit_to_user(inst.manager_id, "institute:invite-accepted", {"userId": user.id, "fullName": user.full_name})
        except Exception:
            pass
        return {"ok": True, "accepted": True, "instituteName": inst.name}

    inv.status = "rejected"
    inv.responded_at = func.now()
    await _materialize_contract(db, inv, user.id, status="rejected")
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
    """ساخت آمار سفارش‌ها با بازه‌های ساعتی، روزانه و ماهانه به وقت ایران."""
    by_status: dict[str, int] = {}
    by_category: dict[str, dict] = {}
    hourly: dict[str, dict] = {}
    daily: dict[str, dict] = {}
    monthly: dict[str, dict] = {}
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
            created = o.created_at.astimezone(ZoneInfo("Asia/Tehran"))
            for target, key in (
                (hourly, created.strftime("%Y-%m-%dT%H")),
                (daily, created.strftime("%Y-%m-%d")),
                (monthly, created.strftime("%Y-%m")),
            ):
                bucket = target.setdefault(key, {"count": 0, "earned": 0})
                bucket["count"] += 1
                if st == "completed":
                    bucket["earned"] += o.operator_amount or 0

    now = datetime.now(ZoneInfo("Asia/Tehran"))
    current_hour = now.replace(minute=0, second=0, microsecond=0)
    hour_keys = [
        (current_hour - timedelta(hours=offset)).strftime("%Y-%m-%dT%H")
        for offset in range(23, -1, -1)
    ]
    current_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_keys = [
        (current_day - timedelta(days=offset)).strftime("%Y-%m-%d")
        for offset in range(29, -1, -1)
    ]
    y, m = now.year, now.month
    month_keys: list[str] = []
    for _ in range(12):
        month_keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            m, y = 12, y - 1
    month_keys.reverse()

    def filled_series(source: dict, keys: list[str], field: str) -> list[dict]:
        return [
            {field: key, "count": source.get(key, {}).get("count", 0),
             "earned": source.get(key, {}).get("earned", 0)}
            for key in keys
        ]

    return {
        "total": len(orders),
        "byStatus": by_status,
        "byCategory": sorted(
            ({"name": k, **v} for k, v in by_category.items()),
            key=lambda x: -x["total"],
        ),
        "hourly": filled_series(hourly, hour_keys, "hour"),
        "daily": filled_series(daily, day_keys, "date"),
        "monthly": filled_series(monthly, month_keys, "month"),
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


@router.get("/team/{member_id}/contract")
async def member_contract(
    member_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """قرارداد یک عضو تیم (آخرین قرارداد) — فقط مدیر موسسه."""
    _require_institute_manager(user)
    member = await db.get(User, member_id)
    if member is None or member.institute_id != user.institute_id:
        raise HTTPException(404, "عضو یافت نشد")
    from app.models.institute import InstituteContract

    c = await db.scalar(
        select(InstituteContract)
        .where(
            InstituteContract.operator_id == member_id,
            InstituteContract.institute_id == user.institute_id,
        )
        .order_by(InstituteContract.id.desc())
    )
    if c is None:
        return None
    return {
        "id": c.id,
        "payType": c.pay_type,
        "commissionPercent": c.commission_percent,
        "fixedSalary": c.fixed_salary,
        "benefits": c.benefits,
        "workingHours": c.working_hours,
        "legalTerms": c.legal_terms,
        "durationMonths": c.duration_months,
        "trialDays": c.trial_days,
        "monthlyLeaveDays": c.monthly_leave_days,
        "status": c.status,
        "createdAt": c.created_at.isoformat() if c.created_at else None,
    }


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


# ---------------- گزارش‌های دوره‌ای موسسه ----------------

RANGE_DAYS = {"day": 1, "week": 7, "month": 30, "quarter": 90, "halfyear": 182, "year": 365}


@router.get("/institute/reports")
async def institute_reports(
    range: str = "month",
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """گزارش موسسه در بازه زمانی (day/week/month/quarter/halfyear/year):

    - employees: کارکرد هر کارمند (تعداد، تکمیل، درآمد، روز مرخصی)
    - services: خدمت‌ها بر اساس دسته‌بندی (تعداد، تکمیل، درآمد)
    - finance: مالی (فاکتورشده، کمیسیون، درآمد اپراتورها، تکمیل/لغو)
    """
    _require_institute_manager(user)
    days = RANGE_DAYS.get(range)
    if days is None:
        raise HTTPException(400, "بازه نامعتبر است")
    tehran = ZoneInfo("Asia/Tehran")
    now_local = datetime.now(tehran)
    today = now_local.date()
    if range == "day":
        since = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    elif range == "week":
        since = datetime.combine(today - timedelta(days=6), datetime.min.time(), tzinfo=tehran)
    elif range == "month":
        since = datetime.combine(today - timedelta(days=29), datetime.min.time(), tzinfo=tehran)
    else:
        since = now_local - timedelta(days=days)

    members = (
        (
            await db.execute(select(User).where(User.institute_id == user.institute_id))
        )
        .scalars()
        .all()
    )
    ids = [m.id for m in members]
    name_by_id = {m.id: m.full_name or f"#{m.id}" for m in members}

    orders: list = []
    if ids:
        orders = (
            (
                await db.execute(
                    select(Order)
                    .where(Order.operator_id.in_(ids), Order.created_at >= since)
                    .order_by(Order.created_at.desc())
                )
            )
            .scalars()
            .all()
        )

    # گزارش کارمندان
    employees = {i: {"operatorId": i, "name": name_by_id[i], "orders": 0, "completed": 0, "earned": 0} for i in ids}
    services: dict[str, dict] = {}
    finance = {"invoiced": 0, "commission": 0, "operatorEarned": 0, "completed": 0, "cancelled": 0, "disputed": 0}
    for o in orders:
        st = o.status.value
        e = employees.get(o.operator_id)
        if e:
            e["orders"] += 1
            if st == "completed":
                e["completed"] += 1
                e["earned"] += o.operator_amount or 0
        cname = o.service_type.name if o.service_type else "سفارشی"
        svc = services.setdefault(cname, {"name": cname, "count": 0, "completed": 0, "earned": 0})
        svc["count"] += 1
        if st == "completed":
            svc["completed"] += 1
            svc["earned"] += o.operator_amount or 0
        if o.amount:
            finance["invoiced"] += o.amount
            finance["commission"] += o.commission or 0
            finance["operatorEarned"] += o.operator_amount or 0
        if st == "completed":
            finance["completed"] += 1
        elif st == "cancelled":
            finance["cancelled"] += 1
        elif st == "disputed":
            finance["disputed"] += 1

    # روزهای مرخصی هر کارمند در بازه
    from app.models.institute import OperatorAttendance

    if ids:
        leaves = (
            await db.execute(
                select(OperatorAttendance.operator_id, func.count())
                .where(
                    OperatorAttendance.institute_id == user.institute_id,
                    OperatorAttendance.status == "leave",
                    OperatorAttendance.day >= since.date(),
                )
                .group_by(OperatorAttendance.operator_id)
            )
        ).all()
        leave_map = {op_id: cnt for op_id, cnt in leaves}
        for i in ids:
            employees[i]["leaveDays"] = leave_map.get(i, 0)

    # سری زمانی: روز = ساعتی، هفته = روزانه، ماه = بازه‌های هفتگی، بازه‌های بلندتر = ماهانه.
    from collections import defaultdict

    per_count: dict = defaultdict(int)
    per_earned: dict = defaultdict(float)
    if range == "day":
        first_hour = since.replace(minute=0, second=0, microsecond=0)
        keys = []
        cursor = first_hour
        while cursor <= now_local.replace(minute=0, second=0, microsecond=0):
            keys.append(cursor.strftime("%Y-%m-%dT%H"))
            cursor += timedelta(hours=1)
        for o in orders:
            if o.created_at:
                key = o.created_at.astimezone(tehran).strftime("%Y-%m-%dT%H")
                per_count[key] += 1
                if o.status.value == "completed":
                    per_earned[key] += o.operator_amount or 0
        series = [
            {"bucket": k, "count": per_count.get(k, 0), "earned": per_earned.get(k, 0)}
            for k in keys
        ]
    elif range == "week":
        keys = [(today - timedelta(days=6 - index)).isoformat() for index in (0, 1, 2, 3, 4, 5, 6)]
        for o in orders:
            if o.created_at:
                key = o.created_at.astimezone(tehran).date().isoformat()
                per_count[key] += 1
                if o.status.value == "completed":
                    per_earned[key] += o.operator_amount or 0
        series = [
            {"bucket": k, "count": per_count.get(k, 0), "earned": per_earned.get(k, 0)}
            for k in keys
        ]
    elif range == "month":
        first_day = today - timedelta(days=29)
        daily_count: dict = defaultdict(int)
        daily_earned: dict = defaultdict(float)
        for o in orders:
            if o.created_at:
                key = o.created_at.astimezone(tehran).date().isoformat()
                daily_count[key] += 1
                if o.status.value == "completed":
                    daily_earned[key] += o.operator_amount or 0
        series = []
        for week_index in (0, 1, 2, 3, 4):
            start_day = first_day + timedelta(days=week_index * 7)
            if start_day > today:
                break
            end_day = min(start_day + timedelta(days=6), today)
            week_count = 0
            week_earned = 0
            offset = 0
            while offset <= (end_day - start_day).days:
                day_key = (start_day + timedelta(days=offset)).isoformat()
                week_count += daily_count.get(day_key, 0)
                week_earned += daily_earned.get(day_key, 0)
                offset += 1
            series.append({
                "bucket": start_day.isoformat(),
                "bucketEnd": end_day.isoformat(),
                "count": week_count,
                "earned": week_earned,
            })
    else:
        now = now_local
        keys = []
        n_buckets = {"month": 6, "quarter": 3, "halfyear": 6, "year": 12}.get(range, 6)
        # نکته: پارامتر range بیلت‌این range() را سایه زده — حلقه while
        _y, _m = now.year, now.month
        _i = 0
        while _i < n_buckets:
            keys.append("%04d-%02d" % (_y, _m))
            _m -= 1
            if _m == 0:
                _m, _y = 12, _y - 1
            _i += 1
        keys.reverse()
        for o in orders:
            if o.created_at:
                key = o.created_at.astimezone(tehran).strftime("%Y-%m")
                per_count[key] += 1
                if o.status.value == "completed":
                    per_earned[key] += o.operator_amount or 0
        series = [
            {"bucket": k, "count": per_count.get(k, 0), "earned": per_earned.get(k, 0)}
            for k in keys
        ]

    return {
        "range": range,
        "employees": sorted(employees.values(), key=lambda x: -x["orders"]),
        "services": sorted(services.values(), key=lambda x: -x["count"]),
        "finance": finance,
        "series": series,
    }


# ---------------- تقویم مدیریتی (حضور/مرخصی) ----------------

ATTENDANCE_STATUS = ("present", "leave", "off")
ATTENDANCE_STATUS_FA = {"present": "حاضر", "leave": "مرخصی", "off": "تعطیل"}


@router.get("/institute/attendance")
async def get_attendance(
    date_from: str = "",
    date_to: str = "",
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """وضعیت حضور اپراتورها در بازه (پیش‌فرض: هفته جاری)."""
    _require_institute_manager(user)
    from app.models.institute import OperatorAttendance
    from datetime import date as _date, timedelta as _td

    today = datetime.now(timezone.utc).date()
    # هفته جاری از شنبه (Iran week starts Saturday)
    weekday = (today.weekday() + 1) % 7  # Saturday=0
    start = today - _td(days=weekday)
    end = start + _td(days=6)
    try:
        if date_from:
            start = _date.fromisoformat(date_from)
        if date_to:
            end = _date.fromisoformat(date_to)
    except ValueError:
        raise HTTPException(400, "تاریخ نامعتبر است")

    rows = (
        (
            await db.execute(
                select(OperatorAttendance).where(
                    OperatorAttendance.institute_id == user.institute_id,
                    OperatorAttendance.day >= start,
                    OperatorAttendance.day <= end,
                )
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "operatorId": r.operator_id,
            "day": r.day.isoformat(),
            "status": r.status,
            "leaveFrom": r.leave_from,
            "leaveTo": r.leave_to,
            "note": r.note,
        }
        for r in rows
    ]


class AttendanceIn(BaseModel):
    operatorId: int
    day: str          # YYYY-MM-DD
    status: str       # present | leave | off
    note: str = ""
    leaveFrom: str | None = None   # مرخصی ساعتی: از (مثلا "09")
    leaveTo: str | None = None     # مرخصی ساعتی: تا (مثلا "12")


@router.post("/institute/attendance")
async def set_attendance(
    body: AttendanceIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """ثبت/تغییر وضعیت یک روز از یک اپراتور (upsert).

    leave = مرخصی → اپراتور آن روز در موسسه نیست و آزاد است کار شخصی بگیرد.
    """
    _require_institute_manager(user)
    from app.models.institute import OperatorAttendance
    from datetime import date as _date

    if body.status not in ATTENDANCE_STATUS:
        raise HTTPException(400, "وضعیت نامعتبر است")
    member = await db.get(User, body.operatorId)
    if member is None or member.institute_id != user.institute_id:
        raise HTTPException(404, "عضو یافت نشد")
    institute = await db.get(Institute, user.institute_id)
    institute_name = institute.name if institute else None
    try:
        day = _date.fromisoformat(body.day)
    except ValueError:
        raise HTTPException(400, "تاریخ نامعتبر است")

    # مرخصی ساعتی: ساعت شروع/پایان اختیاری
    leave_from = (body.leaveFrom or "").strip()[:5] or None
    leave_to = (body.leaveTo or "").strip()[:5] or None
    if leave_from and leave_to and leave_from >= leave_to:
        raise HTTPException(400, "ساعت شروع مرخصی باید قبل از ساعت پایان باشد")

    row = await db.scalar(
        select(OperatorAttendance).where(
            OperatorAttendance.operator_id == body.operatorId,
            OperatorAttendance.day == day,
        )
    )
    previous_status = row.status if row else None
    if row is None:
        row = OperatorAttendance(
            operator_id=body.operatorId,
            institute_id=user.institute_id,
            day=day,
            status=body.status,
            leave_from=leave_from if body.status == "leave" else None,
            leave_to=leave_to if body.status == "leave" else None,
            note=(body.note or "").strip()[:300],
        )
        db.add(row)
    else:
        row.status = body.status
        row.leave_from = leave_from if body.status == "leave" else None
        row.leave_to = leave_to if body.status == "leave" else None
        row.note = (body.note or "").strip()[:300]
    await db.commit()

    # اعلام وضعیت به خود اپراتور: وقتی مدیر برایش مرخصی ثبت یا لغو می‌کند،
    # اپراتور باید بی‌درنگ بفهمد آن روز مرخصی است یا سر کار برگشته.
    if body.status != previous_status:
        leave_window = (
            f" از ساعت {leave_from} تا {leave_to}" if body.status == "leave" and leave_from and leave_to else ""
        )
        if body.status == "leave":
            title, tone, msg = "مرخصی ثبت شد", "warn", (
                f"مدیر موسسه برای شما در {day.isoformat()} مرخصی ثبت کرد{leave_window}. "
                "آن روز در دسترس سفارش‌های شخصی نیستید."
            )
        elif previous_status == "leave":
            title, tone, msg = "بازگشت به کار", "success", (
                f"مدیر موسسه مرخصی شما در {day.isoformat()} را برداشت؛ آن روز سر کار هستید."
            )
        else:
            title, tone, msg = "تقویم حضور به‌روز شد", "info", (
                f"وضعیت شما برای {day.isoformat()} به «{ATTENDANCE_STATUS_FA.get(body.status, body.status)}» تغییر کرد."
            )
        await notify.emit_to_user(
            body.operatorId,
            "attendance:updated",
            {
                "day": day.isoformat(),
                "status": body.status,
                "leaveFrom": leave_from,
                "leaveTo": leave_to,
                "instituteName": institute_name,
                "title": title,
                "tone": tone,
                "message": msg,
            },
        )
    return {"ok": True}
