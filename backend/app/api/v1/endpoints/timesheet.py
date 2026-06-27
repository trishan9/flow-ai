from __future__ import annotations

import datetime as _dt
import uuid

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.api.v1.guards import ensure_permission
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.crm import Contact
from app.models.task import Task
from app.models.timesheet import TimeEntry
from app.models.user import User
from app.models.workspace import Project
from app.schemas.timesheet import (
    BulkStatusRequest,
    DayBreakdown,
    MemberBreakdown,
    ProjectBreakdown,
    SendTimesheetRequest,
    TimeEntryCreate,
    TimeEntryResponse,
    TimeEntryUpdate,
    TimesheetSummary,
)

router = APIRouter(tags=["timesheet"])

_PERM = "view_timesheet"
STATUSES = ("draft", "submitted", "approved", "rejected", "invoiced")


def _amount(minutes: int, rate: float) -> float:
    return round((minutes / 60) * float(rate or 0), 2)


def _out(e: TimeEntry, project: Project | None = None, contact: Contact | None = None,
         task: Task | None = None) -> TimeEntryResponse:
    return TimeEntryResponse(
        id=e.id, user_id=e.user_id, entry_date=e.entry_date, minutes=e.minutes,
        description=e.description or "", project_id=e.project_id, task_id=e.task_id,
        contact_id=e.contact_id, billable=e.billable, hourly_rate=float(e.hourly_rate or 0),
        status=e.status, created_at=e.created_at,
        project_name=project.name if project else None,
        project_color=project.color if project else None,
        contact_name=contact.name if contact else None,
        task_name=task.name if task else None,
    )


def _range(start: _dt.date | None, end: _dt.date | None) -> tuple[_dt.date, _dt.date]:
    """Default to the current ISO week (Mon-Sun) when no range is given."""
    if start and end:
        return start, end
    today = _dt.date.today()
    monday = today - _dt.timedelta(days=today.weekday())
    return start or monday, end or (monday + _dt.timedelta(days=6))


