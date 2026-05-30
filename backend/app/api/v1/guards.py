from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ForbiddenError
from app.repositories.workspace import WorkspaceRepository


async def ensure_member(db: AsyncSession, workspace_id: uuid.UUID, user: object) -> str:
    """Raise ForbiddenError unless `user` belongs to `workspace_id`. Returns role."""
    repo = WorkspaceRepository(db)
    member = await repo.get_member(workspace_id, user.id)  # type: ignore[attr-defined]
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")
    return member.role


async def ensure_permission(db: AsyncSession, workspace_id: uuid.UUID, user: object, permission: str):
    """Raise ForbiddenError unless `user` has `permission` in the workspace.
    Returns the workspace so callers can reuse it."""
    from app.services import permissions as perms

    repo = WorkspaceRepository(db)
    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise ForbiddenError("Workspace not found")
    if await repo.get_member(workspace_id, user.id) is None:  # type: ignore[attr-defined]
        raise ForbiddenError("You are not a member of this workspace")
    if not await perms.has_permission(db, ws, user.id, permission):  # type: ignore[attr-defined]
        raise ForbiddenError("You don't have permission to do that")
    return ws
