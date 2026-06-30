from __future__ import annotations

import time

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.platform import PlatformSetting

# Every known platform setting with its default. Unknown keys are rejected on
# write so the settings table can't silently accumulate typos.
DEFAULTS: dict[str, object] = {
    # When false, POST /auth/register returns 403 - existing users can still sign in.
    "signups_enabled": True,
    # Non-empty → shown as a banner across the workspace app.
    "maintenance_message": "",
    # Default plan assigned to newly created workspaces.
    "default_plan": "free",
}

# Settings are read on every signup, workspace creation, and app-shell mount,
# and the DB is ~550ms away - so reads are served from a short in-process cache.
# Writes refresh it immediately, so admins always see their own change land.
# In-process by design (single uvicorn process today): with multiple processes
# a change becomes visible elsewhere within the TTL; move to Redis if that ever
# stops being acceptable.
_CACHE_TTL = 60.0
_cache: tuple[float, dict[str, object]] | None = None


def invalidate_platform_cache() -> None:
    """Drop the cached settings (used by writes and tests)."""
    global _cache
    _cache = None


async def get_platform_settings(db: AsyncSession) -> dict[str, object]:
    """All platform settings, with defaults filled in for unset keys."""
    global _cache
    now = time.monotonic()
    if _cache is not None and now - _cache[0] < _CACHE_TTL:
        return dict(_cache[1])
    rows = (await db.execute(select(PlatformSetting))).scalars().all()
    stored = {r.key: r.value for r in rows}
    merged = {key: stored.get(key, default) for key, default in DEFAULTS.items()}
    _cache = (now, merged)
    return dict(merged)


async def get_platform_setting(db: AsyncSession, key: str) -> object:
    return (await get_platform_settings(db)).get(key, DEFAULTS.get(key))


async def update_platform_settings(db: AsyncSession, values: dict[str, object]) -> dict[str, object]:
    """Upsert the given settings. Unknown keys raise ValueError."""
    unknown = set(values) - set(DEFAULTS)
    if unknown:
        raise ValueError(f"Unknown settings: {', '.join(sorted(unknown))}")
    for key, value in values.items():
        row = await db.get(PlatformSetting, key)
        if row is None:
            db.add(PlatformSetting(key=key, value=value))
        else:
            row.value = value
    await db.commit()
    invalidate_platform_cache()
    return await get_platform_settings(db)
