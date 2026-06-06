from __future__ import annotations

import uuid

from sqlalchemy import Boolean, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import TimestampedBase


class Channel(TimestampedBase):
    __tablename__ = "channels"

    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_private: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # "channel" (workspace-wide) or "dm" (direct message between dm_members).
    kind: Mapped[str] = mapped_column(String(10), nullable=False, default="channel", server_default="channel")
    # For DMs: the two participant user ids (as strings).
    dm_members: Mapped[list] = mapped_column(JSONB, default=list, nullable=False, server_default="[]")
    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    messages: Mapped[list[Message]] = relationship(
        "Message", back_populates="channel", cascade="all, delete-orphan"
    )


class Message(TimestampedBase):
    __tablename__ = "messages"

    content: Mapped[str] = mapped_column(Text, nullable=False)
    channel_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("channels.id", ondelete="CASCADE"), index=True, nullable=False
    )
    sender_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    thread_parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("messages.id", ondelete="CASCADE"), index=True, nullable=True
    )
    # reactions stored as { "👍": ["user_id", ...], ... }
    reactions: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    # attachments stored as [{ "url": ..., "name": ..., "type": "image"|"file" }]
    attachments: Mapped[list] = mapped_column(JSONB, default=list, nullable=False, server_default="[]")
    # True for FlowAI-authored replies (sender_id is NULL for these).
    is_ai: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, server_default="false")

    channel: Mapped[Channel] = relationship("Channel", back_populates="messages")
