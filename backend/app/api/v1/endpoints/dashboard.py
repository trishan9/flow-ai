from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Query
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.models.content import Decision, Document
from app.models.meeting import Meeting
from app.models.notification import Activity
from app.models.session import Session
from app.models.task import Task
from app.models.usage import UsageEvent
from app.models.user import User
from app.models.workspace import Project, WorkspaceMember
from app.repositories.workspace import WorkspaceRepository
from app.schemas.dashboard import (
    ActivityItem,
    CreditSlice,
    DashboardOverview,
    DashboardSummary,
    DayItem,
    DecisionItem,
    DocItem,
    MyDayResponse,
    ProjectPulse,
    SearchHit,
    SearchResponse,
    TeamWorkload,
    VelocityPoint,
    WeeklyCredit,
)
from app.services.billing.plans import PLANS, get_plan

router = APIRouter(tags=["dashboard"])

_DONE = {"done", "completed"}
_REVIEW = {"in_review", "review"}
_PROG = {"in_progress", "progress", "doing"}
_FEATURE_LABEL = {
    "ai_code": "AI Code", "ai_content": "Content", "ai_docs": "Docs",
    "ai_design": "Design", "meeting_summary": "Meetings", "briefing": "Briefing",
}


async def _count(db, stmt) -> int:
    return int((await db.execute(stmt)).scalar() or 0)


def _period_start() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


@router.get("/dashboard/summary", response_model=DashboardSummary)
async def dashboard_summary(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> DashboardSummary:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)

    task_base = select(func.count()).select_from(Task).where(Task.workspace_id == workspace_id)
    return DashboardSummary(
        tasks_total=await _count(db, task_base),
        tasks_completed=await _count(db, task_base.where(Task.status == "completed")),
        tasks_in_progress=await _count(db, task_base.where(Task.status == "in_progress")),
        tasks_overdue=await _count(
            db, task_base.where(Task.due_date < date.today(), Task.status != "completed")
        ),
        members_count=await _count(
            db,
            select(func.count()).select_from(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id
            ),
        ),
        projects_count=await _count(
            db, select(func.count()).select_from(Project).where(Project.workspace_id == workspace_id)
        ),
        documents_count=await _count(
            db, select(func.count()).select_from(Document).where(Document.workspace_id == workspace_id)
        ),
        decisions_count=await _count(
            db, select(func.count()).select_from(Decision).where(Decision.workspace_id == workspace_id)
        ),
        upcoming_meetings=await _count(
            db,
            select(func.count()).select_from(Meeting).where(
                Meeting.workspace_id == workspace_id, Meeting.status == "upcoming"
            ),
        ),
    )


