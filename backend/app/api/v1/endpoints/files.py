from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, File, Query, UploadFile
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.file import WorkspaceFile
from app.models.user import User
from app.repositories.notification import ActivityRepository
from app.services import uploads

router = APIRouter(tags=["files"])


class FileResponse(BaseModel):
    id: uuid.UUID
    name: str
    url: str
    content_type: str | None
    size: int
    workspace_id: uuid.UUID
    uploaded_by: uuid.UUID | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


@router.get("", response_model=list[FileResponse])
async def list_files(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[FileResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    rows = (await db.execute(
        select(WorkspaceFile)
        .where(WorkspaceFile.workspace_id == workspace_id)
        .order_by(WorkspaceFile.created_at.desc())
    )).scalars().all()
    return [FileResponse.model_validate(f) for f in rows]


@router.post("", response_model=FileResponse, status_code=201)
async def upload_file(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    file: UploadFile = File(...),
) -> FileResponse:
    from app.repositories.workspace import WorkspaceRepository
    from app.services import limits

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    data = await file.read()
    if len(data) > uploads.MAX_FILE_BYTES:
        raise AppError("File too large (max 20 MB).", 413)
    if not data:
        raise AppError("Empty file.", 400)
    # Plan caps: per-file size and total workspace storage.
    ws = await WorkspaceRepository(db).get_by_id(workspace_id)
    if ws is not None:
        await limits.ensure_file_upload(db, ws, size_bytes=len(data))
    name = (file.filename or "file")[:300]
    url = uploads.save_local_file(data, name)
    wf = WorkspaceFile(
        name=name, url=url, content_type=(file.content_type or None),
        size=len(data), workspace_id=workspace_id, uploaded_by=user.id,
    )
    db.add(wf)
    await db.flush()
    await ActivityRepository(db).record(
        workspace_id=workspace_id, actor_id=user.id, verb="uploaded_file",
        object_type="file", object_id=wf.id, summary=f"shared file “{name}”",
        meta={"actor_name": getattr(user, "name", None)},
    )
    await db.commit()
    await db.refresh(wf)
    return FileResponse.model_validate(wf)


@router.delete("/{file_id}", status_code=204)
async def delete_file(file_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    wf = await db.get(WorkspaceFile, file_id)
    if wf is None:
        raise NotFoundError("File")
    await ensure_member(db, wf.workspace_id, user)
    await db.delete(wf)
    await db.commit()
