from __future__ import annotations

import uuid

from fastapi import APIRouter, Query

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.models.user import User
from app.repositories.notification import ActivityRepository
from app.schemas.notification import ActivityResponse

router = APIRouter(tags=["activity"])


@router.get("", response_model=list[ActivityResponse])
async def list_activity(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    object_id: uuid.UUID | None = None,
    limit: int = Query(20, le=100),
    offset: int = 0,
) -> list[ActivityResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await ActivityRepository(db).list(workspace_id, object_id=object_id, limit=limit, offset=offset)
    return [ActivityResponse.model_validate(a) for a in items]
