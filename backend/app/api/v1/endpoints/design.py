from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from fastapi.responses import Response
from pydantic import BaseModel

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.user import User
from app.repositories.design import DesignProjectRepository, DesignVersionRepository
from app.schemas.design import (
    DesignProjectCreate,
    DesignProjectResponse,
    DesignProjectSummary,
    DesignProjectUpdate,
    DesignVersionDetail,
    DesignVersionResponse,
    SharedDeckResponse,
)

router = APIRouter(tags=["design"])


@router.get("/projects", response_model=list[DesignProjectSummary])
async def list_projects(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    kind: str | None = None,
) -> list[DesignProjectSummary]:
    """History of saved designs / decks for the workspace (newest first)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await DesignProjectRepository(db).list(workspace_id, kind=kind)
    return [DesignProjectSummary.model_validate(p) for p in items]


@router.post("/projects", response_model=DesignProjectResponse, status_code=201)
async def create_project(
    body: DesignProjectCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> DesignProjectResponse:
    """Save a new design / deck and snapshot its first version."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    repo = DesignProjectRepository(db)
    project = await repo.create(
        workspace_id=workspace_id, author_id=user.id,
        kind=body.kind, title=body.title, prompt=body.prompt, style=body.style, data=body.data,
    )
    await DesignVersionRepository(db).snapshot(
        project.id, label=body.version_label or "Initial", data=body.data, note=body.prompt, author_id=user.id,
    )
    return DesignProjectResponse.model_validate(project)


@router.get("/projects/{project_id}", response_model=DesignProjectResponse)
async def get_project(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> DesignProjectResponse:
    user: User = current_user  # type: ignore[assignment]
    project = await DesignProjectRepository(db).get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    return DesignProjectResponse.model_validate(project)


@router.put("/projects/{project_id}", response_model=DesignProjectResponse)
async def update_project(
    project_id: uuid.UUID, body: DesignProjectUpdate, current_user: CurrentUser, db: DbDep
) -> DesignProjectResponse:
    """Update a project's data/title. Pass `snapshot_label` to also record a
    version (used when the AI iterates or the user asks to keep a checkpoint)."""
    user: User = current_user  # type: ignore[assignment]
    repo = DesignProjectRepository(db)
    project = await repo.get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    updates = body.model_dump(exclude_unset=True, exclude={"snapshot_label", "snapshot_note"})
    project = await repo.update(project, updates)
    if body.snapshot_label:
        await DesignVersionRepository(db).snapshot(
            project.id, label=body.snapshot_label, data=project.data, note=body.snapshot_note, author_id=user.id,
        )
    return DesignProjectResponse.model_validate(project)


@router.delete("/projects/{project_id}", status_code=204)
async def delete_project(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = DesignProjectRepository(db)
    project = await repo.get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    await repo.delete(project)


# ── Versions ─────────────────────────────────────────────────────────────────

@router.get("/projects/{project_id}/versions", response_model=list[DesignVersionResponse])
async def list_versions(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> list[DesignVersionResponse]:
    user: User = current_user  # type: ignore[assignment]
    project = await DesignProjectRepository(db).get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    versions = await DesignVersionRepository(db).list(project_id)
    return [DesignVersionResponse.model_validate(v) for v in versions]


@router.get("/projects/{project_id}/versions/{version_id}", response_model=DesignVersionDetail)
async def get_version(project_id: uuid.UUID, version_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> DesignVersionDetail:
    user: User = current_user  # type: ignore[assignment]
    project = await DesignProjectRepository(db).get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    version = await DesignVersionRepository(db).get(version_id)
    if version is None or version.project_id != project_id:
        raise NotFoundError("Version")
    return DesignVersionDetail.model_validate(version)


# ── Share (Canva-style public present link) ──────────────────────────────────

@router.post("/projects/{project_id}/share")
async def share_project(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> dict:
    user: User = current_user  # type: ignore[assignment]
    repo = DesignProjectRepository(db)
    project = await repo.get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    token = await repo.ensure_share_token(project)
    return {"share_token": token}


@router.delete("/projects/{project_id}/share", status_code=204)
async def unshare_project(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = DesignProjectRepository(db)
    project = await repo.get(project_id)
    if project is None:
        raise NotFoundError("Design")
    await ensure_member(db, project.workspace_id, user)
    await repo.update(project, {"share_token": None})


@router.get("/shared/{token}", response_model=SharedDeckResponse)
async def get_shared(token: str, db: DbDep) -> SharedDeckResponse:
    """PUBLIC - no auth. Returns a shared deck/design for the present link."""
    project = await DesignProjectRepository(db).get_by_share_token(token)
    if project is None:
        raise NotFoundError("Shared design")
    return SharedDeckResponse(title=project.title, kind=project.kind, data=project.data)


# ── PowerPoint export (server-side, so the frontend stays Turbopack-friendly) ─

class DeckPptxRequest(BaseModel):
    workspace_id: uuid.UUID
    title: str = "deck"
    theme: str = "clean"
    slides: list[dict] = []


@router.post("/deck/pptx")
async def deck_pptx(body: DeckPptxRequest, current_user: CurrentUser, db: DbDep):
    """Render a deck to a real .pptx file and stream it back for download."""
    from app.services.pptx_export import build_pptx

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)
    if not body.slides:
        raise AppError("No slides to export.", 422)
    try:
        data = build_pptx(body.title or "deck", body.slides, body.theme)
    except Exception as exc:  # noqa: BLE001
        raise AppError(f"PowerPoint export failed: {exc}", 500)
    safe = (body.title or "deck").strip().replace('"', "") or "deck"
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        headers={"Content-Disposition": f'attachment; filename="{safe}.pptx"'},
    )
