from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class DesignProject(TimestampedBase):
    """A saved AI Design artifact - either a UI design (editable node spec) or a
    slide deck. `data` holds the current spec/deck JSON; version snapshots live in
    DesignVersion rows so the user can browse and resume earlier iterations."""

    __tablename__ = "design_projects"

    kind: Mapped[str] = mapped_column(String(12), nullable=False, default="design")  # design | deck
    title: Mapped[str] = mapped_column(String(300), nullable=False, default="Untitled")
    prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    style: Mapped[str | None] = mapped_column(String(40), nullable=True)
    data: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    # A public token so a deck can be presented via a shareable link (Canva-style).
    share_token: Mapped[str | None] = mapped_column(String(48), nullable=True, unique=True, index=True)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class DesignVersion(TimestampedBase):
    """An append-only snapshot of a DesignProject's data - one per iteration, so
    the user can toggle between and restore previous designs/decks."""

    __tablename__ = "design_versions"

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("design_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    label: Mapped[str] = mapped_column(String(160), nullable=False, default="Version")
    # The instruction / prompt that produced this version (for the history trail).
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    data: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
