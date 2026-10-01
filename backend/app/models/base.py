from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Integer, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class SoftDeleteMixin:
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


def Money():
    """ monetary column in IRR (bigint) """
    return mapped_column(BigInteger, default=0)


def Pct():
    return mapped_column(Numeric(5, 2), default=0)


def Fk(target: str, **kwargs):
    from sqlalchemy import ForeignKey

    return mapped_column(ForeignKey(target, ondelete="CASCADE"), **kwargs)


def IdPk():
    return mapped_column(Integer, primary_key=True, index=True)
