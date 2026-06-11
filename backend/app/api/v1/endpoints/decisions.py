from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import NotFoundError
from app.models.user import User
from app.repositories.content import DecisionRepository
from app.repositories.notification import ActivityRepository
from app.schemas.content import DecisionCreate, DecisionResponse, DecisionUpdate

router = APIRouter(tags=["decisions"])


class ScanRequest(BaseModel):
    # Which activity to scan; omit for all of them.
    sources: list[str] | None = Field(default=None)


class ScanResponse(BaseModel):
    created: list[DecisionResponse]
    scanned: dict[str, int]
    skipped_duplicates: int
    ai: bool
    note: str | None = None


@router.post("/scan", response_model=ScanResponse)
async def scan_for_decisions(
    body: ScanRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> ScanResponse:
    """Read the workspace's chat, meetings, tasks (+comments) and docs (+comments)
    and log the decisions the team actually made. Idempotent - re-scanning never
    duplicates a decision it already captured."""
    from app.api.v1.endpoints.ai import _flush_tokens, _meter
    from app.services.ai.decision_extractor import scan_workspace

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)

    model = await _meter(db, user, workspace_id, "decision_scan")
    result = await scan_workspace(db, workspace_id, user.id, body.sources, model=model)
    try:
        await _flush_tokens(db)
    except Exception:  # noqa: BLE001
        pass

    for d in result.created:
        await ActivityRepository(db).record(
            workspace_id=workspace_id, actor_id=user.id, verb="logged_decision",
            object_type="decision", object_id=d.id,
            summary=f"AI logged decision “{d.title}”",
            meta={"by_ai": True, "source": (d.source or {}).get("kind")},
        )

    return ScanResponse(
        created=[DecisionResponse.model_validate(d) for d in result.created],
        scanned=result.scanned,
        skipped_duplicates=result.skipped_duplicates,
        ai=result.ai,
        note=result.note,
    )


@router.get("", response_model=list[DecisionResponse])
async def list_decisions(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    category: str | None = None,
    status: str | None = None,
) -> list[DecisionResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await DecisionRepository(db).list(workspace_id, category=category, status=status)
    return [DecisionResponse.model_validate(d) for d in items]


@router.post("", response_model=DecisionResponse, status_code=201)
async def create_decision(
    body: DecisionCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> DecisionResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    payload = body.model_dump()
    if not payload.get("source"):
        payload["source"] = {"kind": "manual", "name": "Logged manually"}
    decision = await DecisionRepository(db).create(
        workspace_id=workspace_id, author_id=user.id, **payload
    )
    await ActivityRepository(db).record(
        workspace_id=workspace_id,
        actor_id=user.id,
        verb="logged_decision",
        object_type="decision",
        object_id=decision.id,
        summary=f"logged decision “{decision.title}”",
    )
    return DecisionResponse.model_validate(decision)


@router.get("/{decision_id}", response_model=DecisionResponse)
async def get_decision(decision_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> DecisionResponse:
    user: User = current_user  # type: ignore[assignment]
    decision = await DecisionRepository(db).get(decision_id)
    if decision is None:
        raise NotFoundError("Decision")
    await ensure_member(db, decision.workspace_id, user)
    return DecisionResponse.model_validate(decision)


@router.patch("/{decision_id}", response_model=DecisionResponse)
async def update_decision(
    decision_id: uuid.UUID, body: DecisionUpdate, current_user: CurrentUser, db: DbDep
) -> DecisionResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = DecisionRepository(db)
    decision = await repo.get(decision_id)
    if decision is None:
        raise NotFoundError("Decision")
    await ensure_member(db, decision.workspace_id, user)
    prev_status = decision.status
    updates = body.model_dump(exclude_unset=True)
    decision = await repo.update(decision, updates)
    if "status" in updates and decision.status != prev_status:
        labels = {"approved": "approved", "rejected": "rejected", "proposed": "reopened as proposed", "needs-review": "flagged for review"}
        await ActivityRepository(db).record(
            workspace_id=decision.workspace_id, actor_id=user.id, verb="decision_status",
            object_type="decision", object_id=decision.id,
            summary=f"{labels.get(decision.status, f'set status to {decision.status}')} this decision",
            meta={"actor_name": getattr(user, "name", None)},
        )
    return DecisionResponse.model_validate(decision)


@router.delete("/{decision_id}", status_code=204)
async def delete_decision(decision_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = DecisionRepository(db)
    decision = await repo.get(decision_id)
    if decision is None:
        raise NotFoundError("Decision")
    await ensure_member(db, decision.workspace_id, user)
    await repo.delete(decision)
