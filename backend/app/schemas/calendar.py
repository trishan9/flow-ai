from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class EventBase(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str | None = None
    location: str | None = None
    start_at: datetime
    end_at: datetime
    all_day: bool = False
    color: str = "#15803d"
    kind: str = "general"
    meeting_id: uuid.UUID | None = None
    attendees: list[str] = Field(default_factory=list)


class EventCreate(EventBase):
    create_meeting: bool = False   # spin up a FlowAI Meet room for this event


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    description: str | None = None
    location: str | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    all_day: bool | None = None
    color: str | None = None
    kind: str | None = None
    meeting_id: uuid.UUID | None = None
    attendees: list[str] | None = None


class EventResponse(EventBase):
    id: uuid.UUID
    created_by: uuid.UUID | None
    created_at: datetime
    google_event_id: str | None = None
    synced_at: datetime | None = None
    meeting_room: str | None = None     # LiveKit room name for the Join button

    model_config = ConfigDict(from_attributes=True)


class CalendarStatus(BaseModel):
    google_connected: bool
    google_account: str | None = None
    google_configured: bool           # OAuth app credentials present at all


class SyncResult(BaseModel):
    pushed: int
    pulled: int
    message: str
