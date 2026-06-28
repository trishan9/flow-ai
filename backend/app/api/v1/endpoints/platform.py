from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.dependencies import DbDep
from app.services.platform import get_platform_settings

router = APIRouter(tags=["platform"])


class PlatformStatus(BaseModel):
    signups_enabled: bool
    maintenance_message: str


@router.get("/status", response_model=PlatformStatus)
async def platform_status(db: DbDep) -> PlatformStatus:
    """Public platform flags: whether signups are open and the maintenance
    banner text (empty = no banner). Consumed by the signup page and app shell."""
    settings = await get_platform_settings(db)
    return PlatformStatus(
        signups_enabled=bool(settings["signups_enabled"]),
        maintenance_message=str(settings["maintenance_message"] or ""),
    )
