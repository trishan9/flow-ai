from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class Task(TimestampedBase):
    __tablename__ = "tasks"

    name: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="todo")
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="Medium")
    story_points: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Orders cards within a board column (same drag-drop model as CRM deals).
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # AI brief of the whole task thread; regenerated on demand, never stale-silent.
    ai_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    sprint: Mapped[str | None] = mapped_column(String(60), nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # [{id, text, done}] and [{id, author_id, text, created_at}]
    subtasks: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    comments: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    # Files/images backing the task, so a member can actually do the work:
    # [{id, name, url, mime, size, uploaded_by, created_at}]
    attachments: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Outside work this task is tied to - GitHub PRs first, plus imported
    # Jira/Linear issues and plain URLs:
    # [{id, kind, url, title, number, repo, state, author, created_at}]
    links: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    project_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True
    )
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reporter_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
