from __future__ import annotations

import re
import secrets
import uuid

from fastapi import APIRouter

from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.models.user import User
from app.repositories.notification import NotificationRepository
from app.repositories.user import UserRepository
from app.repositories.workspace import WorkspaceRepository
from app.services import limits
from app.services.audit import record_audit
from app.services.auth.email import send_workspace_invite_email
from app.services.auth.password import hash_password
from app.schemas.workspace import (
    InviteCodeResponse,
    InviteCreate,
    InviteResponse,
    JoinPreview,
    MemberRoleUpdate,
    PendingInvite,
    ProjectCreate,
    ProjectResponse,
    TransferOwnership,
    WorkspaceCreate,
    WorkspaceMemberResponse,
    WorkspaceResponse,
    WorkspaceSettingsResponse,
    WorkspaceSettingsUpdate,
    WorkspaceUpdate,
)

router = APIRouter(tags=["workspaces"])

_OWNER_ROLES = {"owner"}
_ADMIN_ROLES = {"owner", "admin"}


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower().strip()).strip("-")
    return slug[:50] or "workspace"


async def _unique_slug(repo: WorkspaceRepository, name: str) -> str:
    base = _slugify(name)
    slug = base
    counter = 2
    while await repo.get_by_slug(slug) is not None:
        slug = f"{base}-{counter}"
        counter += 1
    return slug


def _workspace_response(ws, role: str) -> WorkspaceResponse:
    # Only owners/admins need the invite code; members still see it so they can
    # share, but viewers don't. Keep it simple: expose to everyone in the row.
    return WorkspaceResponse(
        id=ws.id,
        name=ws.name,
        slug=ws.slug,
        color=ws.color,
        icon=ws.icon,
        icon_kind=ws.icon_kind or "letter",
        icon_name=ws.icon_name,
        image_url=ws.image_url,
        plan=ws.plan,
        role=role,
        members_count=len(ws.members),
        projects_count=len(ws.projects),
        invite_code=ws.invite_code,
        owner_id=ws.owner_id,
        created_at=ws.created_at,
    )


def _apply_icon(ws, body) -> None:
    """Translate an icon selection (letter/lucide/image) onto the workspace.

    Set directly on the ORM object so None-clears persist (the repo's
    update_workspace skips None kwargs)."""
    kind = getattr(body, "icon_kind", None)
    if kind is None:
        return
    ws.icon_kind = kind
    if kind == "lucide":
        ws.icon_name = getattr(body, "icon_name", None)
        ws.image_url = None
    elif kind == "image":
        ws.image_url = getattr(body, "image_url", None)
        ws.icon_name = None
    else:  # letter
        ws.icon_name = None
        ws.image_url = None


@router.get("", response_model=list[WorkspaceResponse])
async def list_workspaces(current_user: CurrentUser, db: DbDep) -> list[WorkspaceResponse]:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    pairs = await repo.get_user_workspaces(user.id)
    return [_workspace_response(ws, role) for ws, role in pairs]


@router.post("", response_model=WorkspaceResponse, status_code=201)
async def create_workspace(
    body: WorkspaceCreate,
    current_user: CurrentUser,
    db: DbDep,
) -> WorkspaceResponse:
    from app.services.billing.plans import PLANS
    from app.services.platform import get_platform_setting

    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    slug = await _unique_slug(repo, body.name)
    letter = body.name.strip()[0].upper() if body.name.strip() else "W"
    code = await repo.generate_invite_code()

    # Admin-configurable default plan for new workspaces (Platform Settings).
    default_plan = await get_platform_setting(db, "default_plan")
    if default_plan not in PLANS:
        default_plan = "free"

    kind = body.icon_kind or "letter"
    ws = await repo.create_workspace(
        name=body.name,
        slug=slug,
        color=body.color,
        icon=letter,
        icon_kind=kind,
        icon_name=body.icon_name if kind == "lucide" else None,
        image_url=body.image_url if kind == "image" else None,
        plan=default_plan,
        owner_id=user.id,
        invite_code=code,
    )
    await repo.add_member(workspace_id=ws.id, user_id=user.id, role="owner")

    # Reload so members/projects are populated
    ws = await repo.get_by_id(ws.id)
    return _workspace_response(ws, "owner")


