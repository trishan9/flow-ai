from __future__ import annotations

import datetime as _dt
import secrets
import uuid

from fastapi import APIRouter, Query
from fastapi.responses import RedirectResponse
from sqlalchemy import select

from app.api.v1.guards import ensure_permission
from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.calendar import CalendarEvent
from app.models.meeting import Meeting
from app.models.user import User
from app.repositories.user import UserRepository
from app.schemas.calendar import (
    CalendarStatus,
    EventCreate,
    EventResponse,
    EventUpdate,
    SyncResult,
)
from app.services.auth.tokens import create_oauth_state
from app.services.gcalendar import (
    CalendarClient,
    CalendarError,
    calendar_authorization_url,
    parse_google_event,
)

router = APIRouter(tags=["calendar"])

_PERM = "view_calendar"
PROVIDER = "gcalendar"


def _out(e: CalendarEvent, meeting: Meeting | None = None) -> EventResponse:
    return EventResponse(
        id=e.id, title=e.title, description=e.description, location=e.location,
        start_at=e.start_at, end_at=e.end_at, all_day=e.all_day, color=e.color, kind=e.kind,
        meeting_id=e.meeting_id, attendees=list(e.attendees or []),
        created_by=e.created_by, created_at=e.created_at,
        google_event_id=e.google_event_id, synced_at=e.synced_at,
        meeting_room=meeting.room_name if meeting else None,
    )