@router.get("/entries", response_model=list[TimeEntryResponse])
async def list_entries(
    current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    start: _dt.date | None = Query(default=None),
    end: _dt.date | None = Query(default=None),
    user_id: uuid.UUID | None = Query(default=None),
    project_id: uuid.UUID | None = Query(default=None),
    status: str | None = Query(default=None),
) -> list[TimeEntryResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    s, e = _range(start, end)

    q = (
        select(TimeEntry, Project, Contact, Task)
        .outerjoin(Project, TimeEntry.project_id == Project.id)
        .outerjoin(Contact, TimeEntry.contact_id == Contact.id)
        .outerjoin(Task, TimeEntry.task_id == Task.id)
        .where(
            TimeEntry.workspace_id == workspace_id,
            TimeEntry.entry_date >= s,
            TimeEntry.entry_date <= e,
        )
    )
    if user_id:
        q = q.where(TimeEntry.user_id == user_id)
    if project_id:
        q = q.where(TimeEntry.project_id == project_id)
    if status in STATUSES:
        q = q.where(TimeEntry.status == status)
    q = q.order_by(TimeEntry.entry_date.desc(), TimeEntry.created_at.desc())

    rows = (await db.execute(q)).all()
    return [_out(t, p, c, tk) for t, p, c, tk in rows]


@router.get("/summary", response_model=TimesheetSummary)
async def summary(
    current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    start: _dt.date | None = Query(default=None),
    end: _dt.date | None = Query(default=None),
    user_id: uuid.UUID | None = Query(default=None),
) -> TimesheetSummary:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    s, e = _range(start, end)

    base = [TimeEntry.workspace_id == workspace_id, TimeEntry.entry_date >= s, TimeEntry.entry_date <= e]
    if user_id:
        base.append(TimeEntry.user_id == user_id)

    rows = (await db.execute(
        select(TimeEntry, Project).outerjoin(Project, TimeEntry.project_id == Project.id).where(*base)
    )).all()

    total = billable = 0
    amount = 0.0
    by_proj: dict[uuid.UUID | None, dict] = {}
    by_user: dict[uuid.UUID | None, dict] = {}
    by_day: dict[_dt.date, int] = {}

    for t, p in rows:
        total += t.minutes
        by_day[t.entry_date] = by_day.get(t.entry_date, 0) + t.minutes

        pk = t.project_id
        pb = by_proj.setdefault(pk, {
            "name": p.name if p else "No project",
            "color": p.color if p else "#6a7570",
            "minutes": 0, "billable": 0, "amount": 0.0,
        })
        pb["minutes"] += t.minutes

        ub = by_user.setdefault(t.user_id, {"minutes": 0, "billable": 0, "amount": 0.0})
        ub["minutes"] += t.minutes

        if t.billable:
            billable += t.minutes
            a = _amount(t.minutes, float(t.hourly_rate or 0))
            amount += a
            pb["billable"] += t.minutes
            pb["amount"] += a
            ub["billable"] += t.minutes
            ub["amount"] += a

    return TimesheetSummary(
        total_minutes=total, billable_minutes=billable, amount=round(amount, 2),
        entry_count=len(rows),
        by_project=[
            ProjectBreakdown(project_id=k, project_name=v["name"], color=v["color"],
                             minutes=v["minutes"], billable_minutes=v["billable"], amount=round(v["amount"], 2))
            for k, v in sorted(by_proj.items(), key=lambda kv: -kv[1]["minutes"])
        ],
        by_member=[
            MemberBreakdown(user_id=k, minutes=v["minutes"], billable_minutes=v["billable"], amount=round(v["amount"], 2))
            for k, v in sorted(by_user.items(), key=lambda kv: -kv[1]["minutes"])
        ],
        by_day=[DayBreakdown(day=d, minutes=m) for d, m in sorted(by_day.items())],
    )


@router.post("/entries", response_model=TimeEntryResponse, status_code=201)
async def create_entry(
    body: TimeEntryCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> TimeEntryResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    data = body.model_dump()
    data["user_id"] = data.get("user_id") or user.id
    entry = TimeEntry(workspace_id=workspace_id, **data)
    db.add(entry)
    await db.flush()
    await db.refresh(entry)
    project = await db.get(Project, entry.project_id) if entry.project_id else None
    contact = await db.get(Contact, entry.contact_id) if entry.contact_id else None
    task = await db.get(Task, entry.task_id) if entry.task_id else None
    return _out(entry, project, contact, task)


async def _get(db, workspace_id: uuid.UUID, entry_id: uuid.UUID) -> TimeEntry:
    e = await db.get(TimeEntry, entry_id)
    if e is None or e.workspace_id != workspace_id:
        raise NotFoundError("Time entry")
    return e


@router.patch("/entries/{entry_id}", response_model=TimeEntryResponse)
async def update_entry(
    entry_id: uuid.UUID, body: TimeEntryUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> TimeEntryResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    e = await _get(db, workspace_id, entry_id)
    payload = body.model_dump(exclude_unset=True)
    if "status" in payload and payload["status"] not in STATUSES:
        payload.pop("status")
    for k, v in payload.items():
        setattr(e, k, v)
    await db.flush()
    await db.refresh(e)
    project = await db.get(Project, e.project_id) if e.project_id else None
    contact = await db.get(Contact, e.contact_id) if e.contact_id else None
    task = await db.get(Task, e.task_id) if e.task_id else None
    return _out(e, project, contact, task)


@router.delete("/entries/{entry_id}", status_code=204)
async def delete_entry(
    entry_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    await db.delete(await _get(db, workspace_id, entry_id))


@router.post("/entries/bulk-status", response_model=list[TimeEntryResponse])
async def bulk_status(
    body: BulkStatusRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[TimeEntryResponse]:
    """Submit / approve / reject many entries at once (the approval workflow)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    if body.status not in STATUSES:
        raise AppError("Unknown status.", 422)
    if not body.ids:
        return []
    rows = (await db.execute(
        select(TimeEntry).where(TimeEntry.workspace_id == workspace_id, TimeEntry.id.in_(body.ids))
    )).scalars().all()
    for e in rows:
        e.status = body.status
    await db.flush()
    return [_out(e) for e in rows]


@router.post("/send", status_code=204)
async def send_timesheet(
    body: SendTimesheetRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    """Email a timesheet summary to a client. Same Resend path as invoices - logs
    instead of raising when RESEND_API_KEY isn't set."""
    from app.services.auth.email import send_timesheet_email

    user: User = current_user  # type: ignore[assignment]
    ws = await ensure_permission(db, workspace_id, user, _PERM)
    to = (body.to or "").strip()
    if not to:
        raise AppError("Add a recipient email.", 422)
    send_timesheet_email(
        to=to,
        workspace=getattr(ws, "name", "FlowAI"),
        period_label=body.period_label or "",
        total_hours=body.total_hours or 0,
        amount=body.amount or 0,
        message=body.message,
        subject=body.subject,
    )