@router.get("/dashboard/overview", response_model=DashboardOverview)
async def dashboard_overview(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> DashboardOverview:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    ws = await WorkspaceRepository(db).get_by_id(workspace_id)
    plan = get_plan(getattr(ws, "plan", "free")) or PLANS["free"]
    now = datetime.now(timezone.utc)
    today = now.date()

    # ── Members (and a user lookup map for names/avatars) ──
    members = (
        await db.execute(
            select(WorkspaceMember)
            .where(WorkspaceMember.workspace_id == workspace_id)
            .options(selectinload(WorkspaceMember.user))
            .order_by(WorkspaceMember.joined_at.asc())
        )
    ).scalars().all()
    umap: dict[uuid.UUID, User] = {m.user_id: m.user for m in members if m.user}

    # ── Online presence (active session seen in the last 10 min) ──
    online_rows = (
        await db.execute(
            select(Session.user_id)
            .where(Session.revoked.is_(False), Session.last_seen_at >= now - timedelta(minutes=10))
            .distinct()
        )
    ).scalars().all()
    online_ids = set(online_rows)

    # ── Tasks (one fetch, bucketed in Python) ──
    tasks = (
        await db.execute(select(Task).where(Task.workspace_id == workspace_id))
    ).scalars().all()

    open_by_assignee: dict[uuid.UUID, int] = defaultdict(int)
    pulse: dict[uuid.UUID | None, dict] = {}
    created_per_week = [0] * 8
    shipped_per_week = [0] * 8
    spark = [0] * 7
    in_flight = 0
    completed = 0

    def _bucket(s: str) -> str:
        if s in _DONE:
            return "done"
        if s in _REVIEW:
            return "in_review"
        if s in _PROG:
            return "in_progress"
        return "todo"

    for t in tasks:
        b = _bucket(t.status)
        if b == "done":
            completed += 1
        else:
            in_flight += 1
            if t.assignee_id:
                open_by_assignee[t.assignee_id] += 1
        pp = pulse.setdefault(t.project_id, {"todo": 0, "in_progress": 0, "in_review": 0, "done": 0})
        pp[b] += 1
        # velocity buckets (last 8 weeks)
        created = t.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if created:
            wk = (today - created.date()).days // 7
            if 0 <= wk < 8:
                created_per_week[7 - wk] += 1
            d = (today - created.date()).days
            if 0 <= d < 7:
                spark[6 - d] += 1
        if b == "done":
            upd = t.updated_at
            if upd and upd.tzinfo is None:
                upd = upd.replace(tzinfo=timezone.utc)
            if upd:
                wk = (today - upd.date()).days // 7
                if 0 <= wk < 8:
                    shipped_per_week[7 - wk] += 1

    velocity = [
        VelocityPoint(label=f"W{i + 1}", planned=created_per_week[i], shipped=shipped_per_week[i])
        for i in range(8)
    ]

    # ── Projects + pulse ──
    projects = (
        await db.execute(select(Project).where(Project.workspace_id == workspace_id))
    ).scalars().all()
    project_pulse: list[ProjectPulse] = []
    for p in projects:
        pp = pulse.get(p.id, {"todo": 0, "in_progress": 0, "in_review": 0, "done": 0})
        total = sum(pp.values())
        health = round(pp["done"] / total * 100) if total else 100
        project_pulse.append(ProjectPulse(
            id=str(p.id), name=p.name, color=p.color,
            todo=pp["todo"], in_progress=pp["in_progress"], in_review=pp["in_review"],
            done=pp["done"], total=total, health=health,
        ))
    project_pulse.sort(key=lambda x: x.total, reverse=True)

    # ── Team workload ──
    team = [
        TeamWorkload(
            user_id=str(m.user_id),
            name=getattr(m.user, "name", None),
            email=getattr(m.user, "email", None),
            avatar_url=getattr(m.user, "avatar_url", None),
            role=m.role,
            open_tasks=open_by_assignee.get(m.user_id, 0),
            online=m.user_id in online_ids,
        )
        for m in members
    ]
    team.sort(key=lambda x: x.open_tasks, reverse=True)

    # ── Credits (this billing period) ──
    period_start = _period_start()
    usage_rows = (
        await db.execute(
            select(UsageEvent.feature, UsageEvent.user_id, UsageEvent.credits, UsageEvent.created_at)
            .where(UsageEvent.workspace_id == workspace_id, UsageEvent.created_at >= period_start)
        )
    ).all()
    by_feature: dict[str, int] = defaultdict(int)
    mine_by_feature: dict[str, int] = defaultdict(int)
    weekly: dict[int, dict[str, int]] = {i: defaultdict(int) for i in range(7)}
    for feature, uid, credits, created in usage_rows:
        label = _FEATURE_LABEL.get(feature, feature)
        by_feature[label] += credits
        if uid == user.id:
            mine_by_feature[label] += credits
        c = created.replace(tzinfo=timezone.utc) if created and created.tzinfo is None else created
        if c:
            d = (today - c.date()).days
            if 0 <= d < 7:
                weekly[6 - d][label] += credits

    credits_used = sum(by_feature.values())
    my_used = sum(mine_by_feature.values())
    day_letters = ["M", "T", "W", "T", "F", "S", "S"]
    weekly_credits = [
        WeeklyCredit(
            label=day_letters[(today - timedelta(days=6 - i)).weekday()],
            by_feature=dict(weekly[i]), total=sum(weekly[i].values()),
        )
        for i in range(7)
    ]

    # ── Recent decisions / docs / activity ──
    decisions = (
        await db.execute(
            select(Decision).where(Decision.workspace_id == workspace_id)
            .order_by(Decision.created_at.desc()).limit(5)
        )
    ).scalars().all()
    decisions_count = await _count(
        db, select(func.count()).select_from(Decision).where(Decision.workspace_id == workspace_id)
    )

    def _uname(uid):
        u = umap.get(uid)
        return getattr(u, "name", None) or getattr(u, "email", None) if u else None

    recent_decisions = [
        DecisionItem(
            id=str(d.id), code=f"D-{str(d.id)[:4].upper()}", title=d.title,
            owner=_uname(d.author_id), category=d.category, when=d.created_at,
        )
        for d in decisions
    ]

    docs = (
        await db.execute(
            select(Document).where(Document.workspace_id == workspace_id)
            .order_by(Document.updated_at.desc()).limit(5)
        )
    ).scalars().all()
    docs_count = await _count(
        db, select(func.count()).select_from(Document).where(Document.workspace_id == workspace_id)
    )
    recent_docs = [
        DocItem(id=str(d.id), title=d.title, icon=d.icon, author=_uname(d.author_id), when=d.updated_at)
        for d in docs
    ]

    activities = (
        await db.execute(
            select(Activity).where(Activity.workspace_id == workspace_id)
            .order_by(Activity.created_at.desc()).limit(8)
        )
    ).scalars().all()
    activity = [
        ActivityItem(
            verb=a.verb, summary=a.summary,
            actor=(a.meta or {}).get("actor_name") or _uname(a.actor_id),
            when=a.created_at,
        )
        for a in activities
    ]

    upcoming_meetings = await _count(
        db, select(func.count()).select_from(Meeting).where(
            Meeting.workspace_id == workspace_id, Meeting.status == "upcoming"
        )
    )

    return DashboardOverview(
        tasks_in_flight=in_flight,
        tasks_in_flight_spark=spark,
        tasks_completed=completed,
        prs_awaiting=0,
        decisions_count=decisions_count,
        upcoming_meetings=upcoming_meetings,
        members_count=len(members),
        projects_count=len(projects),
        docs_count=docs_count,
        online_count=len([m for m in members if m.user_id in online_ids]),
        credits_total=plan.credits,
        credits_used=credits_used,
        credits_by_feature=[CreditSlice(feature=k, credits=v) for k, v in sorted(by_feature.items(), key=lambda x: -x[1])],
        my_credits_used=my_used,
        my_credits_by_feature=[CreditSlice(feature=k, credits=v) for k, v in sorted(mine_by_feature.items(), key=lambda x: -x[1])],
        weekly_credits=weekly_credits,
        velocity=velocity,
        projects=project_pulse,
        team=team,
        recent_decisions=recent_decisions,
        recent_docs=recent_docs,
        activity=activity,
        server_time=now,
    )


@router.get("/dashboard/my-day", response_model=MyDayResponse)
async def my_day(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...),
    tz: str = Query("Asia/Kathmandu"),
) -> MyDayResponse:
    """An AI-planned day built from the user's real open tasks + today's meetings,
    ordered by Gemini. Falls back to a deterministic plan when AI is unavailable."""
    from zoneinfo import ZoneInfo

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    try:
        tzinfo = ZoneInfo(tz)
    except Exception:
        try:
            tzinfo = ZoneInfo("Asia/Kathmandu")
        except Exception:
            # No tzdata available at all - fall back to the NPT fixed offset.
            tzinfo = timezone(timedelta(hours=5, minutes=45))
    local_now = datetime.now(tzinfo)
    # Platform-safe "Wed, May 20" (avoid %-d which is non-portable).
    date_label = f"{local_now.strftime('%a, %b')} {local_now.day}"

    # Real open tasks assigned to me (or unassigned in my workspace), plus today's meetings.
    tasks = (
        await db.execute(
            select(Task).where(
                Task.workspace_id == workspace_id,
                Task.status.notin_(_DONE),
            ).limit(40)
        )
    ).scalars().all()
    mine = [t for t in tasks if t.assignee_id == user.id] or tasks[:8]

    meetings = (
        await db.execute(
            select(Meeting).where(
                Meeting.workspace_id == workspace_id, Meeting.status == "upcoming"
            ).limit(10)
        )
    ).scalars().all()

    # Project name lookup
    proj_rows = (
        await db.execute(select(Project.id, Project.name).where(Project.workspace_id == workspace_id))
    ).all()
    pname = {pid: name for pid, name in proj_rows}

    base_items: list[DayItem] = []
    for t in mine[:8]:
        pri = {"high": "high", "urgent": "high", "medium": "med", "low": "low"}.get(
            (t.priority or "").lower(), "med"
        )
        base_items.append(DayItem(
            time="", title=t.name, project=pname.get(t.project_id), priority=pri,
            meeting=False, task_id=str(t.id), done=False,
        ))
    for m in meetings[:4]:
        base_items.append(DayItem(
            time="", title=m.title, project=m.sprint, priority="", meeting=True,
            attendees=len(m.attendees or []), done=False,
        ))

    from app.api.v1.endpoints.ai import _meter  # local import to avoid cycle
    from app.services.ai.gemini import ai_enabled, generate_json

    if not base_items:
        return MyDayResponse(
            date_label=date_label, timezone=tz,
            summary="Nothing scheduled yet - add tasks or meetings to plan your day.",
            items=[], ai=False,
        )

    if not ai_enabled():
        # Deterministic schedule starting at 9:00, 1h apart.
        start = local_now.replace(hour=9, minute=0, second=0, microsecond=0)
        for i, it in enumerate(base_items):
            it.time = (start + timedelta(hours=i)).strftime("%H:%M")
        return MyDayResponse(
            date_label=date_label, timezone=tz,
            summary=f"{len(base_items)} items planned for today.", items=base_items, ai=False,
        )

    try:
        await _meter(db, user, workspace_id, "briefing")
        listing = "\n".join(
            f"{i}. [{'meeting' if it.meeting else 'task'}] {it.title}"
            f"{' (priority ' + it.priority + ')' if it.priority else ''}"
            for i, it in enumerate(base_items)
        )
        prompt = (
            "You are FlowAI, planning a focused work day. Given these items, return a JSON object "
            'with keys "summary" (one short sentence) and "items" (array). Each item: '
            '{"index": <original index int>, "time": "HH:MM" (24h, schedule between 09:00 and 18:00, '
            'meetings respected, high priority earlier), "priority": "high"|"med"|"low"|""}. '
            f"Order items sensibly. Items:\n{listing}\n"
            f"Local time now is {local_now.strftime('%H:%M')}. Respond with ONLY the JSON."
        )
        data = await generate_json(prompt)
        ordered: list[DayItem] = []
        for slot in data.get("items", []):
            idx = slot.get("index")
            if isinstance(idx, int) and 0 <= idx < len(base_items):
                it = base_items[idx]
                it.time = str(slot.get("time") or it.time)
                if slot.get("priority"):
                    it.priority = str(slot["priority"])
                ordered.append(it)
        # Append any items the model dropped, scheduled after the rest.
        used = {id(x) for x in ordered}
        for it in base_items:
            if id(it) not in used:
                ordered.append(it)
        return MyDayResponse(
            date_label=date_label, timezone=tz,
            summary=str(data.get("summary") or f"{len(ordered)} items planned for today."),
            items=ordered or base_items, ai=True,
        )
    except Exception:
        start = local_now.replace(hour=9, minute=0, second=0, microsecond=0)
        for i, it in enumerate(base_items):
            it.time = (start + timedelta(hours=i)).strftime("%H:%M")
        return MyDayResponse(
            date_label=date_label, timezone=tz,
            summary=f"{len(base_items)} items planned for today.", items=base_items, ai=False,
        )


@router.get("/search", response_model=SearchResponse)
async def search(
    current_user: CurrentUser,
    db: DbDep,
    q: str = Query(..., min_length=1),
    workspace_id: uuid.UUID = Query(...),
) -> SearchResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    like = f"%{q}%"
    hits: list[SearchHit] = []

    tasks = (
        await db.execute(
            select(Task).where(Task.workspace_id == workspace_id, Task.name.ilike(like)).limit(5)
        )
    ).scalars().all()
    hits += [SearchHit(type="task", id=str(t.id), title=t.name, subtitle=t.status) for t in tasks]

    docs = (
        await db.execute(
            select(Document)
            .where(Document.workspace_id == workspace_id, Document.title.ilike(like))
            .limit(5)
        )
    ).scalars().all()
    hits += [SearchHit(type="doc", id=str(d.id), title=d.title) for d in docs]

    decisions = (
        await db.execute(
            select(Decision)
            .where(Decision.workspace_id == workspace_id, Decision.title.ilike(like))
            .limit(5)
        )
    ).scalars().all()
    hits += [
        SearchHit(type="decision", id=str(d.id), title=d.title, subtitle=d.category)
        for d in decisions
    ]

    return SearchResponse(query=q, hits=hits)
