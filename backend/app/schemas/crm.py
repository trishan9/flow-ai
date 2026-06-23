from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


# ── Contacts ────────────────────────────────────────────────────────────────

class ContactBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: str | None = None
    phone: str | None = None
    company: str | None = None
    title: str | None = None
    website: str | None = None
    notes: str | None = None
    tags: list[str] = Field(default_factory=list)
    owner_id: uuid.UUID | None = None


class ContactCreate(ContactBase):
    pass


class ContactUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    email: str | None = None
    phone: str | None = None
    company: str | None = None
    title: str | None = None
    website: str | None = None
    notes: str | None = None
    tags: list[str] | None = None
    owner_id: uuid.UUID | None = None


class ContactResponse(ContactBase):
    id: uuid.UUID
    created_at: datetime
    deal_count: int = 0

    model_config = ConfigDict(from_attributes=True)


# ── Deals ───────────────────────────────────────────────────────────────────

class DealBase(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    contact_id: uuid.UUID | None = None
    value: float = 0
    currency: str = "USD"
    stage: str = "lead"
    probability: int = 0
    expected_close: date | None = None
    notes: str | None = None
    tags: list[str] = Field(default_factory=list)
    owner_id: uuid.UUID | None = None


class DealCreate(DealBase):
    pass


class DealUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    contact_id: uuid.UUID | None = None
    value: float | None = None
    currency: str | None = None
    stage: str | None = None
    position: int | None = None
    probability: int | None = None
    expected_close: date | None = None
    notes: str | None = None
    tags: list[str] | None = None
    owner_id: uuid.UUID | None = None


class DealResponse(DealBase):
    id: uuid.UUID
    position: int
    created_at: datetime
    contact_name: str | None = None
    contact_company: str | None = None

    model_config = ConfigDict(from_attributes=True)


class MoveDealRequest(BaseModel):
    """Drag-and-drop move: target stage plus the ordered ids in that stage."""

    stage: str
    ordered_ids: list[uuid.UUID] = Field(default_factory=list)


# ── Activities ──────────────────────────────────────────────────────────────

class ActivityCreate(BaseModel):
    kind: str = "note"
    body: str = Field(min_length=1, max_length=4000)


class ActivityResponse(BaseModel):
    id: uuid.UUID
    deal_id: uuid.UUID
    kind: str
    body: str
    actor_id: uuid.UUID | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Pipeline summary ────────────────────────────────────────────────────────

class StageStat(BaseModel):
    stage: str
    count: int
    value: float


class PipelineStats(BaseModel):
    total_open_value: float
    won_value: float
    lost_value: float
    open_count: int
    won_count: int
    lost_count: int
    win_rate: float
    by_stage: list[StageStat]
