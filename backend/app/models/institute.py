"""دعوت‌نامه موسسه."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.base import TimestampMixin


class InstituteInvite(TimestampMixin, Base):
    """دعوت مدیر موسسه برای اپراتور - با کد دعوت."""

    __tablename__ = "institute_invites"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    institute_id: Mapped[int] = mapped_column(
        ForeignKey("institutes.id", ondelete="CASCADE"), index=True
    )
    invited_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    phone: Mapped[str] = mapped_column(String(15), index=True)
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    # pending | accepted | rejected | cancelled
    status: Mapped[str] = mapped_column(String(15), default="pending")
    responded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
