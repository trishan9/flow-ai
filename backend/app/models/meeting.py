from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class Meeting(TimestampedBase):
    __tablename__ = "meetings"

    title: Mapped[str] = mapped_column(String(300), nullable=False)
    sprint: Mapped[str | None] = mapped_column(String(60), nullable=True)
    agenda: Mapped[str | None] = mapped_column(Text, nullable=True)
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Unique video room (embedded Jitsi Meet room name) for this meeting.
    room_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    transcript: Mapped[str | None] = mapped_column(Text, nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="upcoming")
    # none | daily | weekly | biweekly | monthly - how often the meeting repeats.
    recurrence: Mapped[str] = mapped_column(
        String(20), nullable=False, default="none", server_default="none"
    )

    # AI-extracted structures
    action_items: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    decisions: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    attendees: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