@router.get("/{workspace_id}", response_model=WorkspaceResponse)
async def get_workspace(
    workspace_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> WorkspaceResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")

    return _workspace_response(ws, member.role)


@router.patch("/{workspace_id}", response_model=WorkspaceResponse)
async def update_workspace(
    workspace_id: uuid.UUID,
    body: WorkspaceUpdate,
    current_user: CurrentUser,
    db: DbDep,
) -> WorkspaceResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can update a workspace")

    updates: dict[str, object] = {}
    if body.name is not None:
        updates["name"] = body.name
        # Keep the letter glyph in sync with the name so a "letter" avatar stays right.
        updates["icon"] = body.name.strip()[0].upper() if body.name.strip() else ws.icon
    if body.color is not None:
        updates["color"] = body.color
    if body.plan is not None:
        updates["plan"] = body.plan
    _apply_icon(ws, body)

    ws = await repo.update_workspace(ws, **updates)
    if body.name is not None:
        await record_audit(db, workspace_id=ws.id, actor=user, verb="renamed_workspace",
                           summary=f"Renamed the workspace to “{body.name}”")
    # Reload to get accurate member/project counts after update
    ws = await repo.get_by_id(ws.id)
    return _workspace_response(ws, member.role)


@router.delete("/{workspace_id}", status_code=204)
async def delete_workspace(
    workspace_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _OWNER_ROLES:
        raise ForbiddenError("Only the owner can delete a workspace")

    await repo.delete_workspace(ws)


@router.get("/{workspace_id}/settings", response_model=WorkspaceSettingsResponse)
async def get_workspace_settings(
    workspace_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> WorkspaceSettingsResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")

    return WorkspaceSettingsResponse(settings=ws.settings or {})


@router.patch("/{workspace_id}/settings", response_model=WorkspaceSettingsResponse)
async def update_workspace_settings(
    workspace_id: uuid.UUID,
    body: WorkspaceSettingsUpdate,
    current_user: CurrentUser,
    db: DbDep,
) -> WorkspaceSettingsResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can change workspace settings")

    # Shallow-merge the incoming keys into the stored settings. Reassign a new
    # dict so SQLAlchemy detects the change (in-place JSONB mutation isn't tracked).
    merged = {**(ws.settings or {}), **body.settings}
    ws = await repo.update_workspace(ws, settings=merged)
    await record_audit(db, workspace_id=ws.id, actor=user, verb="updated_settings",
                       summary=f"Updated workspace settings ({', '.join(body.settings.keys())})",
                       meta={"sections": list(body.settings.keys())})
    return WorkspaceSettingsResponse(settings=ws.settings or {})


@router.get("/{workspace_id}/projects", response_model=list[ProjectResponse])
async def list_workspace_projects(
    workspace_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> list[ProjectResponse]:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")

    projects = await repo.get_projects(workspace_id)
    return [ProjectResponse.model_validate(p) for p in projects]


@router.post("/{workspace_id}/projects", response_model=ProjectResponse, status_code=201)
async def create_project(
    workspace_id: uuid.UUID,
    body: ProjectCreate,
    current_user: CurrentUser,
    db: DbDep,
) -> ProjectResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")
    if member.role == "viewer":
        raise ForbiddenError("Viewers cannot create projects")

    # Enforce the plan's project limit from the database.
    await limits.ensure_project(db, ws)

    project = await repo.create_project(
        name=body.name,
        color=body.color,
        workspace_id=workspace_id,
        created_by=user.id,
    )
    return ProjectResponse.model_validate(project)


@router.get("/{workspace_id}/members", response_model=list[WorkspaceMemberResponse])
async def list_workspace_members(
    workspace_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> list[WorkspaceMemberResponse]:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    member = await repo.get_member(workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")

    members = await repo.get_members(workspace_id)
    return [
        WorkspaceMemberResponse(
            user_id=m.user_id,
            role=m.role,
            joined_at=m.joined_at,
            name=getattr(m.user, "name", None),
            email=getattr(m.user, "email", None),
            avatar_url=getattr(m.user, "avatar_url", None),
        )
        for m in members
    ]


@router.patch("/{workspace_id}/members/{user_id}", response_model=WorkspaceMemberResponse)
async def update_member_role(
    workspace_id: uuid.UUID,
    user_id: uuid.UUID,
    body: MemberRoleUpdate,
    current_user: CurrentUser,
    db: DbDep,
) -> WorkspaceMemberResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    actor = await repo.get_member(workspace_id, user.id)
    if actor is None or actor.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can change roles")

    target = await repo.get_member(workspace_id, user_id)
    if target is None:
        raise NotFoundError("Member")
    if target.role == "owner":
        raise ForbiddenError("The workspace owner's role cannot be changed")

    target = await repo.update_member_role(target, body.role)
    target_user = await db.get(User, user_id)
    target_label = (getattr(target_user, "name", None) or getattr(target_user, "email", None) or "a member")
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="changed_role",
                       summary=f"Changed {target_label}’s role to {body.role}",
                       object_type="member", object_id=user_id)
    if user_id != user.id:
        await NotificationRepository(db).create(
            workspace_id=workspace_id, user_id=user_id, actor_id=user.id, type="system",
            title=f"Your role is now {body.role}",
            body=f"{user.name or user.email} updated your workspace role.",
        )
    return WorkspaceMemberResponse.model_validate(target)


@router.delete("/{workspace_id}/members/{user_id}", status_code=204)
async def remove_member(
    workspace_id: uuid.UUID,
    user_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)

    actor = await repo.get_member(workspace_id, user.id)
    if actor is None or actor.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can remove members")

    target = await repo.get_member(workspace_id, user_id)
    if target is None:
        raise NotFoundError("Member")
    if target.role == "owner":
        raise ForbiddenError("The workspace owner cannot be removed")

    target_user = await db.get(User, user_id)
    target_label = (getattr(target_user, "name", None) or getattr(target_user, "email", None) or "a member")
    await repo.remove_member(target)
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="removed_member",
                       summary=f"Removed {target_label} from the workspace",
                       object_type="member", object_id=user_id)


async def _ensure_invite_code(repo: WorkspaceRepository, ws) -> str:
    """Workspaces created before invite codes existed get one on first access."""
    if not ws.invite_code:
        ws.invite_code = await repo.generate_invite_code()
        await repo.update_workspace(ws, invite_code=ws.invite_code)
    return ws.invite_code


def _join_link(code: str) -> str:
    return f"{settings.frontend_url}/join/{code}"


@router.get("/{workspace_id}/invites", response_model=InviteCodeResponse)
async def get_invite_code(
    workspace_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> InviteCodeResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    member = await repo.get_member(workspace_id, user.id)
    if member is None:
        raise ForbiddenError("You are not a member of this workspace")
    code = await _ensure_invite_code(repo, ws)
    return InviteCodeResponse(invite_code=code, invite_link=_join_link(code))


@router.post("/{workspace_id}/invites/reset-code", response_model=InviteCodeResponse)
async def reset_invite_code(
    workspace_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> InviteCodeResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can reset the invite code")
    new_code = await repo.generate_invite_code()
    await repo.update_workspace(ws, invite_code=new_code)
    return InviteCodeResponse(invite_code=new_code, invite_link=_join_link(new_code))


@router.get("/{workspace_id}/invites/pending", response_model=list[PendingInvite])
async def list_pending_invites(
    workspace_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> list[PendingInvite]:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can view invitations")
    return [PendingInvite.model_validate(i) for i in await repo.list_invitations(workspace_id)]


@router.post("/{workspace_id}/invites", response_model=InviteResponse, status_code=201)
async def create_invites(
    workspace_id: uuid.UUID,
    body: InviteCreate,
    current_user: CurrentUser,
    db: DbDep,
) -> InviteResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    user_repo = UserRepository(db)
    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can invite members")

    code = await _ensure_invite_code(repo, ws)
    emails = []
    seen = set()
    for raw in body.emails:
        e = raw.strip().lower()
        if e and "@" in e and e not in seen:
            seen.add(e)
            emails.append(e)

    # Don't re-invite people who are already members.
    new_emails: list[str] = []
    for e in emails:
        existing_user = await user_repo.get_by_email(e)
        if existing_user and await repo.get_member(workspace_id, existing_user.id):
            continue
        new_emails.append(e)

    if new_emails:
        # Early seat check so admins get a clear error before any emails go out.
        await limits.ensure_seat(db, ws, adding=len(new_emails))

    inviter = user.name or user.email
    created_accounts = 0
    for e in new_emails:
        target = await user_repo.get_by_email(e)
        temp_password: str | None = None
        if target is None:
            temp_password = secrets.token_urlsafe(9)
            target = await user_repo.create_user(
                email=e, name=None, password_hash=hash_password(temp_password), is_verified=False
            )
            created_accounts += 1
        await repo.upsert_invitation(workspace_id, e, body.role, user.id)
        send_workspace_invite_email(
            to=e, workspace_name=ws.name, inviter=inviter,
            join_url=_join_link(code), invite_code=code, temp_password=temp_password,
        )

    if new_emails:
        await record_audit(
            db, workspace_id=ws.id, actor=user, verb="invited_members",
            summary=f"Invited {len(new_emails)} {body.role}{'s' if len(new_emails) > 1 else ''}",
            meta={"emails": new_emails, "role": body.role},
        )
    return InviteResponse(
        invite_link=_join_link(code), invite_code=code, role=body.role,
        invited=len(new_emails), created_accounts=created_accounts,
    )


@router.delete("/{workspace_id}/invites/{invitation_id}", status_code=204)
async def revoke_invite(
    workspace_id: uuid.UUID, invitation_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    member = await repo.get_member(workspace_id, user.id)
    if member is None or member.role not in _ADMIN_ROLES:
        raise ForbiddenError("Only owners and admins can revoke invitations")
    inv = await repo.get_invitation(invitation_id)
    if inv is None or inv.workspace_id != workspace_id:
        raise NotFoundError("Invitation")
    await repo.set_invitation_status(inv, "revoked")


# ── Join by code (the /join/<code> flow) ─────────────────────────────────────

@router.get("/join/{code}/preview", response_model=JoinPreview)
async def join_preview(code: str, current_user: CurrentUser, db: DbDep) -> JoinPreview:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    ws = await repo.get_by_invite_code(code.strip().upper())
    if ws is None:
        raise NotFoundError("Invite")
    already = await repo.get_member(ws.id, user.id) is not None
    return JoinPreview(
        id=ws.id, name=ws.name, icon=ws.icon, icon_kind=ws.icon_kind or "letter",
        icon_name=ws.icon_name, image_url=ws.image_url, color=ws.color,
        members_count=len(ws.members), already_member=already,
    )


@router.post("/join/{code}", response_model=WorkspaceResponse)
async def join_by_code(code: str, current_user: CurrentUser, db: DbDep) -> WorkspaceResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    ws = await repo.get_by_invite_code(code.strip().upper())
    if ws is None:
        raise NotFoundError("Invite")

    # Capture primitives up front - later flushes (add_member, audit) can expire
    # these ORM attributes, and re-reading them lazily would need async IO.
    ws_id = ws.id
    ws_owner_id = ws.owner_id
    ws_name = ws.name
    actor_label = user.name or user.email

    existing = await repo.get_member(ws.id, user.id)
    if existing is not None:
        return _workspace_response(ws, existing.role)

    # Honour the role from a pending email invitation, if any.
    role = "member"
    invite = await repo.get_invitation_for_email(ws.id, user.email)
    if invite is not None and invite.status == "pending":
        role = invite.role

    await limits.ensure_seat(db, ws, adding=1)
    await repo.add_member(workspace_id=ws.id, user_id=user.id, role=role)
    if invite is not None:
        await repo.set_invitation_status(invite, "accepted")
    await record_audit(
        db, workspace_id=ws_id, actor=user, verb="joined_workspace",
        summary=f"{actor_label} joined the workspace",
    )
    # Notify the workspace owner that someone joined.
    if ws_owner_id and ws_owner_id != user.id:
        await NotificationRepository(db).create(
            workspace_id=ws_id, user_id=ws_owner_id, actor_id=user.id, type="system",
            title=f"{actor_label} joined {ws_name}",
            body="Say hello and get them started.",
        )
    # Drop the identity-mapped row so the reload reflects the new member count.
    db.expire_all()
    ws = await repo.get_by_id(ws_id)
    return _workspace_response(ws, role)


# ── Transfer ownership ───────────────────────────────────────────────────────

@router.post("/{workspace_id}/transfer-ownership", response_model=WorkspaceResponse)
async def transfer_ownership(
    workspace_id: uuid.UUID, body: TransferOwnership, current_user: CurrentUser, db: DbDep
) -> WorkspaceResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = WorkspaceRepository(db)
    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")

    owner_member = await repo.get_member(workspace_id, user.id)
    if owner_member is None or owner_member.role != "owner":
        raise ForbiddenError("Only the current owner can transfer ownership")
    if body.user_id == user.id:
        raise AppError("You already own this workspace.", 422)

    new_owner = await repo.get_member(workspace_id, body.user_id)
    if new_owner is None:
        raise NotFoundError("Member")

    await repo.transfer_ownership(ws, owner_member, new_owner)
    target_user = await db.get(User, body.user_id)
    label = getattr(target_user, "name", None) or getattr(target_user, "email", None) or "a member"
    await record_audit(
        db, workspace_id=ws.id, actor=user, verb="transferred_ownership",
        summary=f"Transferred workspace ownership to {label}",
        object_type="member", object_id=body.user_id,
    )
    ws = await repo.get_by_id(ws.id)
    return _workspace_response(ws, "admin")
