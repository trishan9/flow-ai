from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.v1.guards import ensure_member
from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.drive import DriveLink
from app.models.user import User
from app.repositories.user import UserRepository
from app.services.audit import record_audit
from app.services.auth.tokens import create_oauth_state
from app.services.gdrive import GOOGLE_DOC, DriveClient, DriveError, gdrive_authorization_url

router = APIRouter(tags=["gdrive"])


async def _client(user: User, db) -> DriveClient:
    repo = UserRepository(db)
    account = await repo.get_oauth_account_by_user(user.id, "gdrive")
    if account is None or not (account.access_token or account.refresh_token):
        raise AppError("Google Drive is not connected.", 409)
    client = DriveClient(account.access_token, account.refresh_token)
    return client


async def _persist_refreshed_token(db, user: User, client: DriveClient) -> None:
    if client.token_updated:
        repo = UserRepository(db)
        account = await repo.get_oauth_account_by_user(user.id, "gdrive")
        if account is not None:
            await repo.update_oauth_token(account, client.token_updated)


@router.get("/status")
async def gdrive_status(current_user: CurrentUser, db: DbDep) -> dict:
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, "gdrive")
    if account is None or not (account.access_token or account.refresh_token):
        return {"connected": False}
    return {"connected": True, "account_label": account.account_label}


@router.delete("/connection", status_code=204)
async def gdrive_disconnect(current_user: CurrentUser, db: DbDep) -> None:
    """Remove the stored Drive tokens. Workspace file links stay (they're
    metadata shared with the team); Drive search/import stop until reconnect."""
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, "gdrive")
    if account is None:
        raise AppError("Google Drive is not connected.", 409)
    await db.delete(account)


@router.get("/connect")
async def gdrive_connect(current_user: CurrentUser, next: str = "/") -> RedirectResponse:
    """Start the Drive OAuth consent flow for the signed-in user."""
    if not settings.google_client_id:
        raise AppError("Google OAuth is not configured.", 503)
    user: User = current_user  # type: ignore[assignment]
    safe_next = next if next.startswith("/") else "/"
    state = create_oauth_state("gdrive_connect", str(user.id), safe_next)
    return RedirectResponse(url=gdrive_authorization_url(state))


@router.get("/files")
async def gdrive_files(current_user: CurrentUser, db: DbDep, q: str | None = Query(default=None)) -> list[dict]:
    user: User = current_user  # type: ignore[assignment]
    client = await _client(user, db)
    try:
        files = await client.list_files(q)
    except DriveError as e:
        raise AppError(e.message, e.status)
    finally:
        await _persist_refreshed_token(db, user, client)
    return files


class LinkCreate(BaseModel):
    file_id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=400)
    mime_type: str | None = None
    web_view_link: str | None = None
    icon_link: str | None = None
    modified_time: str | None = None


def _link_dict(l: DriveLink, linked_by_name: str | None = None) -> dict:
    return {
        "id": str(l.id), "file_id": l.file_id, "name": l.name, "mime_type": l.mime_type,
        "web_view_link": l.web_view_link, "icon_link": l.icon_link,
        "modified_time": l.modified_time, "linked_by": linked_by_name,
        "created_at": l.created_at.isoformat() if l.created_at else None,
        "is_google_doc": l.mime_type == GOOGLE_DOC,
    }


async def _ensure_sync_allowed(db, workspace_id: uuid.UUID) -> None:
    """Files syncing is a paid capability. Reads (list/delete) stay open so a
    downgraded workspace can still see and clean up existing links."""
    from app.repositories.workspace import WorkspaceRepository
    from app.services import limits

    ws = await WorkspaceRepository(db).get_by_id(workspace_id)
    if ws is not None:
        limits.ensure_cap(ws, "files_sync")


@router.get("/links")
async def list_links(current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)) -> list[dict]:
    """Drive files shared with this workspace - every member sees the same list."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    rows = (await db.execute(
        select(DriveLink, User.name).outerjoin(User, DriveLink.linked_by == User.id)
        .where(DriveLink.workspace_id == workspace_id)
        .order_by(DriveLink.created_at.desc())
    )).all()
    return [_link_dict(l, name) for l, name in rows]


@router.post("/links", status_code=201)
async def create_link(
    body: LinkCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    await _ensure_sync_allowed(db, workspace_id)
    existing = (await db.execute(
        select(DriveLink).where(DriveLink.workspace_id == workspace_id, DriveLink.file_id == body.file_id)
    )).scalar_one_or_none()
    if existing is not None:
        return _link_dict(existing, user.name)
    link = DriveLink(workspace_id=workspace_id, linked_by=user.id, **body.model_dump())
    db.add(link)
    await db.flush()
    await db.refresh(link)
    await record_audit(
        db, workspace_id=workspace_id, actor=user, verb="linked_drive_file",
        summary=f"linked “{body.name}” from Google Drive", object_type="drive_link", object_id=link.id,
    )
    return _link_dict(link, user.name)


@router.delete("/links/{link_id}", status_code=204)
async def delete_link(link_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    link = (await db.execute(select(DriveLink).where(DriveLink.id == link_id))).scalar_one_or_none()
    if link is None:
        raise NotFoundError("Drive link")
    await ensure_member(db, link.workspace_id, user)
    await db.delete(link)


class ImportDocRequest(BaseModel):
    file_id: str = Field(min_length=1, max_length=128)
    title: str | None = None


@router.post("/import-doc", status_code=201)
async def import_doc(
    body: ImportDocRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    """Import a Google Doc into FlowAI Docs (plain-text export → paragraph blocks)."""
    import secrets as _secrets

    from app.repositories.content import DocumentRepository

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    await _ensure_sync_allowed(db, workspace_id)
    client = await _client(user, db)
    try:
        meta = await client.get_file(body.file_id)
        if meta.get("mimeType") != GOOGLE_DOC:
            raise AppError("Only Google Docs can be imported as documents.", 422)
        text = await client.export_doc_text(body.file_id)
    except DriveError as e:
        raise AppError(e.message, e.status)
    finally:
        await _persist_refreshed_token(db, user, client)

    blocks = [
        {"id": _secrets.token_hex(4), "type": "p", "text": line}
        for line in text.splitlines() if line.strip()
    ] or [{"id": _secrets.token_hex(4), "type": "p", "text": ""}]
    title = (body.title or meta.get("name") or "Imported doc")[:300]
    doc = await DocumentRepository(db).create(
        workspace_id=workspace_id, author_id=user.id, title=title, content={"blocks": blocks},
    )
    await record_audit(
        db, workspace_id=workspace_id, actor=user, verb="imported_drive_doc",
        summary=f"imported “{title}” from Google Docs", object_type="document", object_id=doc.id,
    )
    return {"id": str(doc.id), "title": doc.title, "blocks": len(blocks)}
