"""دعوت‌نامه موسسه، قرارداد اپراتور و تقویم حضور."""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import BigInteger, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.base import TimestampMixin


class InstituteInvite(TimestampMixin, Base):
    """دعوت مدیر موسسه برای اپراتور - با کد دعوت + شرایط قرارداد.

    شرایط قرارداد (نوع پرداخت، کارمزد/حقوق، مزایا، ساعت کاری، مواد قانونی)
    روی همین رکورد ذخیره می‌شود و با پذیرش اپراتور به قرارداد رسمی تبدیل می‌شود.
    """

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

    # --- شرایط قرارداد (طبق قانون کار) ---
    # commission | salary
    pay_type: Mapped[str] = mapped_column(String(15), default="commission")
    commission_percent: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 0..100
    fixed_salary: Mapped[int | None] = mapped_column(BigInteger, nullable=True)     # تومان/ماه
    benefits: Mapped[str] = mapped_column(Text, default="")              # مزایا
    working_hours: Mapped[str] = mapped_column(String(200), default="")  # ساعت کاری موسسه
    legal_terms: Mapped[str] = mapped_column(Text, default="")           # مواد قانونی
    duration_months: Mapped[int | None] = mapped_column(Integer, nullable=True)   # مدت قرارداد (ماه)
    trial_days: Mapped[int | None] = mapped_column(Integer, nullable=True)        # دوره آزمایشی (روز)
    monthly_leave_days: Mapped[int | None] = mapped_column(Integer, nullable=True)  # مرخصی ماهانه (روز)


class InstituteContract(TimestampMixin, Base):
    """قرارداد همکاری اپراتور با موسسه — طبق قانون کار جمهوری اسلامی ایران.

    نوع پرداخت: commission (درصد کارمزد از هر کار) یا salary (حقوق ثابت ماهانه).
    با پذیرش دعوت، قرارداد «فعال» و با رد، «ردشده» می‌شود.
    """

    __tablename__ = "institute_contracts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    institute_id: Mapped[int] = mapped_column(
        ForeignKey("institutes.id", ondelete="CASCADE"), index=True
    )
    operator_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    invite_id: Mapped[int | None] = mapped_column(
        ForeignKey("institute_invites.id", ondelete="SET NULL"), nullable=True
    )
    # commission | salary
    pay_type: Mapped[str] = mapped_column(String(15), default="commission")
    commission_percent: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 0..100
    fixed_salary: Mapped[int | None] = mapped_column(BigInteger, nullable=True)     # تومان/ماه
    benefits: Mapped[str] = mapped_column(Text, default="")        # مزایا (ایاب‌ذهاب، بیمه، پاداش...)
    working_hours: Mapped[str] = mapped_column(String(200), default="")  # ساعت کاری موسسه
    legal_terms: Mapped[str] = mapped_column(Text, default="")     # مواد قانونی (قانون کار)
    duration_months: Mapped[int | None] = mapped_column(Integer, nullable=True)   # مدت قرارداد (ماه)
    trial_days: Mapped[int | None] = mapped_column(Integer, nullable=True)        # دوره آزمایشی (روز)
    monthly_leave_days: Mapped[int | None] = mapped_column(Integer, nullable=True)  # مرخصی ماهانه (روز)
    # pending | active | rejected | terminated | cancelled
    status: Mapped[str] = mapped_column(String(15), default="pending", index=True)
    invited_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class OperatorAttendance(TimestampMixin, Base):
    """تقویم مدیریتی حضور: هر روزِ هر اپراتور در موسسه.

    present = در موسسه | leave = مرخصی (اپراتور آزاد است) | off = روز تعطیل موسسه
    """

    __tablename__ = "operator_attendance"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    operator_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    institute_id: Mapped[int] = mapped_column(
        ForeignKey("institutes.id", ondelete="CASCADE"), index=True
    )
    day: Mapped[date] = mapped_column(Date, index=True)
    # present | leave | off   (leave = مرخصی تمام‌روز یا ساعتی)
    status: Mapped[str] = mapped_column(String(10), default="present")
    leave_from: Mapped[str | None] = mapped_column(String(5), nullable=True)  # مرخصی ساعتی: از (مثلا ۰۹)
    leave_to: Mapped[str | None] = mapped_column(String(5), nullable=True)    # مرخصی ساعتی: تا (مثلا ۱۲)
    note: Mapped[str] = mapped_column(String(300), default="")

    __table_args__ = (UniqueConstraint("operator_id", "day", name="uq_operator_day"),)
