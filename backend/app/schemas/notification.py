from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    id: uuid.UUID
    type: str
    title: str
    body: str | None
    is_read: bool
    actor_id: uuid.UUID | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ActivityResponse(BaseModel):
    id: uuid.UUID
    verb: str
    object_type: str
    object_id: uuid.UUID | None
    summary: str
    meta: dict
    actor_id: uuid.UUID | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
