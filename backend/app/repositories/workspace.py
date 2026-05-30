from __future__ import annotations

import secrets
import string
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.workspace import Invitation, Project, Workspace, WorkspaceMember

# Unambiguous alphabet (no 0/O/1/I) for human-typeable invite codes.
_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class WorkspaceRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_by_id(self, workspace_id: uuid.UUID) -> Workspace | None:
        result = await self.session.execute(
            select(Workspace)
            .where(Workspace.id == workspace_id)
            .options(
                joinedload(Workspace.members),
                joinedload(Workspace.projects),
            )
        )
        return result.unique().scalar_one_or_none()

    async def get_by_slug(self, slug: str) -> Workspace | None:
        result = await self.session.execute(
            select(Workspace).where(Workspace.slug == slug)
        )
        return result.scalar_one_or_none()

    async def get_user_workspaces(self, user_id: uuid.UUID) -> list[tuple[Workspace, str]]:
        result = await self.session.execute(
            select(Workspace, WorkspaceMember.role)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .where(WorkspaceMember.user_id == user_id)
            .options(
                joinedload(Workspace.members),
                joinedload(Workspace.projects),
            )
        )
        rows = result.unique().all()
        return [(row[0], row[1]) for row in rows]

    async def get_members(self, workspace_id: uuid.UUID) -> list[WorkspaceMember]:
        from sqlalchemy.orm import selectinload

        result = await self.session.execute(
            select(WorkspaceMember)
            .where(WorkspaceMember.workspace_id == workspace_id)
            .options(selectinload(WorkspaceMember.user))
            .order_by(WorkspaceMember.joined_at.asc())
        )
        return list(result.scalars().all())

    async def get_member(
        self, workspace_id: uuid.UUID, user_id: uuid.UUID
    ) -> WorkspaceMember | None:
        result = await self.session.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.user_id == user_id,
            )
        )
        return result.scalar_one_or_none()

    async def update_member_role(self, member: WorkspaceMember, role: str) -> WorkspaceMember:
        member.role = role
        await self.session.flush()
        await self.session.refresh(member)
        return member

    async def remove_member(self, member: WorkspaceMember) -> None:
        await self.session.delete(member)
        await self.session.flush()

    async def get_by_invite_code(self, code: str) -> Workspace | None:
        result = await self.session.execute(
            select(Workspace)
            .where(Workspace.invite_code == code)
            .options(joinedload(Workspace.members), joinedload(Workspace.projects))
        )
        return result.unique().scalar_one_or_none()

    async def generate_invite_code(self, length: int = 8) -> str:
        """A unique, human-typeable code for the /join/<code> flow."""
        while True:
            code = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(length))
            if await self.get_by_invite_code(code) is None:
                return code

    async def create_workspace(
        self,
        name: str,
        slug: str,
        color: str,
        icon: str,
        plan: str,
        owner_id: uuid.UUID,
        invite_code: str | None = None,
        icon_kind: str = "letter",
        icon_name: str | None = None,
        image_url: str | None = None,
    ) -> Workspace:
        workspace = Workspace(
            name=name,
            slug=slug,
            color=color,
            icon=icon,
            icon_kind=icon_kind,
            icon_name=icon_name,
            image_url=image_url,
            plan=plan,
            owner_id=owner_id,
            invite_code=invite_code,
        )
        self.session.add(workspace)
        await self.session.flush()
        await self.session.refresh(workspace)
        return workspace

    # ── Invitations ──────────────────────────────────────────────────────────
    async def upsert_invitation(
        self, workspace_id: uuid.UUID, email: str, role: str, invited_by: uuid.UUID | None
    ) -> Invitation:
        existing = await self.get_invitation_for_email(workspace_id, email)
        if existing is not None:
            existing.role = role
            existing.status = "pending"
            existing.invited_by = invited_by
            await self.session.flush()
            return existing
        inv = Invitation(
            workspace_id=workspace_id, email=email.lower(), role=role,
            status="pending", invited_by=invited_by,
        )
        self.session.add(inv)
        await self.session.flush()
        await self.session.refresh(inv)
        return inv

    async def get_invitation_for_email(
        self, workspace_id: uuid.UUID, email: str
    ) -> Invitation | None:
        result = await self.session.execute(
            select(Invitation).where(
                Invitation.workspace_id == workspace_id,
                Invitation.email == email.lower(),
            )
        )
        return result.scalar_one_or_none()

    async def list_invitations(
        self, workspace_id: uuid.UUID, status: str = "pending"
    ) -> list[Invitation]:
        result = await self.session.execute(
            select(Invitation)
            .where(Invitation.workspace_id == workspace_id, Invitation.status == status)
            .order_by(Invitation.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_invitation(self, invitation_id: uuid.UUID) -> Invitation | None:
        return await self.session.get(Invitation, invitation_id)

    async def set_invitation_status(self, inv: Invitation, status: str) -> Invitation:
        inv.status = status
        await self.session.flush()
        return inv

    async def transfer_ownership(
        self, ws: Workspace, current_owner: WorkspaceMember, new_owner: WorkspaceMember
    ) -> None:
        current_owner.role = "admin"
        new_owner.role = "owner"
        ws.owner_id = new_owner.user_id
        await self.session.flush()

    async def add_member(
        self, workspace_id: uuid.UUID, user_id: uuid.UUID, role: str
    ) -> WorkspaceMember:
        member = WorkspaceMember(
            workspace_id=workspace_id,
            user_id=user_id,
            role=role,
        )
        self.session.add(member)
        await self.session.flush()
        await self.session.refresh(member)
        return member

    async def update_workspace(self, ws: Workspace, **kwargs: object) -> Workspace:
        for key, value in kwargs.items():
            if value is not None:
                setattr(ws, key, value)
        await self.session.flush()
        await self.session.refresh(ws)
        return ws

    async def delete_workspace(self, ws: Workspace) -> None:
        await self.session.delete(ws)
        await self.session.flush()

    async def get_projects(self, workspace_id: uuid.UUID) -> list[Project]:
        result = await self.session.execute(
            select(Project).where(Project.workspace_id == workspace_id)
        )
        return list(result.scalars().all())

    async def get_project(self, project_id: uuid.UUID) -> Project | None:
        result = await self.session.execute(
            select(Project).where(Project.id == project_id)
        )
        return result.scalar_one_or_none()

    async def create_project(
        self,
        name: str,
        color: str,
        workspace_id: uuid.UUID,
        created_by: uuid.UUID,
    ) -> Project:
        project = Project(
            name=name,
            color=color,
            workspace_id=workspace_id,
            created_by=created_by,
        )
        self.session.add(project)
        await self.session.flush()
        await self.session.refresh(project)
        return project

    async def update_project(self, project: Project, **kwargs: object) -> Project:
        for key, value in kwargs.items():
            if value is not None:
                setattr(project, key, value)
        await self.session.flush()
        await self.session.refresh(project)
        return project

    async def delete_project(self, project: Project) -> None:
        await self.session.delete(project)
        await self.session.flush()
