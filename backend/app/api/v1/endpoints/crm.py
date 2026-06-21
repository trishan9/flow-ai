from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.api.v1.guards import ensure_permission
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import NotFoundError
from app.models.crm import Contact, Deal, DealActivity
from app.models.user import User
from app.schemas.crm import (
    ActivityCreate,
    ActivityResponse,
    ContactCreate,
    ContactResponse,
    ContactUpdate,
    DealCreate,
    DealResponse,
    DealUpdate,
    MoveDealRequest,
    PipelineStats,
    StageStat,
)

router = APIRouter(tags=["crm"])

# Pipeline stages. `won`/`lost` are terminal and excluded from open pipeline value.
STAGES = ["lead", "qualified", "proposal", "negotiation", "won", "lost"]
OPEN_STAGES = ["lead", "qualified", "proposal", "negotiation"]

_PERM = "view_crm"


def _deal_out(d: Deal, contact: Contact | None = None) -> DealResponse:
    return DealResponse(
        id=d.id, title=d.title, contact_id=d.contact_id, value=float(d.value or 0),
        currency=d.currency, stage=d.stage, position=d.position, probability=d.probability,
        expected_close=d.expected_close, notes=d.notes, tags=list(d.tags or []),
        owner_id=d.owner_id, created_at=d.created_at,
        contact_name=contact.name if contact else None,
        contact_company=contact.company if contact else None,
    )


# ── Contacts ────────────────────────────────────────────────────────────────

@router.get("/contacts", response_model=list[ContactResponse])
async def list_contacts(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[ContactResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(Contact).where(Contact.workspace_id == workspace_id).order_by(Contact.created_at.desc())
    )).scalars().all()
    counts = dict((await db.execute(
        select(Deal.contact_id, func.count()).where(
            Deal.workspace_id == workspace_id, Deal.contact_id.is_not(None)
        ).group_by(Deal.contact_id)
    )).all())
    return [
        ContactResponse(**{
            **{k: getattr(c, k) for k in ("id", "name", "email", "phone", "company", "title", "website", "notes", "owner_id", "created_at")},
            "tags": list(c.tags or []),
            "deal_count": int(counts.get(c.id, 0)),
        })
        for c in rows
    ]


