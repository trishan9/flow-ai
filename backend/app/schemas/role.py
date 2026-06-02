from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class PermissionDef(BaseModel):
    key: str
    label: str
    category: str
    desc: str = ""


class RoleResponse(BaseModel):
    id: uuid.UUID
    name: str
    color: str
    permissions: list[str]
    is_system: bool
    key: str | None = None
    position: int
    member_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class RoleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    color: str = "#6a7570"
    permissions: list[str] = Field(default_factory=list)


class RoleUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=60)
    color: str | None = None
    permissions: list[str] | None = None
    position: int | None = None


class AssignRoleRequest(BaseModel):
    user_id: uuid.UUID
    role_id: uuid.UUID


class MyPermissionsResponse(BaseModel):
    permissions: list[str]
    is_owner: bool
    roles: list[RoleResponse]


class CatalogResponse(BaseModel):
    permissions: list[PermissionDef]
