"""مدل‌های صفحه معرفی و وبلاگ (محتوای سایت برای سئو)."""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.base import TimestampMixin


class BlogPost(Base, TimestampMixin):
    """مقاله وبلاگ — عمومی و بدون نیاز به ورود، برای موتورهای جستجو."""

    __tablename__ = "blog_posts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(200), index=True)
    slug: Mapped[Optional[str]] = mapped_column(String(160), unique=True, index=True)
    # محتوای ساده markdown (سرفیک 2 و 3، بولت‌ها، پاراگراف)
    body: Mapped[str] = mapped_column(Text)
    excerpt: Mapped[str] = mapped_column(String(500), default="")
    category: Mapped[str] = mapped_column(String(40), default="عمومی", index=True)
    cover_image: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # متادیتای سئو (در صورت خالی بودن از title/excerpt استفاده می‌شود)
    seo_title: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    seo_description: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    author_name: Mapped[str] = mapped_column(String(80), default="آفاق‌اپ")
    author_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    @property
    def effective_slug(self) -> str:
        return self.slug or f"post-{self.id}"


class BlogCategory(Base, TimestampMixin):
    """دسته‌بندی وبلاگ — کاملاً دیتابیسی و قابل مدیریت توسط مالک (نه لیست ثابت کد)."""

    __tablename__ = "blog_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # نام فارسی دسته؛ مقاله‌ها با همین رشته به دسته وصل می‌شوند
    name: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    # اسلاگ لاتین صفحه دسته (/blog/category/<slug>) — با rename هم به‌روز می‌شود
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    # متن معرفی دسته که بالای صفحه دسته و در متادیتای سئو می‌آید
    description: Mapped[str] = mapped_column(String(300), default="")
    # ترتیب نمایش در منوی وبلاگ و فیلتر پنل
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # دسته غیرفعال در منوی عمومی نمایش داده نمی‌شود ولی مقاله‌هایش باقی می‌ماند
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)


class Announcement(Base, TimestampMixin):
    """اطلاعیه عمومی سایت (خبر مهم خدمات) — به همه کاربران نمایش داده می‌شود."""

    __tablename__ = "announcements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text, default="")
    # info | success | warn | danger — رنگ بنر
    level: Mapped[str] = mapped_column(String(10), default="info", index=True)
    # لینک اختیاری (مثلا صفحه خدمت یا مقاله)
    link: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    link_label: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    # اگر True، در صفحه عمومی (حتی بدون ورود) هم بنر بالای سایت دیده می‌شود
    is_public: Mapped[bool] = mapped_column(Boolean, default=True)
    # فقط برای این نقش‌ها؛ خالی = همه کاربران
    audience: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    starts_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    deadline_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    source_url: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    source_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    # تاریخ پایان نمایش (اختیاری)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
