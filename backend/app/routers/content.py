"""وبلاگ و صفحه معرفی — عمومی (بدون ورود) برای سئو + مدیریت توسط ادمین."""
from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_permission
from app.database import get_db
from app.models.content import BlogCategory, BlogPost
from app.models.order import Order, OrderStatus
from app.models.services import ServiceItem, ServiceType
from app.models.user import User

router = APIRouter(tags=["content"])

# نگاشت حروف عربی/فارسی به معادل لاتین برای ساخت URL خوانا
_TRANSLIT = {
    "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ب": "b", "پ": "p", "ت": "t", "ث": "s",
    "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ذ": "z", "ر": "r", "ز": "z",
    "ژ": "zh", "س": "s", "ش": "sh", "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a",
    "غ": "gh", "ف": "f", "ق": "gh", "ک": "k", "ك": "k", "گ": "g", "ل": "l", "م": "m",
    "ن": "n", "و": "v", "ه": "h", "ی": "i", "ي": "i", "ة": "h", "ء": "", "ؤ": "v",
}


def service_slug(name: str) -> str:
    """slug لاتین و خوانا از نام فارسی خدمت (برای URL سئو)."""
    out = []
    for ch in unicodedata.normalize("NFKC", name.strip().lower()):
        if ch in _TRANSLIT:
            out.append(_TRANSLIT[ch])
        elif ch.isascii() and (ch.isalnum()):
            out.append(ch)
        else:
            out.append("-")
    s = re.sub(r"-+", "-", "".join(out)).strip("-")
    return s or "service"


def category_slug(name: str) -> str:
    """اسلاگ URL برای دسته‌بندی وبلاگ (فارسی → لاتین، مثل /blog/category/payment)."""
    return service_slug(name)


# توضیح پیش‌فرض هر دسته برای متن صفحه دسته‌بندی (سئو) — فقط به‌عنوان fallback
CATEGORY_DESC: dict[str, str] = {
    "معرفی": "آشنایی با آفاق‌اپ، خدمات قابل انجام و نحوه کار پلتفرم.",
    "پرداخت": "راهنمای بررسی و پرداخت فاکتور سفارش و پیگیری تراکنش‌ها.",
    "راهنما": "آموزش مرحله‌به‌مرحله ثبت سفارش و پیگیری کار در پنل کاربری.",
    "پشتیبانی": "شکایت، داوری و نکات مهم درباره رسیدگی به اختلاف طرفین.",
    "موسسه": "مدیریت موسسه، اعضا، تقویم حضور و تسویه درآمد اعضا.",
}


def slugify(title: str) -> str:
    """ساخت اسلاگ لاتین/عددی سازگار با URL از روی عنوان."""
    s = re.sub(r"[^\w\u0600-\u06FF]+", "-", title.strip().lower()).strip("-")
    # حذف حروف فارسی از انتهای اسلاگ و در صورت خالی شدن، استفاده از شناسه
    s = re.sub(r"-+$", "", s)
    return s[:150]


def post_dict(p: BlogPost, full: bool = False) -> dict:
    d = {
        "id": p.id,
        "title": p.title,
        "slug": p.effective_slug,
        "excerpt": p.excerpt,
        "category": p.category,
        "categorySlug": category_slug(p.category),
        "authorName": p.author_name,
        "coverImage": p.cover_image,
        "seoTitle": p.seo_title or p.title,
        "seoDescription": p.seo_description or p.excerpt,
        "isPublished": p.is_published,
        "publishedAt": p.published_at.isoformat() if p.published_at else None,
        "createdAt": p.created_at.isoformat() if p.created_at else None,
    }
    if full:
        d["body"] = p.body
    return d


# ----------------------------- دسته‌بندی‌ها (دیتابیسی) -----------------------------


async def _unique_category_slug(db: AsyncSession, name: str, exclude_id: int | None = None) -> str:
    """اسلاگ یکتا برای دسته؛ اگر تکراری بود شماره می‌خورد (payment، payment-2، ...)."""
    base = category_slug(name)
    slug = base
    n = 2
    while True:
        q = select(BlogCategory).where(BlogCategory.slug == slug)
        if exclude_id is not None:
            q = q.where(BlogCategory.id != exclude_id)
        if await db.scalar(q) is None:
            return slug
        slug = f"{base}-{n}"
        n += 1


