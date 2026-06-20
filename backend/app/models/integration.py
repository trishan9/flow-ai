from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class IntegrationConnection(TimestampedBase):
    """A workspace-level connection to an external platform (Linear, Jira,
    Figma, Slack), authenticated with a token the workspace admin supplied.
    Tokens are never returned by the API - only connection status."""

    __tablename__ = "integration_connections"
    __table_args__ = (UniqueConstraint("workspace_id", "provider", name="uq_integration_ws_provider"),)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    provider: Mapped[str] = mapped_column(String(40), nullable=False)
    token: Mapped[str] = mapped_column(String(800), nullable=False)
    extra: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    account_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    connected_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
