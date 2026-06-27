from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class EmailTemplate(TimestampedBase):
    """A saved, reusable email. `design` names one of the built-in layouts and
    `values` holds the editable field content for it, so a template stays
    re-renderable (and restyleable) rather than being frozen HTML."""

    __tablename__ = "email_templates"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    subject: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    design: Mapped[str] = mapped_column(String(40), nullable=False, default="announcement")
    accent: Mapped[str] = mapped_column(String(20), nullable=False, default="#15803d")
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="general")
    values: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False, server_default="{}")
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class EmailMessage(TimestampedBase):
    """A record of an email actually sent. The rendered HTML is snapshotted so
    the log shows exactly what the recipient received, even if the template is
    edited afterwards."""

    __tablename__ = "email_messages"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    template_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("email_templates.id", ondelete="SET NULL"), nullable=True
    )
    contact_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("crm_contacts.id", ondelete="SET NULL"), nullable=True
    )
    to_email: Mapped[str] = mapped_column(String(255), nullable=False)
    to_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    subject: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    body_html: Mapped[str] = mapped_column(Text, nullable=False, default="")
    design: Mapped[str] = mapped_column(String(40), nullable=False, default="announcement")
    # queued | sent | failed
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="sent", index=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
