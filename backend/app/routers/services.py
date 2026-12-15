"""نوع خدمت و نرخنامه - خواندن عمومی، مدیریت کامل توسط مالک (ادمین)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission
from app.database import get_db
from app.models.services import ServiceItem, ServiceType
from app.routers.landing import ImagePath

router = APIRouter(prefix="/api/services", tags=["services"])


# ---------- عمومی (همه کاربران) ----------

@router.get("/catalog")
async def public_catalog(db: AsyncSession = Depends(get_db)):
    """درخت خدمات: هر نوع خدمت با زیرخدمت‌ها و قیمت‌های پایه."""
    types = (
        (
            await db.execute(
                select(ServiceType)
                .where(ServiceType.is_active == True)  # noqa: E712
                .order_by(ServiceType.sort_order, ServiceType.id)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "items": [
                {
                    "id": i.id,
                    "name": i.name,
                    "basePrice": i.base_price,
                    "description": i.description,
                    "coverImage": i.cover_image,
                }
                for i in sorted(t.items, key=lambda x: (x.sort_order, x.id))
                if i.is_active
            ],
        }
        for t in types
    ]


# ---------- مدیریت ادمین ----------

class TypeIn(BaseModel):
    name: str
    description: str = ""
    isActive: bool = True
    sortOrder: int = 0


@router.get("/admin/types")
async def admin_types(admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    types = (
        (
            await db.execute(
                select(ServiceType).order_by(ServiceType.sort_order, ServiceType.id)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "isActive": t.is_active,
            "sortOrder": t.sort_order,
            "items": [
                {
                    "id": i.id,
                    "name": i.name,
                    "basePrice": i.base_price,
                    "description": i.description,
                    "coverImage": i.cover_image,
                    "isActive": i.is_active,
                    "sortOrder": i.sort_order,
                }
                for i in sorted(t.items, key=lambda x: (x.sort_order, x.id))
            ],
        }
        for t in types
    ]


@router.post("/admin/types")
async def create_type(body: TypeIn, admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    exists = await db.scalar(select(ServiceType).where(ServiceType.name == body.name.strip()))
    if exists:
        raise HTTPException(400, "نوع خدمت تکراری است")
    t = ServiceType(name=body.name.strip(), description=body.description, is_active=body.isActive, sort_order=body.sortOrder)
    db.add(t)
    await db.commit()
    await db.refresh(t)
    return {"ok": True, "id": t.id}


@router.patch("/admin/types/{type_id}")
async def update_type(type_id: int, body: TypeIn, admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    t = await db.get(ServiceType, type_id)
    if t is None:
        raise HTTPException(404, "نوع خدمت یافت نشد")
    t.name = body.name.strip()
    t.description = body.description
    t.is_active = body.isActive
    t.sort_order = body.sortOrder
    await db.commit()
    return {"ok": True}


@router.delete("/admin/types/{type_id}")
async def delete_type(type_id: int, admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    t = await db.get(ServiceType, type_id)
    if t is None:
        raise HTTPException(404, "نوع خدمت یافت نشد")
    await db.delete(t)
    await db.commit()
    return {"ok": True}


class ItemIn(BaseModel):
    serviceTypeId: int
    name: str
    basePrice: int = 0
    description: str = ""
    coverImage: ImagePath | None = None
    isActive: bool = True
    sortOrder: int = 0


@router.post("/admin/items")
async def create_item(body: ItemIn, admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    t = await db.get(ServiceType, body.serviceTypeId)
    if t is None:
        raise HTTPException(404, "نوع خدمت یافت نشد")
    if body.basePrice < 0:
        raise HTTPException(400, "قیمت نامعتبر است")
    item = ServiceItem(
        service_type_id=t.id,
        name=body.name.strip(),
        base_price=body.basePrice,
        description=body.description,
        cover_image=body.coverImage,
        is_active=body.isActive,
        sort_order=body.sortOrder,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return {"ok": True, "id": item.id}


@router.patch("/admin/items/{item_id}")
async def update_item(item_id: int, body: ItemIn, admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    item = await db.get(ServiceItem, item_id)
    if item is None:
        raise HTTPException(404, "زیرخدمت یافت نشد")
    if body.basePrice < 0:
        raise HTTPException(400, "قیمت نامعتبر است")
    item.service_type_id = body.serviceTypeId
    item.name = body.name.strip()
    item.base_price = body.basePrice
    item.description = body.description
    if "coverImage" in body.model_fields_set:
        item.cover_image = body.coverImage
    item.is_active = body.isActive
    item.sort_order = body.sortOrder
    await db.commit()
    return {"ok": True}


@router.delete("/admin/items/{item_id}")
async def delete_item(item_id: int, admin=Depends(require_permission("services")), db: AsyncSession = Depends(get_db)):
    item = await db.get(ServiceItem, item_id)
    if item is None:
        raise HTTPException(404, "زیرخدمت یافت نشد")
    await db.delete(item)
    await db.commit()
    return {"ok": True}