@router.get("/events", response_model=list[EventResponse])
async def list_events(
    current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    start: _dt.datetime | None = Query(default=None),
    end: _dt.datetime | None = Query(default=None),
) -> list[EventResponse]:
    """Events overlapping [start, end). Defaults to a wide window so the month
    grid can page without refetching constantly; past events are included."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    now = _dt.datetime.now(_dt.timezone.utc)
    s = start or (now - _dt.timedelta(days=180))
    e = end or (now + _dt.timedelta(days=365))

    rows = (await db.execute(
        select(CalendarEvent, Meeting)
        .outerjoin(Meeting, CalendarEvent.meeting_id == Meeting.id)
        .where(
            CalendarEvent.workspace_id == workspace_id,
            CalendarEvent.end_at >= s,
            CalendarEvent.start_at <= e,
        )
        .order_by(CalendarEvent.start_at)
    )).all()
    return [_out(ev, m) for ev, m in rows]


@router.post("/events", response_model=EventResponse, status_code=201)
async def create_event(
    body: EventCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> EventResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    if body.end_at < body.start_at:
        raise AppError("The event can't end before it starts.", 422)

    data = body.model_dump(exclude={"create_meeting"})
    meeting: Meeting | None = None

    # Optionally spin up a FlowAI Meet room so the event is joinable in one click.
    if body.create_meeting and not data.get("meeting_id"):
        meeting = Meeting(
            workspace_id=workspace_id, title=body.title, scheduled_at=body.start_at,
            room_name=f"flowai-{secrets.token_hex(6)}", status="upcoming", created_by=user.id,
        )
        db.add(meeting)
        await db.flush()
        data["meeting_id"] = meeting.id

    event = CalendarEvent(workspace_id=workspace_id, created_by=user.id, **data)
    db.add(event)
    await db.flush()
    await db.refresh(event)
    if meeting is None and event.meeting_id:
        meeting = await db.get(Meeting, event.meeting_id)
    return _out(event, meeting)


async def _get(db, workspace_id: uuid.UUID, event_id: uuid.UUID) -> CalendarEvent:
    e = await db.get(CalendarEvent, event_id)
    if e is None or e.workspace_id != workspace_id:
        raise NotFoundError("Event")
    return e


@router.patch("/events/{event_id}", response_model=EventResponse)
async def update_event(
    event_id: uuid.UUID, body: EventUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> EventResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    e = await _get(db, workspace_id, event_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(e, k, v)
    if e.end_at < e.start_at:
        raise AppError("The event can't end before it starts.", 422)
    await db.flush()
    await db.refresh(e)
    meeting = await db.get(Meeting, e.meeting_id) if e.meeting_id else None
    return _out(e, meeting)


@router.delete("/events/{event_id}", status_code=204)
async def delete_event(
    event_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    await db.delete(await _get(db, workspace_id, event_id))


# ── Google Calendar connection ──────────────────────────────────────────────

@router.get("/google/status", response_model=CalendarStatus)
async def google_status(current_user: CurrentUser, db: DbDep) -> CalendarStatus:
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, PROVIDER)
    return CalendarStatus(
        google_connected=account is not None,
        google_account=account.account_label if account else None,
        google_configured=bool(settings.google_client_id),
    )


@router.get("/google/connect")
async def google_connect(current_user: CurrentUser, next: str = "/") -> RedirectResponse:
    """Start the Google Calendar consent flow (calendar.events scope)."""
    if not settings.google_client_id:
        raise AppError("Google OAuth is not configured.", 503)
    user: User = current_user  # type: ignore[assignment]
    safe_next = next if next.startswith("/") else "/"
    state = create_oauth_state("gcalendar_connect", str(user.id), safe_next)
    return RedirectResponse(url=calendar_authorization_url(state))


@router.delete("/google/connection", status_code=204)
async def google_disconnect(current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, PROVIDER)
    if account is not None:
        await db.delete(account)


async def _client(db, user: User) -> tuple[CalendarClient, object]:
    account = await UserRepository(db).get_oauth_account_by_user(user.id, PROVIDER)
    if account is None:
        raise AppError("Connect Google Calendar first.", 409)
    return CalendarClient(account.access_token, account.refresh_token), account


@router.post("/google/sync", response_model=SyncResult)
async def google_sync(
    current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    days_back: int = Query(default=30, le=365),
    days_forward: int = Query(default=90, le=365),
) -> SyncResult:
    """Two-way sync for a window around today.

    PUSH: local events without a google id are created in Google; ones with an id
    are updated. PULL: Google events FlowAI has never seen are imported.
    FlowAI stays the source of truth - we never delete local rows from a pull.
    """
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    client, account = await _client(db, user)

    now = _dt.datetime.now(_dt.timezone.utc)
    lo, hi = now - _dt.timedelta(days=days_back), now + _dt.timedelta(days=days_forward)

    rows = (await db.execute(
        select(CalendarEvent).where(
            CalendarEvent.workspace_id == workspace_id,
            CalendarEvent.end_at >= lo,
            CalendarEvent.start_at <= hi,
        )
    )).scalars().all()

    pushed = 0
    try:
        for ev in rows:
            if ev.google_event_id:
                await client.update_event(ev.google_event_id, ev)
            else:
                created = await client.create_event(ev)
                ev.google_event_id = created.get("id")
                ev.google_calendar_id = "primary"
            ev.synced_at = now
            pushed += 1

        # ── pull ──
        known = {ev.google_event_id for ev in rows if ev.google_event_id}
        remote = await client.list_events(lo, hi)
        pulled = 0
        for item in remote:
            gid = item.get("id")
            if not gid or gid in known:
                continue
            exists = (await db.execute(
                select(CalendarEvent).where(
                    CalendarEvent.workspace_id == workspace_id,
                    CalendarEvent.google_event_id == gid,
                )
            )).scalar_one_or_none()
            if exists is not None:
                continue
            parsed = parse_google_event(item)
            if not parsed:
                continue
            db.add(CalendarEvent(
                workspace_id=workspace_id, created_by=user.id, color="#4285F4",
                kind="general", google_calendar_id="primary", synced_at=now, **parsed,
            ))
            pulled += 1
    except CalendarError as e:
        raise AppError(e.message, e.status)
    finally:
        # Persist a refreshed access token even if the sync later failed.
        if client.token_updated:
            account.access_token = client.token_updated  # type: ignore[attr-defined]

    await db.flush()
    return SyncResult(
        pushed=pushed, pulled=pulled,
        message=f"Pushed {pushed} and imported {pulled} event(s).",
    )