def clean_slug(raw: str) -> str:
    """پاکسازی اسلاگ دلخواه مالک (فقط حروف لاتین/عدد/خط تیره)."""
    s = re.sub(r"[^a-zA-Z0-9-]+", "-", (raw or "").strip().lower()).strip("-")
    return re.sub(r"-{2,}", "-", s)[:60]


async def _pick_slug(db: AsyncSession, name: str, custom: str | None, exclude_id: int | None = None) -> str:
    """اسلاگ دلخواه مالک اگر معتبر باشد، وگرنه خودکار از روی نام ساخته می‌شود."""
    return await _unique_category_slug(db, clean_slug(custom) or name, exclude_id=exclude_id)


async def ensure_category(db: AsyncSession, name: str) -> BlogCategory:
    """دسته را بر اساس نام برمی‌گرداند؛ اگر نبود خودکار می‌سازد (هنگام ذخیره مقاله)."""
    clean = (name or "").strip()[:40] or "عمومی"
    cat = await db.scalar(select(BlogCategory).where(BlogCategory.name == clean))
    if cat is not None:
        return cat
    last = await db.scalar(select(func.max(BlogCategory.sort_order)))
    cat = BlogCategory(
        name=clean,
        slug=await _unique_category_slug(db, clean),
        description=CATEGORY_DESC.get(clean, ""),
        sort_order=int(last or -1) + 1,
        is_active=True,
    )
    db.add(cat)
    await db.flush()
    return cat


async def _category_counts(db: AsyncSession) -> tuple[dict[str, int], dict[str, int]]:
    """تعداد کل مقاله‌ها و تعداد مقاله‌های منتشرشده، به تفکیک نام دسته."""
    all_rows = (await db.execute(select(BlogPost.category, func.count()).group_by(BlogPost.category))).all()
    pub_rows = (
        (
            await db.execute(
                select(BlogPost.category, func.count())
                .where(BlogPost.is_published.is_(True))
                .group_by(BlogPost.category)
            )
        )
        .all()
    )
    return (
        {name: int(n) for name, n in all_rows},
        {name: int(n) for name, n in pub_rows},
    )


def category_dict(c: BlogCategory, count: int = 0, published_count: int = 0) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "description": c.description or CATEGORY_DESC.get(c.name, ""),
        "count": count,
        "publishedCount": published_count,
        "sortOrder": c.sort_order,
        "isActive": c.is_active,
    }


# ----------------------------- عمومی -----------------------------


@router.get("/api/content/stats")
async def site_stats(db: AsyncSession = Depends(get_db)):
    """آمار واقعی پلتفرم برای بخش اعتمادسازی (فقط اعداد واقعی دیتابیس)."""
    from app.models.chat import Conversation
    from app.models.order import Order, OrderStatus
    from app.models.user import Institute, User, UserRole

    async def count(model, *conds) -> int:
        q = select(func.count()).select_from(model)
        for c in conds:
            q = q.where(c)
        return int(await db.scalar(q) or 0)

    done_statuses = (OrderStatus.COMPLETED, OrderStatus.DELIVERED)
    avg_rating = await db.scalar(
        select(func.avg(Order.rating)).where(Order.rating.isnot(None))
    )
    rating_count = await count(Order, Order.rating.isnot(None))
    # میانگین امتیاز فقط وقتی نمایش داده می‌شود که حداقل ۳ نظر وجود داشته باشد
    avg_fa = round(float(avg_rating), 1) if (avg_rating and rating_count >= 3) else None

    return {
        "customers": await count(User, User.role == UserRole.CUSTOMER),
        "operators": await count(User, User.role.in_((UserRole.OPERATOR, UserRole.INSTITUTE_MANAGER))),
        "institutes": await count(Institute),
        "orders": await count(Order),
        "ordersDone": await count(Order, Order.status.in_(done_statuses)),
        "services": await count(ServiceType, ServiceType.is_active.is_(True)),
        "serviceItems": await count(ServiceItem),
        "conversations": await count(Conversation),
        "avgRating": avg_fa,
        "ratingCount": rating_count,
    }


