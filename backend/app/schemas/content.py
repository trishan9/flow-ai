from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# ── Documents ──────────────────────────────────────────────────────────────

class DocumentCreate(BaseModel):
    title: str = Field(default="Untitled", max_length=300)
    content: dict = Field(default_factory=dict)
    icon: str | None = None
    parent_id: uuid.UUID | None = None


class DocumentUpdate(BaseModel):
    title: str | None = None
    content: dict | None = None
    icon: str | None = None
    parent_id: uuid.UUID | None = None
    position: int | None = None


class DocumentResponse(BaseModel):
    id: uuid.UUID
    title: str
    content: dict
    icon: str | None
    position: int
    share_token: str | None = None
    visibility: str = "workspace"
    workspace_id: uuid.UUID
    parent_id: uuid.UUID | None
    author_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


# ── Decisions ──────────────────────────────────────────────────────────────

class DecisionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    summary: str | None = None
    category: str = "Other"
    status: str = "proposed"
    rationale: str | None = None
    source: dict = Field(default_factory=dict)


class DecisionUpdate(BaseModel):
    title: str | None = None
    summary: str | None = None
    category: str | None = None
    status: str | None = None
    rationale: str | None = None
    excerpt: str | None = None
    alternatives: list | None = None


class DecisionResponse(BaseModel):
    id: uuid.UUID
    title: str
    summary: str | None
    category: str
    status: str
    source: dict
    rationale: str | None
    excerpt: str | None = None
    alternatives: list = []
    confidence: float = 1.0
    decided_by: uuid.UUID | None = None
    workspace_id: uuid.UUID
    author_id: uuid.UUID | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Content Studio library ───────────────────────────────────────────────────

class ContentItemCreate(BaseModel):
    title: str = Field(default="Untitled", max_length=300)
    body: str = ""
    kind: str = Field(default="text", max_length=20)
    template: str | None = Field(default=None, max_length=120)
    tone: str | None = Field(default=None, max_length=40)
    length: str | None = Field(default=None, max_length=40)
    audience: str | None = Field(default=None, max_length=240)
    meta: dict = Field(default_factory=dict)


class ContentItemResponse(BaseModel):
    id: uuid.UUID
    title: str
    body: str
    kind: str
    template: str | None
    tone: str | None
    length: str | None
    audience: str | None
    word_count: int
    meta: dict
    workspace_id: uuid.UUID
    author_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
