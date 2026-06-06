from __future__ import annotations

import uuid

from fastapi import APIRouter

from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.user import User
from app.repositories.workspace import WorkspaceRepository
from app.schemas.workspace import ProjectResponse, ProjectUpdate

router = APIRouter(tags=["projects"])

_ADMIN_ROLES = {"owner", "admin"}


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> ProjectResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    project = await repo.get_project(project_id)
    if project is None:
        raise NotFoundError("Project")

    member = await repo.get_member(project.workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")

    return ProjectResponse.model_validate(project)


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: uuid.UUID,
    body: ProjectUpdate,
    current_user: CurrentUser,
    db: DbDep,
) -> ProjectResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    project = await repo.get_project(project_id)
    if project is None:
        raise NotFoundError("Project")

    member = await repo.get_member(project.workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")

    updates: dict[str, object] = {}
    if body.name is not None:
        updates["name"] = body.name
    if body.color is not None:
        updates["color"] = body.color

    project = await repo.update_project(project, **updates)
    return ProjectResponse.model_validate(project)


@router.delete("/{project_id}", status_code=204)
async def delete_project(
    project_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    project = await repo.get_project(project_id)
    if project is None:
        raise NotFoundError("Project")

    member = await repo.get_member(project.workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can delete a project")

    await repo.delete_project(project)