@router.get("/api/content/services")
async def public_services(db: AsyncSession = Depends(get_db)):
    """کاتالوگ خدمات برای صفحات SEO — هر دسته با slug و شرح اختصاصی."""
    types = (
        (
            await db.execute(
                select(ServiceType).where(ServiceType.is_active.is_(True)).order_by(ServiceType.sort_order, ServiceType.id)
            )
        )
        .scalars()
        .all()
    )
    items = (await db.scalars(select(ServiceItem).where(ServiceItem.is_active.is_(True)).order_by(ServiceItem.sort_order, ServiceItem.id))).all()
    by_type: dict[int, list[ServiceItem]] = {}
    for it in items:
        by_type.setdefault(it.service_type_id, []).append(it)

    return [
        {
            "id": t.id,
            "name": t.name,
            "slug": service_slug(t.name),
            "description": t.description or "",
            "items": [
                service_item_row(i)
                for i in by_type.get(t.id, [])
            ],
        }
        for t in types
    ]


def service_item_row(item: ServiceItem):
    return {
        "id": item.id, "name": item.name, "slug": service_slug(item.name), "price": item.base_price,
        "description": item.description or "", "coverImage": item.cover_image,
    }


@router.get("/api/content/services/{slug}")
async def public_service(slug: str, db: AsyncSession = Depends(get_db)):
    types = (
        (
            await db.execute(
                select(ServiceType).where(ServiceType.is_active.is_(True)).order_by(ServiceType.sort_order)
            )
        )
        .scalars()
        .all()
    )
    for t in types:
        if service_slug(t.name) == slug:
            items = (
                (
                    await db.execute(
                        select(ServiceItem)
                        .where(ServiceItem.service_type_id == t.id, ServiceItem.is_active.is_(True))
                        .order_by(ServiceItem.sort_order, ServiceItem.id)
                    )
                )
                .scalars()
                .all()
            )
            return {
                "id": t.id,
                "name": t.name,
                "slug": slug,
                "description": t.description or "",
                "items": [
                    service_item_row(i)
                    for i in items
                ],
                # شمارنده سفارش‌های واقعی این دسته (برای اعتمادسازی صادقانه)
                "ordersDone": int(
                    await db.scalar(
                        select(func.count())
                        .select_from(Order)
                        .where(
                            Order.service_type_id == t.id,
                            Order.status.in_((OrderStatus.COMPLETED, OrderStatus.DELIVERED)),
                        )
                    )
                    or 0
                ),
            }
    raise HTTPException(404, "خدمت یافت نشد")


@router.get("/api/content/site")
async def site_content(db: AsyncSession = Depends(get_db)):
    """اطلاعات صفحه معرفی برای رندر سمت سرور (مقادیر پنل تنظیمات قابل ویرایش‌اند)."""
    from app.models.settings import SystemSetting

    site_keys = ("site_name", "site_tagline", "site_description", "support_phone", "support_email", "support_address")
    rows = await db.scalars(select(SystemSetting).where(SystemSetting.key.in_(site_keys)))
    settings = {row.key: row.value for row in rows}
    cats = (await db.execute(select(ServiceType).where(ServiceType.is_active.is_(True)).order_by(ServiceType.sort_order))).scalars().all()
    return {
        "siteName": settings.get("site_name", "آفاق‌اپ"),
        "tagline": settings.get("site_tagline", "خدمات اداری، مرحله‌به‌مرحله"),
        "description": settings.get(
            "site_description",
            "درخواست خدمات اداری را آنلاین ثبت کنید، فاکتور را پیش از شروع ببینید "
            "و مراحل انجام سفارش را در پنل پیگیری کنید.",
        ),
        "phone": settings.get("support_phone", ""),
        "email": settings.get("support_email", ""),
        "address": settings.get("support_address", ""),
        "categories": [{"name": c.name} for c in cats],
    }


