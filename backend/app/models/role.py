from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampedBase


class Role(TimestampedBase):
    """A named permission set inside a workspace (Discord-style). Members can hold
    several roles; their effective permissions are the union. `permissions` is a
    list of permission keys from app.services.permissions.PERMISSIONS."""

    __tablename__ = "roles"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#6a7570")
    permissions: Mapped[list] = mapped_column(JSONB, default=list, nullable=False, server_default="[]")
    # System presets (Developer, Marketing, …) are seeded per workspace and can be
    # edited but not deleted. `key` identifies a preset so seeding is idempotent.
    is_system: Mapped[bool] = mapped_column(nullable=False, default=False, server_default="false")
    key: Mapped[str | None] = mapped_column(String(40), nullable=True)
    # Higher = more senior; drives display order and (for future) role hierarchy.
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")


class MemberRole(Base):
    """Assignment of a Role to a workspace member (many-to-many)."""

    __tablename__ = "member_roles"
    __table_args__ = (UniqueConstraint("workspace_id", "user_id", "role_id", name="uq_member_role"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), index=True, nullable=False
    )
