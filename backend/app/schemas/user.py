from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    name: str | None
    is_verified: bool
    is_superadmin: bool = False
    avatar_url: str | None
    cover_url: str | None = None
    job_title: str | None = None
    bio: str | None = None
    location: str | None = None
    preferences: dict = Field(default_factory=dict)
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProfileUpdate(BaseModel):
    """Edit the signed-in user's profile. timezone/locale/region are stored in
    the preferences JSON; name and avatar are first-class columns."""

    name: str | None = Field(default=None, max_length=255)
    avatar_url: str | None = Field(default=None, max_length=500)
    cover_url: str | None = Field(default=None, max_length=500)
    job_title: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=600)
    location: str | None = Field(default=None, max_length=120)
    timezone: str | None = Field(default=None, max_length=64)
    locale: str | None = Field(default=None, max_length=16)
    region: str | None = Field(default=None, max_length=64)


class UserPreferencesResponse(BaseModel):
    preferences: dict = Field(default_factory=dict)


class UserPreferencesUpdate(BaseModel):
    """Shallow-merged into the user's existing preferences JSON."""

    preferences: dict = Field(default_factory=dict)


class SessionResponse(BaseModel):
    id: uuid.UUID
    device: str | None
    ip: str | None
    last_seen_at: datetime
    created_at: datetime
    current: bool = False

    model_config = ConfigDict(from_attributes=True)
