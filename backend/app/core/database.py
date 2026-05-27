from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings


def _async_url(url: str) -> str:
    return url.replace("postgresql://", "postgresql+asyncpg://", 1)


# Supabase pooler notes: session mode (port 5432) caps clients at 15 and dead
# clients clog slots; transaction mode (port 6543) multiplexes freely but
# forbids prepared-statement caching (pgbouncer reuses server connections
# across clients). We disable both asyncpg's and SQLAlchemy's statement caches
# so the engine is safe on either port, and keep a warm pool so requests never
# pay the ~1-2s TLS+auth handshake to the remote pooler.
# pool_pre_ping is OFF on purpose: the DB is ~550ms away, so the ping would add
# half a second to EVERY request. pool_recycle keeps connections fresh instead.
engine = create_async_engine(
    _async_url(settings.db_url),
    pool_size=8,
    max_overflow=4,
    pool_recycle=900,
    pool_timeout=30,
    pool_use_lifo=True,
    connect_args={
        "statement_cache_size": 0,
        "prepared_statement_cache_size": 0,
    },
    echo=settings.debug,
)

AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
