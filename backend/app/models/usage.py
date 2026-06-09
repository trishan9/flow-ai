from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class UsageEvent(TimestampedBase):
    """One AI action, for metering credit usage per workspace."""

    __tablename__ = "usage_events"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # ai_code | ai_content | ai_docs | ai_design | meeting_summary | briefing
    feature: Mapped[str] = mapped_column(String(40), nullable=False)
    credits: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    # Real Gemini token count (prompt + completion) for this action; 0 when the
    # model reports none (e.g. streaming) or AI fell back.
    tokens: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
