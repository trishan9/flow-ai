from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class DriveLink(TimestampedBase):
    """A Google Drive file linked into a workspace - visible to every member,
    so files stay in sync across the team regardless of who linked them."""

    __tablename__ = "drive_links"
    __table_args__ = (UniqueConstraint("workspace_id", "file_id", name="uq_drive_link_ws_file"),)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    linked_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    file_id: Mapped[str] = mapped_column(String(128), nullable=False)
    name: Mapped[str] = mapped_column(String(400), nullable=False)
    mime_type: Mapped[str | None] = mapped_column(String(200), nullable=True)
    web_view_link: Mapped[str | None] = mapped_column(String(600), nullable=True)
    icon_link: Mapped[str | None] = mapped_column(String(600), nullable=True)
    modified_time: Mapped[str | None] = mapped_column(String(64), nullable=True)
