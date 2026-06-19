from __future__ import annotations

import uuid

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import TimestampedBase


def _new_webhook_key() -> str:
    return uuid.uuid4().hex


class Automation(TimestampedBase):
    __tablename__ = "automations"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Secret path segment for the public trigger URL (Stripe/Forms/GitHub etc.).
    webhook_key: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True, index=True, default=_new_webhook_key
    )
    nodes: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    edges: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    runs: Mapped[list[AutomationRun]] = relationship(
        "AutomationRun", back_populates="automation", cascade="all, delete-orphan"
    )


class AutomationTemplate(TimestampedBase):
    """A platform-curated starter workflow (nodes + edges) that any workspace
    can instantiate from the Automation builder. Managed in the admin panel;
    only active templates are offered to workspaces."""

    __tablename__ = "automation_templates"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="General")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Display order in the template picker (ascending).
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    nodes: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    edges: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)


class AutomationRun(TimestampedBase):
    __tablename__ = "automation_runs"

    automation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("automations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="success")
    log: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)

    automation: Mapped[Automation] = relationship("Automation", back_populates="runs")
