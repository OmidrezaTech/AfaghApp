"""مدارک ثبت‌نام اپراتور."""
from __future__ import annotations

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.base import TimestampMixin


class OperatorDocument(TimestampMixin, Base):
    """مدارک آپلودی اپراتور در ثبت‌نام (اجاره‌نامه/سند، مدارک فنی و...)."""

    __tablename__ = "operator_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # ownership_lease | ownership_deed | technical_cert | work_history | other
    doc_type: Mapped[str] = mapped_column(String(40))
    file_url: Mapped[str] = mapped_column(String(255))
    file_name: Mapped[str] = mapped_column(String(255), default="")
    note: Mapped[str] = mapped_column(String(300), default="")
