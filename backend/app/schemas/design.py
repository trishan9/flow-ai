from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DesignProjectCreate(BaseModel):
    kind: str = Field(default="design", max_length=12)  # design | deck
    title: str = Field(default="Untitled", max_length=300)
    prompt: str | None = None
    style: str | None = Field(default=None, max_length=40)
    data: dict = Field(default_factory=dict)
    # Optional label for the first version snapshot.
    version_label: str | None = None


class DesignProjectUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    prompt: str | None = None
    style: str | None = Field(default=None, max_length=40)
    data: dict | None = None
    # When set, also append a version snapshot with this label.
    snapshot_label: str | None = None
    snapshot_note: str | None = None


class DesignProjectSummary(BaseModel):
    id: uuid.UUID
    kind: str
    title: str
    style: str | None
    share_token: str | None
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class DesignProjectResponse(DesignProjectSummary):
    prompt: str | None
    data: dict
    workspace_id: uuid.UUID
    author_id: uuid.UUID | None


class DesignVersionResponse(BaseModel):
    id: uuid.UUID
    label: str
    note: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DesignVersionDetail(DesignVersionResponse):
    data: dict


class SharedDeckResponse(BaseModel):
    title: str
    kind: str
    data: dict
