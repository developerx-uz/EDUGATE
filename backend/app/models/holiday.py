import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.core.config import get_local_now


class Holiday(Base):
    """Davlat bayramlari (school_id=NULL), ta'tillar va maktabga xos dam olish kunlari."""
    __tablename__ = "holidays"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("schools.id", ondelete="CASCADE"), nullable=True, index=True
    )
    date_str: Mapped[str] = mapped_column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    holiday_type: Mapped[str] = mapped_column(String(32), default="BREAK")  # STATE_HOLIDAY | BREAK | CLOSURE
    created_at: Mapped[datetime] = mapped_column(DateTime, default=get_local_now)
