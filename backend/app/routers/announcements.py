"""اطلاعیه‌های عمومی سایت — بنر خبرهای مهم خدمات برای همه کاربران.

عمومی (بدون ورود):  GET  /api/content/announcements
مدیریت (مالک):      GET/POST /api/admin/announcements , PATCH/DELETE /api/admin/announcements/{id}
"""
from __future__ import annotations

from datetime import datetime, timezone
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission
from app.database import get_db
from app.models.content import Announcement
from app.models.user import User
from app.services import notify

router = APIRouter(tags=["announcements"])

LEVELS = ("info", "success", "warn", "danger")
TEHRAN = ZoneInfo("Asia/Tehran")


def _utc_datetime(value: datetime) -> datetime:
    return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)


def announcement_dict(a: Announcement) -> dict:
    return {
        "id": a.id,
        "title": a.title,
        "body": a.body,
        "level": a.level,
        "link": a.link,
        "linkLabel": a.link_label,
        "isPublished": a.is_published,
        "isPublic": a.is_public,
        "audience": a.audience,
        "publishedAt": a.published_at.isoformat() if a.published_at else None,
        "startsAt": _utc_datetime(a.starts_at).isoformat() if a.starts_at else None,
        "deadlineAt": _utc_datetime(a.deadline_at).isoformat() if a.deadline_at else None,
        "sourceUrl": a.source_url,
        "sourceName": a.source_name,
        "expiresAt": a.expires_at.isoformat() if a.expires_at else None,
        "createdAt": a.created_at.isoformat() if a.created_at else None,
    }


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _schedule_date(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return (value if value.tzinfo else value.replace(tzinfo=TEHRAN)).astimezone(timezone.utc)


def _validate_schedule(starts_at: datetime | None, deadline_at: datetime | None) -> None:
    if starts_at and deadline_at and _utc_datetime(starts_at) >= _utc_datetime(deadline_at):
        raise HTTPException(400, "پایان مهلت باید بعد از زمان شروع باشد")


def _source_url(value: str | None) -> str | None:
    cleaned = (value or "").strip()
    if not cleaned:
        return None
    try:
        parsed = urlsplit(cleaned)
        if parsed.scheme in ("http", "https") and parsed.hostname:
            return cleaned
    except ValueError:
        pass
    raise HTTPException(400, "لینک منبع باید یک نشانی وب معتبر باشد")


async def broadcast_announcement(a: Announcement) -> None:
    """اطلاعیه را real-time به همه کاربران متصل می‌فرستد."""
    payload = {"announcement": announcement_dict(a)}
    await notify.sio.emit("announcement:new", payload)
    await notify.emit_to_staff("announcement:new", payload)


# ----------------------------- عمومی -----------------------------


@router.get("/api/content/announcements")
async def public_announcements(db: AsyncSession = Depends(get_db)):
    """اطلاعیه‌های منتشرشده برای بازدیدکنندگان عمومی، با زمان‌بندی در صورت وجود."""
    now = datetime.now(timezone.utc)
    rows = (
        (
            await db.execute(
                select(Announcement)
                .where(
                    Announcement.is_published.is_(True),
                    Announcement.is_public.is_(True),
                    or_(Announcement.audience.is_(None), Announcement.audience == ""),
                    or_(Announcement.expires_at.is_(None), Announcement.expires_at >= now),
                )
                .order_by(Announcement.published_at.desc().nullslast(), Announcement.id.desc())
            )
        )
        .scalars()
        .all()
    )
    return [announcement_dict(a) for a in rows]


# ----------------------------- پنل مالک -----------------------------


@router.get("/api/admin/announcements")
async def admin_list_announcements(
    admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    rows = (
        (await db.execute(select(Announcement).order_by(Announcement.id.desc()))).scalars().all()
    )
    return [announcement_dict(a) for a in rows]


class AnnouncementIn(BaseModel):
    title: str
    body: str = ""
    level: str = "info"
    link: str | None = None
    linkLabel: str | None = None
    isPublished: bool = True
    isPublic: bool = True
    audience: str | None = None
    expiresAt: str | None = None
    startsAt: datetime | None = None
    deadlineAt: datetime | None = None
    sourceUrl: str | None = Field(default=None, max_length=1000)
    sourceName: str | None = Field(default=None, max_length=120)


class AnnouncementUpdate(BaseModel):
    title: str | None = None
    body: str | None = None
    level: str | None = None
    link: str | None = None
    linkLabel: str | None = None
    isPublished: bool | None = None
    isPublic: bool | None = None
    audience: str | None = None
    expiresAt: str | None = None
    startsAt: datetime | None = None
    deadlineAt: datetime | None = None
    sourceUrl: str | None = Field(default=None, max_length=1000)
    sourceName: str | None = Field(default=None, max_length=120)


@router.post("/api/admin/announcements")
async def admin_create_announcement(
    body: AnnouncementIn,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    """انتشار اطلاعیه جدید — به‌صورت خودکار real-time به همه کاربران اطلاع داده می‌شود."""
    if len(body.title.strip()) < 5:
        raise HTTPException(400, "عنوان اطلاعیه کوتاه است")
    if body.level not in LEVELS:
        raise HTTPException(400, "سطح اطلاعیه نامعتبر است")
    starts_at = _schedule_date(body.startsAt)
    deadline_at = _schedule_date(body.deadlineAt)
    _validate_schedule(starts_at, deadline_at)

    a = Announcement(
        title=body.title.strip(),
        body=(body.body or "").strip(),
        level=body.level,
        link=(body.link or "").strip() or None,
        link_label=(body.linkLabel or "").strip() or None,
        is_published=body.isPublished,
        is_public=body.isPublic,
        audience=(body.audience or "").strip() or None,
        published_at=datetime.now(timezone.utc) if body.isPublished else None,
        expires_at=_parse_dt(body.expiresAt),
        starts_at=starts_at,
        deadline_at=deadline_at,
        source_url=_source_url(body.sourceUrl),
        source_name=(body.sourceName or "").strip() or None,
        created_by=admin.id,
    )
    db.add(a)
    await db.commit()
    await db.refresh(a)

    if a.is_published:
        await broadcast_announcement(a)
    return announcement_dict(a)


@router.patch("/api/admin/announcements/{ann_id}")
async def admin_update_announcement(
    ann_id: int,
    body: AnnouncementUpdate,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    a = await db.get(Announcement, ann_id)
    if a is None:
        raise HTTPException(404, "اطلاعیه یافت نشد")

    data = body.model_dump(exclude_unset=True)
    if "startsAt" in data or "deadlineAt" in data:
        starts_at = _schedule_date(body.startsAt) if "startsAt" in data else a.starts_at
        deadline_at = _schedule_date(body.deadlineAt) if "deadlineAt" in data else a.deadline_at
        _validate_schedule(starts_at, deadline_at)
        a.starts_at, a.deadline_at = starts_at, deadline_at
    if "sourceUrl" in data:
        a.source_url = _source_url(body.sourceUrl)
    if "sourceName" in data:
        a.source_name = (body.sourceName or "").strip() or None
    if data.get("title"):
        a.title = str(data["title"]).strip()
    if "body" in data:
        a.body = (data["body"] or "").strip()
    if data.get("level") in LEVELS:
        a.level = data["level"]
    if "link" in data:
        a.link = (data["link"] or "").strip() or None
    if "linkLabel" in data:
        a.link_label = (data["linkLabel"] or "").strip() or None
    if "isPublic" in data:
        a.is_public = bool(data["isPublic"])
    if "audience" in data:
        a.audience = (data["audience"] or "").strip() or None
    if "expiresAt" in data:
        a.expires_at = _parse_dt(data["expiresAt"])
    if "isPublished" in data:
        a.is_published = bool(data["isPublished"])
        if a.is_published and not a.published_at:
            a.published_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(a)

    if a.is_published:
        await broadcast_announcement(a)
    return announcement_dict(a)


@router.delete("/api/admin/announcements/{ann_id}")
async def admin_delete_announcement(
    ann_id: int,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    a = await db.get(Announcement, ann_id)
    if a is None:
        raise HTTPException(404, "اطلاعیه یافت نشد")
    await db.delete(a)
    await db.commit()
    return {"ok": True}
