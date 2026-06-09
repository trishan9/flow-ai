from __future__ import annotations

import secrets
import uuid
from datetime import datetime

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.content import Document, DocumentCollaborator, DocumentComment
from app.models.user import User
from app.repositories.content import DocumentRepository
from app.schemas.content import DocumentCreate, DocumentResponse, DocumentUpdate

router = APIRouter(tags=["docs"])


# ── Per-document access ──────────────────────────────────────────────────────
# "workspace" docs behave as they always have (any member can edit). "restricted"
# docs are visible only to the author and explicitly-granted collaborators.
_RANK = {"view": 1, "comment": 2, "edit": 3}


async def _doc_role(db, doc: Document, user: User) -> str | None:
    """Highest role this user has on the doc, or None if they have no access."""
    if doc.author_id == user.id:
        return "edit"
    row = await db.execute(
        select(DocumentCollaborator).where(
            DocumentCollaborator.document_id == doc.id, DocumentCollaborator.user_id == user.id
        )
    )
    grant = row.scalars().first()
    if grant is not None:
        return grant.role
    return "edit" if doc.visibility != "restricted" else None


async def _require_doc(db, document_id: uuid.UUID, user: User, need: str = "view") -> Document:
    """Load a doc, enforce workspace membership, then per-document access."""
    doc = await DocumentRepository(db).get(document_id)
    if doc is None:
        raise NotFoundError("Document")
    await ensure_member(db, doc.workspace_id, user)
    role = await _doc_role(db, doc, user)
    if role is None or _RANK[role] < _RANK[need]:
        raise AppError("You don't have access to this document.", 403)
    return doc


class CollaboratorResponse(BaseModel):
    user_id: uuid.UUID
    role: str

    model_config = ConfigDict(from_attributes=True)


class CollaboratorInput(BaseModel):
    user_id: uuid.UUID
    role: str = Field(default="edit", pattern="^(view|comment|edit)$")


class VisibilityInput(BaseModel):
    visibility: str = Field(pattern="^(workspace|restricted)$")


class CommentResponse(BaseModel):
    id: uuid.UUID
    author_id: uuid.UUID | None
    body: str
    block_id: str | None
    resolved: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CommentInput(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    block_id: str | None = None


@router.get("/{document_id}/access")
async def get_access(document_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> dict:
    """Who can do what on this doc (plus the caller's own role)."""
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "view")
    rows = await db.execute(select(DocumentCollaborator).where(DocumentCollaborator.document_id == doc.id))
    return {
        "visibility": doc.visibility,
        "owner_id": str(doc.author_id) if doc.author_id else None,
        "my_role": await _doc_role(db, doc, user),
        "collaborators": [CollaboratorResponse.model_validate(c).model_dump(mode="json") for c in rows.scalars().all()],
    }


@router.put("/{document_id}/visibility")
async def set_visibility(
    document_id: uuid.UUID, body: VisibilityInput, current_user: CurrentUser, db: DbDep
) -> dict:
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "edit")
    doc.visibility = body.visibility
    await db.flush()
    return {"visibility": doc.visibility}


@router.put("/{document_id}/collaborators")
async def upsert_collaborator(
    document_id: uuid.UUID, body: CollaboratorInput, current_user: CurrentUser, db: DbDep
) -> CollaboratorResponse:
    """Grant or change a teammate's access to this document."""
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "edit")
    row = await db.execute(
        select(DocumentCollaborator).where(
            DocumentCollaborator.document_id == doc.id, DocumentCollaborator.user_id == body.user_id
        )
    )
    grant = row.scalars().first()
    if grant is None:
        grant = DocumentCollaborator(document_id=doc.id, user_id=body.user_id, role=body.role)
        db.add(grant)
    else:
        grant.role = body.role
    await db.flush()
    await db.refresh(grant)
    return CollaboratorResponse.model_validate(grant)


@router.delete("/{document_id}/collaborators/{user_id}", status_code=204)
async def remove_collaborator(
    document_id: uuid.UUID, user_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> None:
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "edit")
    row = await db.execute(
        select(DocumentCollaborator).where(
            DocumentCollaborator.document_id == doc.id, DocumentCollaborator.user_id == user_id
        )
    )
    grant = row.scalars().first()
    if grant is not None:
        await db.delete(grant)
        await db.flush()


# ── Comments ─────────────────────────────────────────────────────────────────