@router.get("/api/blog")
async def list_posts(
    category: str = "",
    db: AsyncSession = Depends(get_db),
    limit: Annotated[int | None, Query(ge=1, le=100)] = None,
):
    """فهرست مقالات منتشرشده (جدیدترین اول) — برای صفحه /blog."""
    query = (
        select(BlogPost)
        .where(BlogPost.is_published.is_(True))
        .order_by(BlogPost.published_at.desc().nullslast(), BlogPost.id.desc())
    )
    if category:
        query = query.where(BlogPost.category == category)
    if limit is not None:
        query = query.limit(limit)
    rows = await db.scalars(query)
    return [post_dict(post) for post in rows]


@router.get("/api/blog/categories")
async def blog_categories(db: AsyncSession = Depends(get_db)):
    """دسته‌های فعال وبلاگ به‌همراه تعداد مقاله — از دیتابیس (مدیریت‌شده توسط مالک)."""
    _, published = await _category_counts(db)
    rows = (await db.execute(select(BlogCategory).order_by(BlogCategory.sort_order, BlogCategory.id))).scalars().all()
    known = {c.name for c in rows}

    out: list[dict] = []
    for c in rows:
        if not c.is_active or published.get(c.name, 0) == 0:
            continue
        out.append(
            {
                "id": c.id,
                "name": c.name,
                "slug": c.slug,
                "count": published.get(c.name, 0),
                "description": c.description or CATEGORY_DESC.get(c.name, ""),
            }
        )

    # دسته‌هایی که فقط روی مقاله‌های قدیمی هستند و هنوز رکورد ندارند
    for name, n in sorted(published.items(), key=lambda kv: (-kv[1], kv[0])):
        if name and name not in known:
            out.append(
                {
                    "id": None,
                    "name": name,
                    "slug": category_slug(name),
                    "count": n,
                    "description": CATEGORY_DESC.get(name, ""),
                }
            )
    return out


@router.get("/api/blog/{slug}")
async def get_post(slug: str, db: AsyncSession = Depends(get_db)):
    p = await db.scalar(select(BlogPost).where(BlogPost.slug == slug))
    if p is None or not p.is_published:
        raise HTTPException(404, "مقاله یافت نشد")
    return post_dict(p, full=True)


# ----------------------------- پنل ادمین -----------------------------


class PostIn(BaseModel):
    title: str
    body: str
    excerpt: str = ""
    category: str = ""
    slug: str | None = None
    seoTitle: str | None = None
    seoDescription: str | None = None
    isPublished: bool = False


class SeoAnalyzeIn(BaseModel):
    title: str = ""
    body: str = ""
    excerpt: str = ""
    seoTitle: str = ""
    seoDescription: str = ""
    category: str = ""


@router.post("/api/admin/blog/seo-analyze")
async def admin_seo_analyze(body: SeoAnalyzeIn, admin: User = Depends(require_permission("content"))):
    """بررسی متن (حتی پیش‌نویس) و برگرداندن درصد موفقیت سئو + نکات بهبود."""
    from app.services.seo import analyze_seo

    return analyze_seo(
        title=body.title,
        body=body.body,
        excerpt=body.excerpt,
        seo_title=body.seoTitle,
        seo_description=body.seoDescription,
        category=body.category,
    )


class CategoryIn(BaseModel):
    name: str
    description: str = ""
    slug: str | None = None
    sortOrder: int | None = None
    isActive: bool = True


class CategoryReorderIn(BaseModel):
    order: list[int]


