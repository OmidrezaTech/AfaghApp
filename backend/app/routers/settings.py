"""تنظیمات کلان - عمومی (کارت ادمین، کمیسیون) و ادمین (ویرایش)."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_admin, require_permission
from app.database import get_db
from app.models.settings import SystemSetting

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
async def public_settings(db: AsyncSession = Depends(get_db)):
    rows = (
        (await db.execute(select(SystemSetting).where(SystemSetting.is_public == True)))  # noqa: E712
        .scalars()
        .all()
    )
    return {r.key: {"value": r.value, "label": r.label} for r in rows}


class UpdateSetting(BaseModel):
    key: str
    value: str


@router.post("")
async def update_setting(
    body: UpdateSetting,
    admin=Depends(require_permission("settings")),
    db: AsyncSession = Depends(get_db),
):
    row = await db.scalar(select(SystemSetting).where(SystemSetting.key == body.key))
    if row is None:
        row = SystemSetting(key=body.key, value=body.value)
        db.add(row)
    else:
        row.value = body.value
    await db.commit()
    return {"ok": True}