@router.get("/{document_id}/comments", response_model=list[CommentResponse])
async def list_comments(document_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> list[CommentResponse]:
    user: User = current_user  # type: ignore[assignment]
    await _require_doc(db, document_id, user, "view")
    rows = await db.execute(
        select(DocumentComment).where(DocumentComment.document_id == document_id).order_by(DocumentComment.created_at.asc())
    )
    return [CommentResponse.model_validate(c) for c in rows.scalars().all()]


@router.post("/{document_id}/comments", response_model=CommentResponse, status_code=201)
async def add_comment(
    document_id: uuid.UUID, body: CommentInput, current_user: CurrentUser, db: DbDep
) -> CommentResponse:
    user: User = current_user  # type: ignore[assignment]
    await _require_doc(db, document_id, user, "comment")
    comment = DocumentComment(
        document_id=document_id, author_id=user.id, body=body.body.strip(), block_id=body.block_id,
    )
    db.add(comment)
    await db.flush()
    await db.refresh(comment)
    return CommentResponse.model_validate(comment)


@router.patch("/{document_id}/comments/{comment_id}", response_model=CommentResponse)
async def resolve_comment(
    document_id: uuid.UUID, comment_id: uuid.UUID, current_user: CurrentUser, db: DbDep, resolved: bool = True
) -> CommentResponse:
    user: User = current_user  # type: ignore[assignment]
    await _require_doc(db, document_id, user, "comment")
    comment = await db.get(DocumentComment, comment_id)
    if comment is None or comment.document_id != document_id:
        raise NotFoundError("Comment")
    comment.resolved = resolved
    await db.flush()
    await db.refresh(comment)
    return CommentResponse.model_validate(comment)


@router.delete("/{document_id}/comments/{comment_id}", status_code=204)
async def delete_comment(
    document_id: uuid.UUID, comment_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> None:
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "comment")
    comment = await db.get(DocumentComment, comment_id)
    if comment is None or comment.document_id != document_id:
        raise NotFoundError("Comment")
    # Authors delete their own; doc owners can delete any.
    if comment.author_id != user.id and doc.author_id != user.id:
        raise AppError("You can only delete your own comments.", 403)
    await db.delete(comment)
    await db.flush()


class PublicDocResponse(BaseModel):
    title: str
    icon: str | None
    content: dict
    updated_at: datetime | None


@router.get("/shared/{token}", response_model=PublicDocResponse)
async def get_shared_doc(token: str, db: DbDep) -> PublicDocResponse:
    """PUBLIC - no auth. Read-only view of a published document."""
    result = await db.execute(select(Document).where(Document.share_token == token))
    doc = result.scalars().first()
    if doc is None:
        raise NotFoundError("Published document")
    return PublicDocResponse(title=doc.title, icon=doc.icon, content=doc.content, updated_at=doc.updated_at)


@router.post("/{document_id}/share")
async def share_doc(document_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> dict:
    """Publish to web - mints a stable public token."""
    user: User = current_user  # type: ignore[assignment]
    doc = await DocumentRepository(db).get(document_id)
    if doc is None:
        raise NotFoundError("Document")
    await ensure_member(db, doc.workspace_id, user)
    if not doc.share_token:
        doc.share_token = secrets.token_urlsafe(18)
        await db.flush()
        await db.refresh(doc)
    return {"share_token": doc.share_token}


@router.delete("/{document_id}/share", status_code=204)
async def unshare_doc(document_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    doc = await DocumentRepository(db).get(document_id)
    if doc is None:
        raise NotFoundError("Document")
    await ensure_member(db, doc.workspace_id, user)
    doc.share_token = None
    await db.flush()


@router.get("", response_model=list[DocumentResponse])
async def list_docs(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[DocumentResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    docs = await DocumentRepository(db).list(workspace_id)
    # Restricted docs are only listed for the author and granted collaborators.
    restricted = [d.id for d in docs if d.visibility == "restricted"]
    granted: set[uuid.UUID] = set()
    if restricted:
        rows = await db.execute(
            select(DocumentCollaborator.document_id).where(
                DocumentCollaborator.document_id.in_(restricted), DocumentCollaborator.user_id == user.id
            )
        )
        granted = set(rows.scalars().all())
    visible = [
        d for d in docs
        if d.visibility != "restricted" or d.author_id == user.id or d.id in granted
    ]
    return [DocumentResponse.model_validate(d) for d in visible]


@router.post("", response_model=DocumentResponse, status_code=201)
async def create_doc(
    body: DocumentCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> DocumentResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    doc = await DocumentRepository(db).create(
        workspace_id=workspace_id, author_id=user.id, **body.model_dump()
    )
    return DocumentResponse.model_validate(doc)


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_doc(document_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> DocumentResponse:
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "view")
    return DocumentResponse.model_validate(doc)


@router.patch("/{document_id}", response_model=DocumentResponse)
async def update_doc(
    document_id: uuid.UUID, body: DocumentUpdate, current_user: CurrentUser, db: DbDep
) -> DocumentResponse:
    user: User = current_user  # type: ignore[assignment]
    doc = await _require_doc(db, document_id, user, "edit")
    doc = await DocumentRepository(db).update(doc, body.model_dump(exclude_unset=True))
    return DocumentResponse.model_validate(doc)


@router.delete("/{document_id}", status_code=204)
async def delete_doc(document_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = DocumentRepository(db)
    doc = await repo.get(document_id)
    if doc is None:
        raise NotFoundError("Document")
    await ensure_member(db, doc.workspace_id, user)
    await repo.delete(doc)
