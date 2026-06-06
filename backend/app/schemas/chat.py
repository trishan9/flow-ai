from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ChannelCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str | None = None
    is_private: bool = False


class ChannelResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    is_private: bool
    kind: str = "channel"
    workspace_id: uuid.UUID
    created_at: datetime
    # For DM channels: the other participant.
    dm_user_id: str | None = None
    dm_name: str | None = None

    model_config = ConfigDict(from_attributes=True)


class Attachment(BaseModel):
    url: str
    name: str | None = None
    type: str = "file"  # image | file


class MessageCreate(BaseModel):
    content: str = Field(default="", max_length=8000)
    thread_parent_id: uuid.UUID | None = None
    attachments: list[Attachment] = Field(default_factory=list)


class MessageResponse(BaseModel):
    id: uuid.UUID
    content: str
    channel_id: uuid.UUID
    sender_id: uuid.UUID | None
    thread_parent_id: uuid.UUID | None
    reactions: dict
    attachments: list = Field(default_factory=list)
    reply_count: int = 0
    is_ai: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AiReplyRequest(BaseModel):
    """Ask FlowAI to answer in-channel (triggered by an @FlowAI mention)."""

    prompt: str = Field(min_length=1, max_length=4000)
    thread_parent_id: uuid.UUID | None = None


class ReactionRequest(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)


class DMCreate(BaseModel):
    user_id: uuid.UUID
