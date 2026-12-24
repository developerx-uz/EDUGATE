import uuid
from datetime import datetime
from sqlalchemy import String, Integer, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.core.config import get_local_now


class ClassSchedule(Base):
    """Har bir sinf (yoki smena) uchun alohida dars boshlanish/tugash vaqtlari."""
    __tablename__ = "class_schedules"
    __table_args__ = (
        UniqueConstraint("school_id", "class_name", name="uq_class_schedule_school_class"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("schools.id", ondelete="CASCADE"), nullable=False, index=True
    )
    class_name: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    shift_name: Mapped[str] = mapped_column(String(32), default="1-smena")
    school_start_time: Mapped[str] = mapped_column(String(10), nullable=False, default="08:00")
    school_end_time: Mapped[str] = mapped_column(String(10), nullable=False, default="13:00")
    late_threshold_minutes: Mapped[int] = mapped_column(Integer, default=15)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=get_local_now, onupdate=get_local_now)
