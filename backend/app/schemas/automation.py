from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AutomationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    nodes: list = Field(default_factory=list)
    edges: list = Field(default_factory=list)
    is_active: bool = True


class AutomationUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    nodes: list | None = None
    edges: list | None = None
    is_active: bool | None = None


class AutomationResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    is_active: bool
    nodes: list
    edges: list
    webhook_key: str
    workspace_id: uuid.UUID
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class AutomationRunResponse(BaseModel):
    id: uuid.UUID
    automation_id: uuid.UUID
    status: str
    log: list
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
