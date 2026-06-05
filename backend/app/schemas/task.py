from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class TaskCreate(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    description: str | None = None
    status: str = "todo"
    priority: str = "Medium"
    story_points: int | None = None
    sprint: str | None = None
    due_date: date | None = None
    project_id: uuid.UUID | None = None
    assignee_id: uuid.UUID | None = None


class TaskUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    story_points: int | None = None
    sprint: str | None = None
    due_date: date | None = None
    project_id: uuid.UUID | None = None
    assignee_id: uuid.UUID | None = None
    subtasks: list[dict] | None = None
    ai_summary: str | None = None


class TaskCommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class TaskResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    status: str
    priority: str
    story_points: int | None
    position: int = 0
    ai_summary: str | None = None
    sprint: str | None
    due_date: date | None
    workspace_id: uuid.UUID
    project_id: uuid.UUID | None
    assignee_id: uuid.UUID | None
    reporter_id: uuid.UUID | None
    subtasks: list = []
    comments: list = []
    attachments: list = []
    links: list = []
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
