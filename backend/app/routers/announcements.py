"""اطلاعیه‌های عمومی سایت — بنر خبرهای مهم خدمات برای همه کاربران.

عمومی (بدون ورود):  GET  /api/content/announcements
مدیریت (مالک):      GET/POST /api/admin/announcements , PATCH/DELETE /api/admin/announcements/{id}
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission
from app.database import get_db
from app.models.content import Announcement
from app.models.user import User
from app.services import notify

router = APIRouter(tags=["announcements"])

LEVELS = ("info", "success", "warn", "danger")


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


async def broadcast_announcement(a: Announcement) -> None:
    """اطلاعیه را real-time به همه کاربران متصل می‌فرستد."""
    payload = {"announcement": announcement_dict(a)}
    await notify.sio.emit("announcement:new", payload)
    await notify.emit_to_staff("announcement:new", payload)


# ----------------------------- عمومی -----------------------------


@router.get("/api/content/announcements")
async def public_announcements(db: AsyncSession = Depends(get_db)):
    """اطلاعیه‌های فعال برای بنر بالای سایت (بدون نیاز به ورود)."""
    now = datetime.now(timezone.utc)
    rows = (
        (
            await db.execute(
                select(Announcement)
                .where(
                    Announcement.is_published.is_(True),
                    Announcement.is_public.is_(True),
                )
                .order_by(Announcement.published_at.desc().nullslast(), Announcement.id.desc())
            )
        )
        .scalars()
        .all()
    )
    out = []
    for a in rows:
        if a.expires_at is not None and a.expires_at < now:
            continue
        out.append(announcement_dict(a))
    return out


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