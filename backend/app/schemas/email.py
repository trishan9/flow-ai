from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TemplateBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    subject: str = ""
    design: str = "announcement"
    accent: str = "#15803d"
    category: str = "general"
    values: dict = Field(default_factory=dict)


class TemplateCreate(TemplateBase):
    pass


class TemplateUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=160)
    subject: str | None = None
    design: str | None = None
    accent: str | None = None
    category: str | None = None
    values: dict | None = None


class TemplateResponse(TemplateBase):
    id: uuid.UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SendEmailRequest(BaseModel):
    """The client renders the HTML (so preview == delivery) and posts it here."""

    to_email: str = Field(min_length=3, max_length=255)
    to_name: str | None = None
    subject: str = Field(min_length=1, max_length=300)
    body_html: str = Field(min_length=1)
    design: str = "announcement"
    template_id: uuid.UUID | None = None
    contact_id: uuid.UUID | None = None
    # "resend" (shared sender) or "gmail" (the connected account's own address)
    via: str = "resend"


class BulkSendRequest(BaseModel):
    recipients: list[SendEmailRequest] = Field(default_factory=list)


class MessageResponse(BaseModel):
    id: uuid.UUID
    to_email: str
    to_name: str | None
    subject: str
    design: str
    status: str
    error: str | None
    sent_at: datetime | None
    created_at: datetime
    template_id: uuid.UUID | None
    contact_id: uuid.UUID | None

    model_config = ConfigDict(from_attributes=True)


class EmailStats(BaseModel):
    sent_count: int
    failed_count: int
    template_count: int
    configured: bool


class GmailStatus(BaseModel):
    connected: bool
    address: str | None = None
    configured: bool          # Google OAuth app credentials present


class ComposeRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)
    design: str = "announcement"
    tone: str = "friendly"
    audience: str | None = None
    workspace_id: uuid.UUID | None = None