@router.get("/api/admin/blog/categories")
async def admin_list_categories(
    admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    """همه دسته‌ها (حتی غیرفعال و بدون مقاله) با تعداد مقاله — مدیریت دسته‌بندی مالک."""
    all_counts, pub_counts = await _category_counts(db)
    rows = (
        (await db.execute(select(BlogCategory).order_by(BlogCategory.sort_order, BlogCategory.id)))
        .scalars()
        .all()
    )
    out = [category_dict(c, all_counts.get(c.name, 0), pub_counts.get(c.name, 0)) for c in rows]
    # دسته‌های یتیم (فقط روی مقاله‌ها) هم در پنل دیده شوند تا قابل پاکسازی باشند
    known = {c.name for c in rows}
    for name, n in all_counts.items():
        if name and name not in known:
            out.append(
                {
                    "id": None,
                    "name": name,
                    "slug": category_slug(name),
                    "description": CATEGORY_DESC.get(name, ""),
                    "count": n,
                    "publishedCount": pub_counts.get(name, 0),
                    "sortOrder": 999,
                    "isActive": True,
                }
            )
    return out


@router.post("/api/admin/blog/categories")
async def admin_create_category(
    body: CategoryIn, admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    """ساخت دسته‌بندی جدید — به‌صورت خودکار در ذخیره مقاله هم ساخته می‌شود."""
    name = (body.name or "").strip()[:40]
    if len(name) < 2:
        raise HTTPException(400, "نام دسته خیلی کوتاه است")
    if await db.scalar(select(BlogCategory).where(BlogCategory.name == name)) is not None:
        raise HTTPException(400, "دسته‌ای با این نام از قبل وجود دارد")
    last = await db.scalar(select(func.max(BlogCategory.sort_order)))
    cat = BlogCategory(
        name=name,
        slug=await _pick_slug(db, name, body.slug),
        description=(body.description or "").strip()[:300],
        sort_order=body.sortOrder if body.sortOrder is not None else int(last or -1) + 1,
        is_active=body.isActive,
    )
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return category_dict(cat)


@router.post("/api/admin/blog/categories/reorder")
async def admin_reorder_categories(
    body: CategoryReorderIn, admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    """ترتیب نمایش دسته‌ها را بر اساس آرایه‌ای از idها جابه‌جا می‌کند."""
    for idx, cid in enumerate(body.order):
        cat = await db.get(BlogCategory, cid)
        if cat is not None:
            cat.sort_order = idx
    await db.commit()
    return {"ok": True}


@router.patch("/api/admin/blog/categories/{cat_id}")
async def admin_update_category(
    cat_id: int,
    body: CategoryIn,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    """تغییر نام (اسلاگ و مقاله‌ها هم هماهنگ می‌شوند)، توضیح، ترتیب و فعال/غیرفعال."""
    cat = await db.get(BlogCategory, cat_id)
    if cat is None:
        raise HTTPException(404, "دسته یافت نشد")

    name = (body.name or "").strip()[:40]
    if len(name) < 2:
        raise HTTPException(400, "نام دسته خیلی کوتاه است")

    if name != cat.name:
        dup = await db.scalar(
            select(BlogCategory).where(BlogCategory.name == name, BlogCategory.id != cat_id)
        )
        if dup is not None:
            raise HTTPException(400, "دسته‌ای با این نام از قبل وجود دارد")
        old_name = cat.name
        cat.name = name
        cat.slug = await _pick_slug(db, name, body.slug, exclude_id=cat_id)
        for p in (await db.execute(select(BlogPost).where(BlogPost.category == old_name))).scalars().all():
            p.category = name

    if body.description is not None:
        cat.description = body.description.strip()[:300]
    if body.slug is not None and clean_slug(body.slug) and clean_slug(body.slug) != cat.slug:
        cat.slug = await _pick_slug(db, cat.name, body.slug, exclude_id=cat_id)
    if body.sortOrder is not None:
        cat.sort_order = int(body.sortOrder)
    cat.is_active = body.isActive
    await db.commit()

    all_counts, pub_counts = await _category_counts(db)
    return category_dict(cat, all_counts.get(cat.name, 0), pub_counts.get(cat.name, 0))


@router.delete("/api/admin/blog/categories/{cat_id}")
async def admin_delete_category(
    cat_id: int,
    moveTo: str = "",
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    """حذف دسته؛ اگر مقاله داشته باشد باید مقصد انتقال مقاله‌ها مشخص شود (moveTo)."""
    cat = await db.get(BlogCategory, cat_id)
    if cat is None:
        raise HTTPException(404, "دسته یافت نشد")

    posts = (
        (await db.execute(select(BlogPost).where(BlogPost.category == cat.name))).scalars().all()
    )
    moved = 0
    if posts:
        target = (moveTo or "").strip()
        if not target:
            raise HTTPException(400, f"این دسته {len(posts)} مقاله دارد؛ مقصد انتقال را انتخاب کنید.")
        if target == cat.name:
            raise HTTPException(400, "دسته مقصد با همان دسته یکی است")
        tgt = await ensure_category(db, target)
        for p in posts:
            p.category = tgt.name
        moved = len(posts)

    await db.delete(cat)
    await db.commit()
    return {"ok": True, "moved": moved}


@router.get("/api/admin/blog")
async def admin_list_posts(admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)):
    rows = (
        (await db.execute(select(BlogPost).order_by(BlogPost.id.desc()))).scalars().all()
    )
    return [post_dict(p) for p in rows]


@router.get("/api/admin/blog/{post_id}")
async def admin_get_post(
post_id: int, admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    """متن کامل مقاله برای فرم ویرایش (شامل پیش‌نویس‌ها)."""
    post = await db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(404, "مقاله یافت نشد")
    return post_dict(post, full=True)


@router.post("/api/admin/blog")
async def admin_create_post(
    body: PostIn, admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    title = body.title.strip()
    if len(title) < 5:
        raise HTTPException(400, "عنوان مقاله کوتاه است")
    if len(body.body.strip()) < 20:
        raise HTTPException(400, "متن مقاله خیلی کوتاه است")

    slug = (body.slug or slugify(title)).strip() or f"post-{int(datetime.now().timestamp())}"
    exists = await db.scalar(select(BlogPost).where(BlogPost.slug == slug))
    if exists:
        slug = f"{slug}-{int(datetime.now().timestamp()) % 100000}"

    cat = await ensure_category(db, body.category)

    post = BlogPost(
        title=title,
        slug=slug,
        body=body.body.strip(),
        excerpt=(body.excerpt or body.body.strip()[:180]).strip(),
        category=cat.name,
        seo_title=(body.seoTitle or title)[:160],
        seo_description=(body.seoDescription or body.body.strip()[:150])[:300],
        author_name=admin.full_name or "آفاق‌اپ",
        author_id=admin.id,
        is_published=body.isPublished,
        published_at=datetime.now(timezone.utc) if body.isPublished else None,
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)
    return post_dict(post, full=True)


class PostUpdate(PostIn):
    pass


class PublishIn(BaseModel):
    isPublished: bool


@router.post("/api/admin/blog/{post_id}/publish")
async def admin_toggle_publish(
    post_id: int,
    body: PublishIn,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    """انتشار/پیش‌نویس کردن مقاله بدون نیاز به فرستادن دوباره متن کامل."""
    post = await db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(404, "مقاله یافت نشد")
    post.is_published = body.isPublished
    if body.isPublished and not post.published_at:
        post.published_at = datetime.now(timezone.utc)
    await db.commit()
    return post_dict(post)


@router.put("/api/admin/blog/{post_id}")
async def admin_update_post(
    post_id: int,
    body: PostUpdate,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    post = await db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(404, "مقاله یافت نشد")

    cat = await ensure_category(db, body.category)
    post.title = body.title.strip()
    # اگر متن نیومده باشد (مثلاً فقط تغییر وضعیت انتشار) متن قبلی دست‌نخورده می‌ماند
    if body.body.strip():
        post.body = body.body.strip()
    post.excerpt = (body.excerpt or post.body.strip()[:180]).strip()
    post.category = cat.name
    if body.slug:
        post.slug = body.slug.strip()
    post.seo_title = (body.seoTitle or post.title)[:160]
    post.seo_description = (body.seoDescription or post.excerpt or post.body.strip()[:150])[:300]
    if body.isPublished and not post.is_published:
        post.published_at = datetime.now(timezone.utc)
    post.is_published = body.isPublished
    await db.commit()
    return post_dict(post, full=True)


@router.patch("/api/admin/blog/{post_id}")
async def admin_patch_post(
    post_id: int,
    body: PostUpdate,
    admin: User = Depends(require_permission("content")),
    db: AsyncSession = Depends(get_db),
):
    """PATCH مثل PUT عمل می‌کند (فرانت از patch استفاده می‌کند)."""
    return await admin_update_post(post_id, body, admin, db)


@router.delete("/api/admin/blog/{post_id}")
async def admin_delete_post(
    post_id: int, admin: User = Depends(require_permission("content")), db: AsyncSession = Depends(get_db)
):
    post = await db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(404, "مقاله یافت نشد")
    await db.delete(post)
    await db.commit()
    return {"ok": True}
