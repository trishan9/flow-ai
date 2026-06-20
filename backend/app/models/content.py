from __future__ import annotations

import uuid

from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class ContentItem(TimestampedBase):
    """A piece of AI-generated content saved to the workspace's library from the
    AI Content Studio (a written draft or a voice script)."""

    __tablename__ = "content_items"

    title: Mapped[str] = mapped_column(String(300), nullable=False, default="Untitled")
    body: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # "text" (written draft) or "voice" (spoken script).
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="text")
    template: Mapped[str | None] = mapped_column(String(120), nullable=True)
    tone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    length: Mapped[str | None] = mapped_column(String(40), nullable=True)
    audience: Mapped[str | None] = mapped_column(String(240), nullable=True)
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # kind-specific extras, e.g. { "voice_id", "voice_name", "settings": {...} }
    meta: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class Document(TimestampedBase):
    __tablename__ = "documents"

    title: Mapped[str] = mapped_column(String(300), nullable=False, default="Untitled")
    # Tiptap/portable JSON document content
    content: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    icon: Mapped[str | None] = mapped_column(String(8), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # Public read-only publish link (Notion-style "Publish to web").
    share_token: Mapped[str | None] = mapped_column(String(48), nullable=True, unique=True, index=True)
    # "workspace" = every workspace member can edit (the historical behaviour);
    # "restricted" = only the author + explicitly-granted collaborators.
    visibility: Mapped[str] = mapped_column(String(12), nullable=False, default="workspace")

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=True
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class DocumentCollaborator(TimestampedBase):
    """Per-document access grant. role: view | comment | edit."""

    __tablename__ = "document_collaborators"

    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role: Mapped[str] = mapped_column(String(12), nullable=False, default="edit")


class DocumentComment(TimestampedBase):
    """A comment on a document, optionally anchored to a block."""

    __tablename__ = "document_comments"

    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    body: Mapped[str] = mapped_column(Text, nullable=False, default="")
    block_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class Decision(TimestampedBase):
    __tablename__ = "decisions"

    title: Mapped[str] = mapped_column(String(300), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="Other")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="proposed")
    # where the decision came from:
    # { "kind": "meeting"|"chat"|"task"|"doc"|"manual", "name": str, "id": str, "url": str }
    source: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The verbatim line the AI extracted this from - proof, and a jump-off point.
    excerpt: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Options that were considered and NOT chosen (e.g. ["MongoDB"]).
    alternatives: Mapped[list] = mapped_column(JSONB, default=list, nullable=False)
    # 0.0-1.0 model confidence; low-confidence rows land as "needs-review".
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    # Stable hash of the origin (kind:id:title) so a re-scan never duplicates.
    dedupe_key: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
