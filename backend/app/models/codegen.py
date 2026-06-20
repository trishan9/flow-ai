from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class CodeProject(TimestampedBase):
    """An AI Code project - one live E2B sandbox plus its message history."""

    __tablename__ = "code_projects"

    name: Mapped[str] = mapped_column(String(200), nullable=False, default="Untitled")
    # The E2B sandbox currently backing this project (may expire; recreated on demand).
    sandbox_id: Mapped[str | None] = mapped_column(String(80), nullable=True)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class CodeMessage(TimestampedBase):
    """A chat message. Assistant messages carry the generated "fragment":
    the sandbox preview URL plus the file map the agent wrote."""

    __tablename__ = "code_messages"

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("code_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role: Mapped[str] = mapped_column(String(12), nullable=False, default="USER")  # USER | ASSISTANT
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # pending | done | error - drives the frontend's polling/loading state.
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="done")

    # Fragment (assistant messages only)
    fragment_title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    sandbox_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    files: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
