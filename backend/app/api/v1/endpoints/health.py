from fastapi import APIRouter
from sqlalchemy import text

from app.core.config import settings
from app.core.dependencies import DbDep
from app.schemas.common import HealthResponse

router = APIRouter()


@router.get("", response_model=HealthResponse, summary="Health check")
async def health_check(db: DbDep) -> HealthResponse:
    try:
        await db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "error"

    return HealthResponse(status="ok", db=db_status, version=settings.app_version)
