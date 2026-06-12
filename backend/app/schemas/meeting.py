from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class MeetingCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    sprint: str | None = None
    agenda: str | None = None
    scheduled_at: datetime | None = None
    transcript: str | None = None
    duration_seconds: int | None = None
    attendees: list = Field(default_factory=list)
    recurrence: str = Field(default="none", pattern="^(none|daily|weekly|biweekly|monthly)$")


class MeetingResponse(BaseModel):
    id: uuid.UUID
    title: str
    sprint: str | None
    agenda: str | None = None
    scheduled_at: datetime | None = None
    room_name: str | None = None
    transcript: str | None
    summary: str | None
    duration_seconds: int | None
    status: str
    recurrence: str = "none"
    action_items: list
    decisions: list
    attendees: list
    workspace_id: uuid.UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TranscriptUpload(BaseModel):
    transcript: str = Field(min_length=1)


class MeetingFinalize(BaseModel):
    transcript: str = Field(min_length=1)
    duration_seconds: int | None = None


class MeetingSummarizeRequest(BaseModel):
    transcript: str = Field(min_length=1)
    workspace_id: uuid.UUID | None = None


class MeetingSummarizeResponse(BaseModel):
    summary: str
    action_items: list
    decisions: list
