from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class CalendarEvent(TimestampedBase):
    """A workspace calendar event.

    Times are stored as timezone-aware UTC instants; the client renders them in
    the viewer's local zone. `meeting_id` links a FlowAI Meet room so an event
    can be joined directly, and the google_* columns track a two-way sync
    counterpart without making Google the source of truth.
    """

    __tablename__ = "calendar_events"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    location: Mapped[str | None] = mapped_column(String(300), nullable=True)

    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    all_day: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")

    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#15803d")
    # meeting | review | deadline | holiday | general
    kind: Mapped[str] = mapped_column(String(30), nullable=False, default="general")

    # Linked FlowAI Meet room (app.models.meeting.Meeting) - lets attendees join
    # straight from the calendar.
    meeting_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("meetings.id", ondelete="SET NULL"), nullable=True
    )
    attendees: Mapped[list] = mapped_column(JSONB, default=list, nullable=False, server_default="[]")

    # Google Calendar sync counterpart (null = local-only event).
    google_event_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    google_calendar_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
