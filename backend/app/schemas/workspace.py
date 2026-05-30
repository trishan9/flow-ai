from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class WorkspaceIcon(BaseModel):
    """Optional avatar selection shared by create/update. icon_kind is one of
    letter | lucide | image."""

    icon_kind: str | None = Field(default=None, pattern="^(letter|lucide|image)$")
    icon_name: str | None = Field(default=None, max_length=60)
    image_url: str | None = Field(default=None, max_length=500)


class WorkspaceCreate(WorkspaceIcon):
    name: str = Field(min_length=1, max_length=100)
    color: str = "#15803d"


class WorkspaceUpdate(WorkspaceIcon):
    name: str | None = None
    color: str | None = None
    plan: str | None = None


class WorkspaceMemberResponse(BaseModel):
    user_id: uuid.UUID
    role: str
    joined_at: datetime
    name: str | None = None
    email: str | None = None
    avatar_url: str | None = None

    model_config = ConfigDict(from_attributes=True)


class MemberRoleUpdate(BaseModel):
    role: str = Field(pattern="^(owner|admin|member|viewer)$")


class InviteCreate(BaseModel):
    emails: list[str] = Field(default_factory=list)
    role: str = Field(default="member", pattern="^(admin|member|viewer)$")


class InviteResponse(BaseModel):
    invite_link: str
    invite_code: str
    role: str
    invited: int = 0
    created_accounts: int = 0


class PendingInvite(BaseModel):
    id: uuid.UUID
    email: str
    role: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class InviteCodeResponse(BaseModel):
    invite_code: str
    invite_link: str


class TransferOwnership(BaseModel):
    user_id: uuid.UUID


class JoinPreview(BaseModel):
    """Public-ish info shown on the /join/<code> page before a user commits."""

    id: uuid.UUID
    name: str
    icon: str
    icon_kind: str
    icon_name: str | None = None
    image_url: str | None = None
    color: str
    members_count: int
    already_member: bool = False


class WorkspaceResponse(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    color: str
    icon: str
    icon_kind: str = "letter"
    icon_name: str | None = None
    image_url: str | None = None
    plan: str
    role: str
    members_count: int
    projects_count: int
    invite_code: str | None = None
    owner_id: uuid.UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class WorkspaceSettingsResponse(BaseModel):
    settings: dict = Field(default_factory=dict)


class WorkspaceSettingsUpdate(BaseModel):
    """Shallow-merged into the workspace's existing settings JSON."""

    settings: dict = Field(default_factory=dict)


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    color: str = "#15803d"


class ProjectUpdate(BaseModel):
    name: str | None = None
    color: str | None = None


class ProjectResponse(BaseModel):
    id: uuid.UUID
    name: str
    color: str
    workspace_id: uuid.UUID
    created_by: uuid.UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
