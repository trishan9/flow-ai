from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import NotFoundError
from app.models.task import Task
from app.models.user import User
from app.repositories.workspace import WorkspaceRepository

router = APIRouter(tags=["people"])


class PublicProfile(BaseModel):
    """What a teammate may see about another member of the same workspace.
    Deliberately excludes preferences, superadmin status and anything security
    related - this is a colleague card, not an admin view."""

    id: uuid.UUID
    name: str | None
    email: str | None
    avatar_url: str | None
    cover_url: str | None
    job_title: str | None
    bio: str | None
    location: str | None
    role: str | None
    joined_at: datetime | None
    # Light activity signal, scoped to the workspace being viewed.
    open_tasks: int = 0
    completed_tasks: int = 0
    is_self: bool = False


@router.get("/{user_id}/profile", response_model=PublicProfile)
async def get_member_profile(
    user_id: uuid.UUID, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> PublicProfile:
    """A workspace member's public profile. Both the viewer and the target must
    belong to `workspace_id`, so this can never be used to enumerate strangers."""
    viewer: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, viewer)

    repo = WorkspaceRepository(db)
    membership = await repo.get_member(workspace_id, user_id)
    if membership is None:
        raise NotFoundError("Member")

    target = await db.get(User, user_id)
    if target is None:
        raise NotFoundError("Member")

    # Two conditional counts in one pass - simpler (and faster) than grouping on
    # a computed boolean, which Postgres rejects unless it's repeated verbatim.
    done_count, open_count = (await db.execute(
        select(
            func.count().filter(Task.status == "completed"),
            func.count().filter(Task.status != "completed"),
        ).where(Task.workspace_id == workspace_id, Task.assignee_id == user_id)
    )).one()

    return PublicProfile(
        id=target.id,
        name=target.name,
        email=target.email,
        avatar_url=target.avatar_url,
        cover_url=target.cover_url,
        job_title=target.job_title,
        bio=target.bio,
        location=target.location,
        role=membership.role,
        joined_at=membership.joined_at,
        open_tasks=int(open_count or 0),
        completed_tasks=int(done_count or 0),
        is_self=target.id == viewer.id,
    )
