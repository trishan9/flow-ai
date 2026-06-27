from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class TimeEntryBase(BaseModel):
    entry_date: date
    minutes: int = Field(default=0, ge=0, le=24 * 60)
    description: str = ""
    project_id: uuid.UUID | None = None
    task_id: uuid.UUID | None = None
    contact_id: uuid.UUID | None = None
    billable: bool = True
    hourly_rate: float = 0


class TimeEntryCreate(TimeEntryBase):
    user_id: uuid.UUID | None = None   # defaults to the caller


class TimeEntryUpdate(BaseModel):
    entry_date: date | None = None
    minutes: int | None = Field(default=None, ge=0, le=24 * 60)
    description: str | None = None
    project_id: uuid.UUID | None = None
    task_id: uuid.UUID | None = None
    contact_id: uuid.UUID | None = None
    billable: bool | None = None
    hourly_rate: float | None = None
    status: str | None = None


class TimeEntryResponse(TimeEntryBase):
    id: uuid.UUID
    user_id: uuid.UUID | None
    status: str
    created_at: datetime
    project_name: str | None = None
    project_color: str | None = None
    contact_name: str | None = None
    task_name: str | None = None

    model_config = ConfigDict(from_attributes=True)


class BulkStatusRequest(BaseModel):
    ids: list[uuid.UUID] = Field(default_factory=list)
    status: str


class ProjectBreakdown(BaseModel):
    project_id: uuid.UUID | None
    project_name: str
    color: str
    minutes: int
    billable_minutes: int
    amount: float


class MemberBreakdown(BaseModel):
    user_id: uuid.UUID | None
    minutes: int
    billable_minutes: int
    amount: float


class DayBreakdown(BaseModel):
    day: date
    minutes: int


class TimesheetSummary(BaseModel):
    total_minutes: int
    billable_minutes: int
    amount: float
    entry_count: int
    by_project: list[ProjectBreakdown]
    by_member: list[MemberBreakdown]
    by_day: list[DayBreakdown]


class SendTimesheetRequest(BaseModel):
    to: str
    subject: str | None = None
    message: str | None = None
    period_label: str | None = None
    total_hours: float | None = None
    amount: float | None = None
