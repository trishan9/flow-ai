from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from sqlalchemy import delete, func, select

from app.api.v1.guards import ensure_member, ensure_permission
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.models.role import MemberRole, Role
from app.models.user import User
from app.repositories.workspace import WorkspaceRepository
from app.schemas.role import (
    AssignRoleRequest,
    CatalogResponse,
    MyPermissionsResponse,
    PermissionDef,
    RoleCreate,
    RoleResponse,
    RoleUpdate,
)
from app.services import permissions as perms
from app.services.audit import record_audit

router = APIRouter(tags=["roles"])


@router.get("/catalog", response_model=CatalogResponse)
async def permission_catalog() -> CatalogResponse:
    """The full permission catalog for building the role editor UI."""
    return CatalogResponse(permissions=[PermissionDef(**vars(p)) for p in perms.PERMISSIONS])


async def _counts(db, workspace_id: uuid.UUID) -> dict[uuid.UUID, int]:
    rows = (await db.execute(
        select(MemberRole.role_id, func.count()).where(
            MemberRole.workspace_id == workspace_id
        ).group_by(MemberRole.role_id)
    )).all()
    return {rid: int(c) for rid, c in rows}


async def _list_roles(db, workspace_id: uuid.UUID) -> list[RoleResponse]:
    await perms.seed_workspace_roles(db, workspace_id)  # idempotent
    roles = (await db.execute(
        select(Role).where(Role.workspace_id == workspace_id).order_by(Role.position.desc(), Role.created_at)
    )).scalars().all()
    counts = await _counts(db, workspace_id)
    return [
        RoleResponse(**{**vars(r), "member_count": counts.get(r.id, 0)})
        for r in roles
    ]


@router.get("", response_model=list[RoleResponse])
async def list_roles(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[RoleResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    return await _list_roles(db, workspace_id)


@router.get("/my-permissions", response_model=MyPermissionsResponse)
async def my_permissions(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> MyPermissionsResponse:
    """Everything the frontend needs to gate nav + pages for the current user."""
    user: User = current_user  # type: ignore[assignment]
    ws = await WorkspaceRepository(db).get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    await ensure_member(db, workspace_id, user)

    effective = await perms.permissions_for(db, ws, user.id)
    # The current user's own roles.
    my_roles = (await db.execute(
        select(Role).join(MemberRole, MemberRole.role_id == Role.id).where(
            MemberRole.workspace_id == workspace_id, MemberRole.user_id == user.id
        ).order_by(Role.position.desc())
    )).scalars().all()
    counts = await _counts(db, workspace_id)
    return MyPermissionsResponse(
        permissions=sorted(effective),
        is_owner=ws.owner_id == user.id,
        roles=[RoleResponse(**{**vars(r), "member_count": counts.get(r.id, 0)}) for r in my_roles],
    )


@router.get("/assignments")
async def role_assignments(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict[str, list[str]]:
    """Map of user_id -> [role_id] for the member-assignment UI."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    rows = (await db.execute(
        select(MemberRole.user_id, MemberRole.role_id).where(MemberRole.workspace_id == workspace_id)
    )).all()
    out: dict[str, list[str]] = {}
    for uid, rid in rows:
        out.setdefault(str(uid), []).append(str(rid))
    return out


@router.post("", response_model=RoleResponse, status_code=201)
async def create_role(
    body: RoleCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> RoleResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, "manage_roles")

    pos = int((await db.execute(
        select(func.coalesce(func.max(Role.position), 0)).where(Role.workspace_id == workspace_id)
    )).scalar_one())
    role = Role(
        workspace_id=workspace_id, name=body.name.strip(), color=body.color,
        permissions=perms.valid_keys(body.permissions), is_system=False, position=pos + 1,
    )
    db.add(role)
    await db.flush()
    await db.refresh(role)
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="created_role",
                       summary=f"Created the {role.name} role", object_type="role", object_id=role.id)
    return RoleResponse(**{**vars(role), "member_count": 0})


async def _get_role(db, workspace_id: uuid.UUID, role_id: uuid.UUID) -> Role:
    role = await db.get(Role, role_id)
    if role is None or role.workspace_id != workspace_id:
        raise NotFoundError("Role")
    return role


@router.patch("/{role_id}", response_model=RoleResponse)
async def update_role(
    role_id: uuid.UUID, body: RoleUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> RoleResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, "manage_roles")
    role = await _get_role(db, workspace_id, role_id)

    if body.name is not None:
        role.name = body.name.strip() or role.name
    if body.color is not None:
        role.color = body.color
    if body.permissions is not None:
        role.permissions = perms.valid_keys(body.permissions)
    if body.position is not None:
        role.position = body.position
    await db.flush()
    await db.refresh(role)
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="updated_role",
                       summary=f"Updated the {role.name} role", object_type="role", object_id=role.id)
    counts = await _counts(db, workspace_id)
    return RoleResponse(**{**vars(role), "member_count": counts.get(role.id, 0)})


@router.delete("/{role_id}", status_code=204)
async def delete_role(
    role_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, "manage_roles")
    role = await _get_role(db, workspace_id, role_id)
    if role.is_system:
        raise AppError("Preset roles can't be deleted - edit their permissions instead.", 422)
    await db.execute(delete(MemberRole).where(MemberRole.role_id == role_id))
    await db.delete(role)
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="deleted_role",
                       summary=f"Deleted the {role.name} role", object_type="role", object_id=role_id)


@router.post("/assign", status_code=204)
async def assign_role(
    body: AssignRoleRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, "manage_roles")
    await _get_role(db, workspace_id, body.role_id)
    repo = WorkspaceRepository(db)
    if await repo.get_member(workspace_id, body.user_id) is None:
        raise AppError("That user isn't a member of this workspace.", 422)
    exists = (await db.execute(
        select(MemberRole).where(
            MemberRole.workspace_id == workspace_id,
            MemberRole.user_id == body.user_id,
            MemberRole.role_id == body.role_id,
        )
    )).scalar_one_or_none()
    if exists is None:
        db.add(MemberRole(workspace_id=workspace_id, user_id=body.user_id, role_id=body.role_id))
        await db.flush()


@router.post("/unassign", status_code=204)
async def unassign_role(
    body: AssignRoleRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, "manage_roles")
    await db.execute(delete(MemberRole).where(
        MemberRole.workspace_id == workspace_id,
        MemberRole.user_id == body.user_id,
        MemberRole.role_id == body.role_id,
    ))
