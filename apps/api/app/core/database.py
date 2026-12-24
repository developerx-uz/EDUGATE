from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase
from app.core.config import settings


class Base(DeclarativeBase):
    pass


# SQLite va Supabase/PostgreSQL (Session yoki Transaction pooler) uchun mos ulanish sozlamalari
db_url = settings.async_database_url
connect_args: dict = {}
if settings.is_sqlite:
    connect_args["check_same_thread"] = False
elif "supabase.com" in db_url or "supabase.co" in db_url:
    connect_args["ssl"] = "require"
    if ":6543" in db_url:
        connect_args["statement_cache_size"] = 0

engine = create_async_engine(
    db_url,
    echo=settings.DEBUG,
    future=True,
    pool_pre_ping=True,
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
    class_=AsyncSession
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()

