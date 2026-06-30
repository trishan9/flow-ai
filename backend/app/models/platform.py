from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampedBase


class AdminAuditLog(TimestampedBase):
    """One platform-admin action (suspend user, change plan, edit settings, …).
    Separate from the workspace Activity feed because admin actions often have
    no workspace. actor_email is denormalized so the trail survives actor
    deletion."""

    __tablename__ = "admin_audit_logs"

    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # e.g. "user.suspended", "workspace.plan_changed", "settings.updated"
    action: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    target_type: Mapped[str] = mapped_column(String(40), nullable=False)
    target_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    summary: Mapped[str] = mapped_column(String(400), nullable=False)
    meta: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)


class PlatformSetting(Base):
    """One platform-wide configuration value (signups toggle, maintenance
    banner, …), keyed by name. Values are arbitrary JSON so new settings never
    need a migration."""

    __tablename__ = "platform_settings"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[object] = mapped_column(JSONB, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