@router.post("/contacts", response_model=ContactResponse, status_code=201)
async def create_contact(
    body: ContactCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> ContactResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    c = Contact(workspace_id=workspace_id, created_by=user.id, **body.model_dump())
    db.add(c)
    await db.flush()
    await db.refresh(c)
    return ContactResponse(**{
        **{k: getattr(c, k) for k in ("id", "name", "email", "phone", "company", "title", "website", "notes", "owner_id", "created_at")},
        "tags": list(c.tags or []), "deal_count": 0,
    })


async def _get_contact(db, workspace_id: uuid.UUID, contact_id: uuid.UUID) -> Contact:
    c = await db.get(Contact, contact_id)
    if c is None or c.workspace_id != workspace_id:
        raise NotFoundError("Contact")
    return c


@router.patch("/contacts/{contact_id}", response_model=ContactResponse)
async def update_contact(
    contact_id: uuid.UUID, body: ContactUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> ContactResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    c = await _get_contact(db, workspace_id, contact_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    await db.flush()
    await db.refresh(c)
    n = int((await db.execute(
        select(func.count()).select_from(Deal).where(Deal.contact_id == c.id)
    )).scalar_one())
    return ContactResponse(**{
        **{k: getattr(c, k) for k in ("id", "name", "email", "phone", "company", "title", "website", "notes", "owner_id", "created_at")},
        "tags": list(c.tags or []), "deal_count": n,
    })


@router.delete("/contacts/{contact_id}", status_code=204)
async def delete_contact(
    contact_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    c = await _get_contact(db, workspace_id, contact_id)
    await db.delete(c)


# ── Deals ───────────────────────────────────────────────────────────────────

@router.get("/deals", response_model=list[DealResponse])
async def list_deals(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[DealResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(Deal, Contact).outerjoin(Contact, Deal.contact_id == Contact.id)
        .where(Deal.workspace_id == workspace_id)
        .order_by(Deal.position, Deal.created_at.desc())
    )).all()
    return [_deal_out(d, c) for d, c in rows]


@router.post("/deals", response_model=DealResponse, status_code=201)
async def create_deal(
    body: DealCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> DealResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    stage = body.stage if body.stage in STAGES else "lead"
    pos = int((await db.execute(
        select(func.coalesce(func.max(Deal.position), 0)).where(
            Deal.workspace_id == workspace_id, Deal.stage == stage
        )
    )).scalar_one())
    data = body.model_dump()
    data["stage"] = stage
    d = Deal(workspace_id=workspace_id, created_by=user.id, position=pos + 1, **data)
    db.add(d)
    await db.flush()
    await db.refresh(d)
    contact = await db.get(Contact, d.contact_id) if d.contact_id else None
    return _deal_out(d, contact)


async def _get_deal(db, workspace_id: uuid.UUID, deal_id: uuid.UUID) -> Deal:
    d = await db.get(Deal, deal_id)
    if d is None or d.workspace_id != workspace_id:
        raise NotFoundError("Deal")
    return d


@router.patch("/deals/{deal_id}", response_model=DealResponse)
async def update_deal(
    deal_id: uuid.UUID, body: DealUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> DealResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    d = await _get_deal(db, workspace_id, deal_id)
    prev_stage = d.stage
    payload = body.model_dump(exclude_unset=True)
    if "stage" in payload and payload["stage"] not in STAGES:
        payload.pop("stage")
    for k, v in payload.items():
        setattr(d, k, v)
    await db.flush()

    # Record stage changes on the deal timeline so the history is real.
    if "stage" in payload and payload["stage"] != prev_stage:
        db.add(DealActivity(
            deal_id=d.id, workspace_id=workspace_id, kind="stage",
            body=f"moved from {prev_stage} to {d.stage}", actor_id=user.id,
        ))
        await db.flush()

    await db.refresh(d)
    contact = await db.get(Contact, d.contact_id) if d.contact_id else None
    return _deal_out(d, contact)


@router.post("/deals/{deal_id}/move", response_model=DealResponse)
async def move_deal(
    deal_id: uuid.UUID, body: MoveDealRequest, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> DealResponse:
    """Drag-and-drop: set the deal's stage and re-index the target column."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    d = await _get_deal(db, workspace_id, deal_id)
    stage = body.stage if body.stage in STAGES else d.stage
    prev = d.stage
    d.stage = stage

    # Re-index the whole target column from the order the client sent.
    if body.ordered_ids:
        rows = (await db.execute(
            select(Deal).where(Deal.workspace_id == workspace_id, Deal.id.in_(body.ordered_ids))
        )).scalars().all()
        by_id = {r.id: r for r in rows}
        for idx, did in enumerate(body.ordered_ids):
            row = by_id.get(did)
            if row is not None:
                row.position = idx
                row.stage = stage
    await db.flush()

    if prev != stage:
        db.add(DealActivity(
            deal_id=d.id, workspace_id=workspace_id, kind="stage",
            body=f"moved from {prev} to {stage}", actor_id=user.id,
        ))
        await db.flush()

    await db.refresh(d)
    contact = await db.get(Contact, d.contact_id) if d.contact_id else None
    return _deal_out(d, contact)


@router.delete("/deals/{deal_id}", status_code=204)
async def delete_deal(
    deal_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    d = await _get_deal(db, workspace_id, deal_id)
    await db.delete(d)


# ── Deal activities ─────────────────────────────────────────────────────────

@router.get("/deals/{deal_id}/activities", response_model=list[ActivityResponse])
async def list_activities(
    deal_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[ActivityResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    await _get_deal(db, workspace_id, deal_id)
    rows = (await db.execute(
        select(DealActivity).where(DealActivity.deal_id == deal_id).order_by(DealActivity.created_at.desc())
    )).scalars().all()
    return [ActivityResponse.model_validate(r) for r in rows]


@router.post("/deals/{deal_id}/activities", response_model=ActivityResponse, status_code=201)
async def add_activity(
    deal_id: uuid.UUID, body: ActivityCreate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> ActivityResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    await _get_deal(db, workspace_id, deal_id)
    a = DealActivity(
        deal_id=deal_id, workspace_id=workspace_id,
        kind=body.kind if body.kind in ("note", "call", "email", "meeting", "stage") else "note",
        body=body.body, actor_id=user.id,
    )
    db.add(a)
    await db.flush()
    await db.refresh(a)
    return ActivityResponse.model_validate(a)


# ── Pipeline stats ──────────────────────────────────────────────────────────

@router.get("/stats", response_model=PipelineStats)
async def pipeline_stats(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> PipelineStats:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(Deal.stage, func.count(), func.coalesce(func.sum(Deal.value), 0))
        .where(Deal.workspace_id == workspace_id).group_by(Deal.stage)
    )).all()
    by = {stage: (int(c), float(v)) for stage, c, v in rows}
    open_count = sum(by.get(s, (0, 0.0))[0] for s in OPEN_STAGES)
    open_value = sum(by.get(s, (0, 0.0))[1] for s in OPEN_STAGES)
    won_count, won_value = by.get("won", (0, 0.0))
    lost_count, lost_value = by.get("lost", (0, 0.0))
    closed = won_count + lost_count
    return PipelineStats(
        total_open_value=open_value, won_value=won_value, lost_value=lost_value,
        open_count=open_count, won_count=won_count, lost_count=lost_count,
        win_rate=round((won_count / closed) * 100, 1) if closed else 0.0,
        by_stage=[StageStat(stage=s, count=by.get(s, (0, 0.0))[0], value=by.get(s, (0, 0.0))[1]) for s in STAGES],
    )
