"""پروفایل کامل کاربر + مدیریت موسسه (ایجاد/دعوت/پیوست با کد)."""
from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database import get_db
from app.models.documents import OperatorDocument
from app.models.institute import InstituteInvite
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
        user.birth_date = body.birth_date.strip()[:10] or None
    if body.address is not None:
        user.address = body.address.strip()[:500]
    if body.postalCode is not None:
        pc = body.postalCode.strip()
        if pc and (not pc.isdigit() or len(pc) < 4):
            raise HTTPException(400, "کد پستی معتبر نیست")
        user.postal_code = pc
    if body.sheba is not None:
        sheba = body.sheba.replace(" ", "").replace("-", "").upper()
        if sheba and (len(sheba) != 26 or not sheba.startswith("IR")):
            raise HTTPException(400, "شماره شبا معتبر نیست")
        user.sheba = sheba or None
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


class CreateInstituteIn(BaseModel):
    name: str


@router.post("/institute")
async def create_institute(
    body: CreateInstituteIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """اپراتور آزاد می‌تواند موسسه ایجاد کند و مدیر آن شود."""
    if user.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER):
        raise HTTPException(403, "فقط اپراتور می‌تواند موسسه بسازد")
    if user.institute_id:
        raise HTTPException(400, "شما قبلاً عضو موسسه‌ای هستید؛ ابتدا از آن خارج شوید")
    name = body.name.strip()
    if len(name) < 3:
        raise HTTPException(400, "نام موسسه کوتاه است")

    inst = Institute(name=name, manager_id=user.id, status=AccountStatus.PENDING)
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
    """دعوت اپراتور: برای کاربر موجود مستقیم اضافه می‌شود؛ برای شماره ثبت‌نشده
    کد دعوت ساخته می‌شود که کاربر بعد از ثبت‌نام می‌تواند در پروفایل وارد کند."""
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
            "message": f"کاربر ثبت‌نام نکرده است. کد دعوت {code} را برایش بفرستید تا در پروفایلش وارد کند.",
        }

    if member.role not in (UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER, UserRole.CUSTOMER):
        raise HTTPException(400, "این شماره با نقش دیگری ثبت شده است")
    if member.institute_id == user.institute_id:
        raise HTTPException(400, "این کاربر از قبل عضو تیم شماست")
    if member.institute_id is not None:
        raise HTTPException(400, "این اپراتور عضو موسسه دیگری است")

    if member.role == UserRole.CUSTOMER:
        member.role = UserRole.OPERATOR
    member.institute_id = user.institute_id
    await db.commit()
    return {"ok": True, "memberId": member.id, "pendingSignup": False}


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
    """دعوت‌نامه‌های در انتظار برای شماره موبایل من."""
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
            }
        )
    return out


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
