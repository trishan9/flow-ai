from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class TimeEntry(TimestampedBase):
    """One logged block of work.

    Duration is stored in whole MINUTES (not float hours) so summing a month of
    entries can't drift - hours are derived for display only. `hourly_rate` is
    snapshotted per entry so a later rate change never rewrites past billing.
    """

    __tablename__ = "time_entries"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    entry_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")

    project_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True
    )
    task_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True
    )
    # Client this time is billed to - reuses the CRM contact book.
    contact_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )

    billable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    hourly_rate: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False, default=0, server_default="0")
    # draft | submitted | approved | rejected | invoiced
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)
