from __future__ import annotations

import asyncio
import datetime as _dt
import uuid

from fastapi import APIRouter, Query
from sqlalchemy import delete as sa_delete
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.dependencies import DbDep, SuperAdmin
from app.core.exceptions import AppError, NotFoundError
from app.models.automation import Automation, AutomationRun, AutomationTemplate
from app.models.billing import Payment
from app.models.chat import Message
from app.models.content import Decision, Document
from app.models.file import WorkspaceFile
from app.models.integration import IntegrationConnection
from app.models.meeting import Meeting
from app.models.session import Session
from app.models.task import Task
from app.models.usage import UsageEvent
from app.models.user import User
from app.models.workspace import Project, Workspace, WorkspaceMember
from app.schemas.admin import (
    AdminActionList,
    AdminActionRow,
    AdminAIConfig,
    AdminAIFeatureUsage,
    AdminAuditList,
    AdminAuditRow,
    AutomationTemplateCreate,
    AutomationTemplateRow,
    AutomationTemplateUpdate,
    AdminAutomationRow,
    AdminAutomationUpdate,
    AdminBillingResponse,
    AdminDocumentList,
    AdminDocumentRow,
    AdminIntegrationRow,
    AdminIntegrationsResponse,
    AdminMemberRow,
    AdminMemberUpdate,
    AdminPaymentRow,
    AdminPlanRow,
    AdminProjectList,
    AdminProjectRow,
    AdminStats,
    AdminUserList,
    AdminUserRow,
    AdminUserUpdate,
    AdminWorkspaceDetail,
    AdminWorkspaceList,
    AdminWorkspaceProject,
    AdminWorkspaceRow,
    AdminWorkspaceUpdate,
    DailyCount,
    DailyUsage,
    PlatformSettingsResponse,
    PlatformSettingsUpdate,
)
from app.models.notification import Activity
from app.models.platform import AdminAuditLog
from app.services.admin_audit import record_admin_audit
from app.services.ai import gemini
from app.services.billing.plans import PLANS
from app.services.platform import get_platform_settings, update_platform_settings

router = APIRouter(tags=["admin"])

_MAX_PER_PAGE = 100


def _page_bounds(page: int, per_page: int) -> tuple[int, int]:
    return (page - 1) * per_page, per_page


def _now() -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc)


# ---------------------------------------------------------------------------
# Overview stats
# ---------------------------------------------------------------------------


@router.get("/stats", response_model=AdminStats)
async def platform_stats(admin: SuperAdmin) -> AdminStats:
    """Whole-platform counters and 30-day time series for the admin overview.

    The DB is remote (~0.5s RTT), so the counters are bundled into one SELECT of
    scalar subqueries and the remaining group-bys run concurrently on their own
    pooled connections.
    """
    now = _now()
    since_30d = now - _dt.timedelta(days=30)
    since_7d = now - _dt.timedelta(days=7)
    since_24h = now - _dt.timedelta(hours=24)

    def _count(model, *where) -> object:
        stmt = select(func.count()).select_from(model)
        if where:
            stmt = stmt.where(*where)
        return stmt.scalar_subquery()

    async def counts() -> tuple:
        async with AsyncSessionLocal() as db:
            row = (await db.execute(select(
                _count(User),
                _count(User, User.is_active.is_(True)),
                _count(User, User.is_verified.is_(True)),
                _count(User, User.created_at >= since_7d),
                _count(Session, Session.last_seen_at >= since_24h, Session.revoked.is_(False)),
                _count(Workspace),
                _count(Project),
                _count(Task),
                _count(Document),
                _count(Decision),
                _count(Message),
                _count(Meeting),
                _count(WorkspaceFile),
                select(func.coalesce(func.sum(WorkspaceFile.size), 0)).scalar_subquery(),
                _count(Automation),
                _count(Automation, Automation.is_active.is_(True)),
                _count(IntegrationConnection),
                _count(UsageEvent, UsageEvent.created_at >= since_30d),
                select(func.coalesce(func.sum(UsageEvent.credits), 0))
                .where(UsageEvent.created_at >= since_30d).scalar_subquery(),
                select(func.coalesce(func.sum(UsageEvent.tokens), 0))
                .where(UsageEvent.created_at >= since_30d).scalar_subquery(),
                _count(Payment, Payment.status == "paid"),
            ))).one()
            return tuple(int(v) for v in row)

    async def groups() -> tuple[dict[str, int], dict[str, float]]:
        async with AsyncSessionLocal() as db:
            plan_rows = (await db.execute(
                select(Workspace.plan, func.count()).group_by(Workspace.plan)
            )).all()
            revenue_rows = (await db.execute(
                select(Payment.currency, func.coalesce(func.sum(Payment.amount), 0))
                .where(Payment.status == "paid").group_by(Payment.currency)
            )).all()
            return (
                {plan: int(n) for plan, n in plan_rows},
                {cur: float(total) for cur, total in revenue_rows},
            )

    async def series() -> tuple[list[DailyCount], list[DailyUsage]]:
        async with AsyncSessionLocal() as db:
            day_u = func.date_trunc("day", User.created_at)
            signup_rows = (await db.execute(
                select(day_u, func.count()).where(User.created_at >= since_30d)
                .group_by(day_u).order_by(day_u)
            )).all()
            day_a = func.date_trunc("day", UsageEvent.created_at)
            ai_rows = (await db.execute(
                select(day_a, func.coalesce(func.sum(UsageEvent.credits), 0), func.count())
                .where(UsageEvent.created_at >= since_30d).group_by(day_a).order_by(day_a)
            )).all()
            return (
                [DailyCount(date=d.date().isoformat(), count=int(n)) for d, n in signup_rows],
                [DailyUsage(date=d.date().isoformat(), credits=int(c), requests=int(r))
                 for d, c, r in ai_rows],
            )

    (c, (plan_dist, revenue), (signups_daily, ai_daily)) = await asyncio.gather(
        counts(), groups(), series()
    )

    return AdminStats(
        users_total=c[0], users_active=c[1], users_verified=c[2], users_new_7d=c[3],
        sessions_active_24h=c[4], workspaces_total=c[5],
        plan_distribution=plan_dist,
        projects_total=c[6], tasks_total=c[7], docs_total=c[8], decisions_total=c[9],
        messages_total=c[10], meetings_total=c[11], files_total=c[12], files_bytes=c[13],
        automations_total=c[14], automations_active=c[15], integrations_total=c[16],
        ai_requests_30d=c[17], ai_credits_30d=c[18], ai_tokens_30d=c[19],
        payments_paid=c[20], revenue=revenue,
        signups_daily=signups_daily, ai_daily=ai_daily,
    )


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------


@router.get("/users", response_model=AdminUserList)
async def list_users(
    admin: SuperAdmin, db: DbDep,
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=25, ge=1, le=_MAX_PER_PAGE),
) -> AdminUserList:
    offset, limit = _page_bounds(page, per_page)
    ws_count = (
        select(func.count()).where(WorkspaceMember.user_id == User.id).scalar_subquery()
    )
    stmt = select(User, ws_count, func.count().over()).order_by(User.created_at.desc())
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(User.email.ilike(like), User.name.ilike(like)))
    rows = (await db.execute(stmt.offset(offset).limit(limit))).all()
    total = int(rows[0][2]) if rows else 0
    items = [
        AdminUserRow(
            id=u.id, email=u.email, name=u.name, avatar_url=u.avatar_url,
            is_active=u.is_active, is_verified=u.is_verified, is_superadmin=u.is_superadmin,
            workspace_count=int(wc), created_at=u.created_at,
        )
        for u, wc, _ in rows
    ]
    return AdminUserList(items=items, total=total, page=page, per_page=per_page)


async def _get_user(db: AsyncSession, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundError("User")
    return user


@router.patch("/users/{user_id}", response_model=AdminUserRow)
async def update_user(
    user_id: uuid.UUID, body: AdminUserUpdate, admin: SuperAdmin, db: DbDep
) -> AdminUserRow:
    user = await _get_user(db, user_id)
    is_self = user.id == admin.id  # type: ignore[attr-defined]
    if is_self and body.is_superadmin is False:
        raise AppError("You cannot remove your own superadmin access")
    if is_self and body.is_active is False:
        raise AppError("You cannot deactivate your own account")
    changes = {
        field: getattr(body, field)
        for field in ("name", "is_active", "is_verified", "is_superadmin")
        if getattr(body, field) is not None
    }
    for field, value in changes.items():
        setattr(user, field, value)
    await db.flush()
    await record_admin_audit(
        db, actor=admin, action="user.updated", target_type="user", target_id=user.id,
        summary=f"updated user {user.email}", meta={"changes": changes},
    )
    ws_count = (await db.execute(
        select(func.count()).where(WorkspaceMember.user_id == user.id)
    )).scalar_one()
    return AdminUserRow(
        id=user.id, email=user.email, name=user.name, avatar_url=user.avatar_url,
        is_active=user.is_active, is_verified=user.is_verified,
        is_superadmin=user.is_superadmin,
        workspace_count=int(ws_count), created_at=user.created_at,
    )


@router.delete("/users/{user_id}", status_code=204)
async def delete_user(user_id: uuid.UUID, admin: SuperAdmin, db: DbDep) -> None:
    user = await _get_user(db, user_id)
    if user.id == admin.id:  # type: ignore[attr-defined]
        raise AppError("You cannot delete your own account from the admin panel")
    email = user.email
    # Workspaces owned by the user cascade-delete with all their content.
    await db.delete(user)
    await record_admin_audit(
        db, actor=admin, action="user.deleted", target_type="user", target_id=user_id,
        summary=f"deleted user {email}",
    )


# ---------------------------------------------------------------------------
# Workspaces
# ---------------------------------------------------------------------------


def _workspace_row(ws: Workspace, owner_name, owner_email, members, projects) -> AdminWorkspaceRow:
    return AdminWorkspaceRow(
        id=ws.id, name=ws.name, slug=ws.slug, plan=ws.plan, color=ws.color,
        icon=ws.icon, icon_kind=ws.icon_kind, icon_name=ws.icon_name, image_url=ws.image_url,
        owner_name=owner_name, owner_email=owner_email,
        member_count=int(members), project_count=int(projects), created_at=ws.created_at,
    )


@router.get("/workspaces", response_model=AdminWorkspaceList)
async def list_workspaces(
    admin: SuperAdmin, db: DbDep,
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=25, ge=1, le=_MAX_PER_PAGE),
) -> AdminWorkspaceList:
    offset, limit = _page_bounds(page, per_page)
    member_count = (
        select(func.count()).where(WorkspaceMember.workspace_id == Workspace.id).scalar_subquery()
    )
    project_count = (
        select(func.count()).where(Project.workspace_id == Workspace.id).scalar_subquery()
    )
    stmt = (
        select(Workspace, User.name, User.email, member_count, project_count, func.count().over())
        .join(User, User.id == Workspace.owner_id)
        .order_by(Workspace.created_at.desc())
    )
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Workspace.name.ilike(like), Workspace.slug.ilike(like)))
    rows = (await db.execute(stmt.offset(offset).limit(limit))).all()
    total = int(rows[0][5]) if rows else 0
    items = [_workspace_row(ws, on, oe, mc, pc) for ws, on, oe, mc, pc, _ in rows]
    return AdminWorkspaceList(items=items, total=total, page=page, per_page=per_page)


@router.get("/workspaces/{workspace_id}", response_model=AdminWorkspaceDetail)
async def workspace_detail(
    workspace_id: uuid.UUID, admin: SuperAdmin, db: DbDep
) -> AdminWorkspaceDetail:
    since_30d = _now() - _dt.timedelta(days=30)
    row = (await db.execute(
        select(Workspace, User.name, User.email)
        .join(User, User.id == Workspace.owner_id)
        .where(Workspace.id == workspace_id)
    )).first()
    if row is None:
        raise NotFoundError("Workspace")
    ws, owner_name, owner_email = row

    async def members() -> list[AdminMemberRow]:
        async with AsyncSessionLocal() as sdb:
            rows = (await sdb.execute(
                select(WorkspaceMember, User)
                .join(User, User.id == WorkspaceMember.user_id)
                .where(WorkspaceMember.workspace_id == workspace_id)
                .order_by(WorkspaceMember.joined_at)
            )).all()
            return [
                AdminMemberRow(
                    user_id=m.user_id, email=u.email, name=u.name, avatar_url=u.avatar_url,
                    role=m.role, joined_at=m.joined_at,
                )
                for m, u in rows
            ]

    async def projects() -> list[AdminWorkspaceProject]:
        async with AsyncSessionLocal() as sdb:
            task_count = (
                select(func.count()).where(Task.project_id == Project.id).scalar_subquery()
            )
            rows = (await sdb.execute(
                select(Project, task_count)
                .where(Project.workspace_id == workspace_id)
                .order_by(Project.created_at)
            )).all()
            return [
                AdminWorkspaceProject(
                    id=p.id, name=p.name, color=p.color, task_count=int(tc), created_at=p.created_at
                )
                for p, tc in rows
            ]

    async def usage() -> tuple[int, int]:
        async with AsyncSessionLocal() as sdb:
            row = (await sdb.execute(
                select(
                    func.coalesce(func.sum(UsageEvent.credits), 0),
                    func.coalesce(func.sum(UsageEvent.tokens), 0),
                ).where(UsageEvent.workspace_id == workspace_id, UsageEvent.created_at >= since_30d)
            )).one()
            return int(row[0]), int(row[1])

    async def payments() -> list[AdminPaymentRow]:
        async with AsyncSessionLocal() as sdb:
            rows = (await sdb.execute(
                select(Payment, User.email)
                .outerjoin(User, User.id == Payment.user_id)
                .where(Payment.workspace_id == workspace_id)
                .order_by(Payment.created_at.desc()).limit(20)
            )).all()
            return [
                AdminPaymentRow(
                    id=p.id, workspace_id=p.workspace_id, workspace_name=None, user_email=email,
                    provider=p.provider, plan=p.plan, amount=float(p.amount), currency=p.currency,
                    status=p.status, created_at=p.created_at,
                )
                for p, email in rows
            ]

    member_rows, project_rows, (credits_30d, tokens_30d), payment_rows = await asyncio.gather(
        members(), projects(), usage(), payments()
    )
    base = _workspace_row(ws, owner_name, owner_email, len(member_rows), len(project_rows))
    return AdminWorkspaceDetail(
        **base.model_dump(),
        members=member_rows, projects=project_rows,
        credits_30d=credits_30d, tokens_30d=tokens_30d, payments=payment_rows,
    )


@router.patch("/workspaces/{workspace_id}", response_model=AdminWorkspaceRow)
async def update_workspace(
    workspace_id: uuid.UUID, body: AdminWorkspaceUpdate, admin: SuperAdmin, db: DbDep
) -> AdminWorkspaceRow:
    ws = await db.get(Workspace, workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    changes: dict[str, str] = {}
    if body.plan is not None:
        if body.plan not in PLANS:
            raise AppError(f"Unknown plan '{body.plan}'")
        ws.plan = changes["plan"] = body.plan
    if body.name is not None:
        ws.name = changes["name"] = body.name
    await db.flush()
    await record_admin_audit(
        db, actor=admin, action="workspace.updated", target_type="workspace", target_id=ws.id,
        summary=f"updated workspace “{ws.name}”", meta={"changes": changes},
    )
    row = (await db.execute(
        select(
            User.name, User.email,
            select(func.count()).where(WorkspaceMember.workspace_id == ws.id).scalar_subquery(),
            select(func.count()).where(Project.workspace_id == ws.id).scalar_subquery(),
        ).where(User.id == ws.owner_id)
    )).one()
    return _workspace_row(ws, row[0], row[1], row[2], row[3])


@router.delete("/workspaces/{workspace_id}", status_code=204)
async def delete_workspace(workspace_id: uuid.UUID, admin: SuperAdmin, db: DbDep) -> None:
    ws = await db.get(Workspace, workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    name = ws.name
    await db.delete(ws)
    await record_admin_audit(
        db, actor=admin, action="workspace.deleted", target_type="workspace",
        target_id=workspace_id, summary=f"deleted workspace “{name}”",
    )


@router.patch("/workspaces/{workspace_id}/members/{user_id}", response_model=AdminMemberRow)
async def update_member(
    workspace_id: uuid.UUID, user_id: uuid.UUID, body: AdminMemberUpdate,
    admin: SuperAdmin, db: DbDep,
) -> AdminMemberRow:
    row = (await db.execute(
        select(WorkspaceMember, User)
        .join(User, User.id == WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.user_id == user_id)
    )).first()
    if row is None:
        raise NotFoundError("Member")
    member, user = row
    if member.role == "owner":
        raise AppError("The workspace owner's role cannot be changed")
    member.role = body.role
    await db.flush()
    await record_admin_audit(
        db, actor=admin, action="member.role_changed", target_type="member", target_id=user_id,
        summary=f"changed {user.email}'s role to {body.role}", meta={"workspace_id": str(workspace_id)},
    )
    return AdminMemberRow(
        user_id=member.user_id, email=user.email, name=user.name, avatar_url=user.avatar_url,
        role=member.role, joined_at=member.joined_at,
    )


@router.delete("/workspaces/{workspace_id}/members/{user_id}", status_code=204)
async def remove_member(
    workspace_id: uuid.UUID, user_id: uuid.UUID, admin: SuperAdmin, db: DbDep
) -> None:
    member = (await db.execute(
        select(WorkspaceMember)
        .where(WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.user_id == user_id)
    )).scalar_one_or_none()
    if member is None:
        raise NotFoundError("Member")
    if member.role == "owner":
        raise AppError("The workspace owner cannot be removed")
    await db.execute(
        sa_delete(WorkspaceMember)
        .where(WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.user_id == user_id)
    )
    await record_admin_audit(
        db, actor=admin, action="member.removed", target_type="member", target_id=user_id,
        summary="removed a member from a workspace", meta={"workspace_id": str(workspace_id)},
    )


# ---------------------------------------------------------------------------
# Projects / Documents
# ---------------------------------------------------------------------------


@router.get("/projects", response_model=AdminProjectList)
async def list_projects(
    admin: SuperAdmin, db: DbDep,
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=25, ge=1, le=_MAX_PER_PAGE),
) -> AdminProjectList:
    offset, limit = _page_bounds(page, per_page)
    task_count = select(func.count()).where(Task.project_id == Project.id).scalar_subquery()
    stmt = (
        select(Project, Workspace.name, task_count, func.count().over())
        .join(Workspace, Workspace.id == Project.workspace_id)
        .order_by(Project.created_at.desc())
    )
    if q:
        stmt = stmt.where(Project.name.ilike(f"%{q}%"))
    rows = (await db.execute(stmt.offset(offset).limit(limit))).all()
    total = int(rows[0][3]) if rows else 0
    items = [
        AdminProjectRow(
            id=p.id, name=p.name, color=p.color, workspace_id=p.workspace_id,
            workspace_name=ws_name, task_count=int(tc), created_at=p.created_at,
        )
        for p, ws_name, tc, _ in rows
    ]
    return AdminProjectList(items=items, total=total, page=page, per_page=per_page)


@router.delete("/projects/{project_id}", status_code=204)
async def delete_project(project_id: uuid.UUID, admin: SuperAdmin, db: DbDep) -> None:
    project = await db.get(Project, project_id)
    if project is None:
        raise NotFoundError("Project")
    name = project.name
    await db.delete(project)
    await record_admin_audit(
        db, actor=admin, action="project.deleted", target_type="project", target_id=project_id,
        summary=f"deleted project “{name}”",
    )


@router.get("/documents", response_model=AdminDocumentList)
async def list_documents(
    admin: SuperAdmin, db: DbDep,
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=25, ge=1, le=_MAX_PER_PAGE),
) -> AdminDocumentList:
    offset, limit = _page_bounds(page, per_page)
    stmt = (
        select(Document, Workspace.name, User.name, User.email, func.count().over())
        .join(Workspace, Workspace.id == Document.workspace_id)
        .outerjoin(User, User.id == Document.author_id)
        .order_by(Document.updated_at.desc())
    )
    if q:
        stmt = stmt.where(Document.title.ilike(f"%{q}%"))
    rows = (await db.execute(stmt.offset(offset).limit(limit))).all()
    total = int(rows[0][4]) if rows else 0
    items = [
        AdminDocumentRow(
            id=d.id, title=d.title, icon=d.icon, workspace_id=d.workspace_id,
            workspace_name=ws_name, author_name=an, author_email=ae, updated_at=d.updated_at,
        )
        for d, ws_name, an, ae, _ in rows
    ]
    return AdminDocumentList(items=items, total=total, page=page, per_page=per_page)


@router.delete("/documents/{document_id}", status_code=204)
async def delete_document(document_id: uuid.UUID, admin: SuperAdmin, db: DbDep) -> None:
    doc = await db.get(Document, document_id)
    if doc is None:
        raise NotFoundError("Document")
    title = doc.title
    await db.delete(doc)
    await record_admin_audit(
        db, actor=admin, action="document.deleted", target_type="document", target_id=document_id,
        summary=f"deleted document “{title}”",
    )


# ---------------------------------------------------------------------------
# Automations / Integrations
# ---------------------------------------------------------------------------


@router.get("/automations", response_model=list[AdminAutomationRow])
async def list_automations(admin: SuperAdmin, db: DbDep) -> list[AdminAutomationRow]:
    runs_total = (
        select(func.count()).where(AutomationRun.automation_id == Automation.id).scalar_subquery()
    )
    runs_failed = (
        select(func.count())
        .where(AutomationRun.automation_id == Automation.id, AutomationRun.status != "success")
        .scalar_subquery()
    )
    last_run = (
        select(func.max(AutomationRun.created_at))
        .where(AutomationRun.automation_id == Automation.id)
        .scalar_subquery()
    )
    rows = (await db.execute(
        select(Automation, Workspace.name, runs_total, runs_failed, last_run)
        .join(Workspace, Workspace.id == Automation.workspace_id)
        .order_by(Automation.created_at.desc())
        .limit(200)
    )).all()
    return [
        AdminAutomationRow(
            id=a.id, name=a.name, workspace_id=a.workspace_id, workspace_name=ws_name,
            is_active=a.is_active, runs_total=int(rt), runs_failed=int(rf),
            last_run_at=lr, created_at=a.created_at,
        )
        for a, ws_name, rt, rf, lr in rows
    ]


@router.patch("/automations/{automation_id}", response_model=AdminAutomationRow)
async def toggle_automation(
    automation_id: uuid.UUID, body: AdminAutomationUpdate, admin: SuperAdmin, db: DbDep
) -> AdminAutomationRow:
    row = (await db.execute(
        select(Automation, Workspace.name)
        .join(Workspace, Workspace.id == Automation.workspace_id)
        .where(Automation.id == automation_id)
    )).first()
    if row is None:
        raise NotFoundError("Automation")
    automation, ws_name = row
    automation.is_active = body.is_active
    await db.flush()
    await record_admin_audit(
        db, actor=admin, action="automation.toggled", target_type="automation",
        target_id=automation.id,
        summary=f"{'resumed' if body.is_active else 'paused'} automation “{automation.name}” in “{ws_name}”",
    )
    stats = (await db.execute(
        select(
            func.count(AutomationRun.id),
            func.count(AutomationRun.id).filter(AutomationRun.status != "success"),
            func.max(AutomationRun.created_at),
        ).where(AutomationRun.automation_id == automation.id)
    )).one()
    return AdminAutomationRow(
        id=automation.id, name=automation.name, workspace_id=automation.workspace_id,
        workspace_name=ws_name, is_active=automation.is_active,
        runs_total=int(stats[0]), runs_failed=int(stats[1]), last_run_at=stats[2],
        created_at=automation.created_at,
    )


@router.get("/integrations", response_model=AdminIntegrationsResponse)
async def list_integrations(admin: SuperAdmin, db: DbDep) -> AdminIntegrationsResponse:
    rows = (await db.execute(
        select(IntegrationConnection, Workspace.name, User.email)
        .join(Workspace, Workspace.id == IntegrationConnection.workspace_id)
        .outerjoin(User, User.id == IntegrationConnection.connected_by)
        .order_by(IntegrationConnection.created_at.desc())
        .limit(500)
    )).all()
    providers: dict[str, int] = {}
    items: list[AdminIntegrationRow] = []
    for conn, ws_name, email in rows:
        providers[conn.provider] = providers.get(conn.provider, 0) + 1
        items.append(AdminIntegrationRow(
            id=conn.id, provider=conn.provider, workspace_id=conn.workspace_id,
            workspace_name=ws_name, account_label=conn.account_label,
            connected_by_email=email, created_at=conn.created_at,
        ))
    return AdminIntegrationsResponse(providers=providers, items=items)


@router.delete("/integrations/{connection_id}", status_code=204)
async def disconnect_integration(
    connection_id: uuid.UUID, admin: SuperAdmin, db: DbDep
) -> None:
    conn = await db.get(IntegrationConnection, connection_id)
    if conn is None:
        raise NotFoundError("Integration connection")
    provider = conn.provider
    await db.delete(conn)
    await record_admin_audit(
        db, actor=admin, action="integration.disconnected", target_type="integration",
        target_id=connection_id, summary=f"disconnected {provider} integration",
        meta={"workspace_id": str(conn.workspace_id)},
    )


# ---------------------------------------------------------------------------
# Billing
# ---------------------------------------------------------------------------


@router.get("/billing", response_model=AdminBillingResponse)
async def billing_overview(
    admin: SuperAdmin,
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=25, ge=1, le=_MAX_PER_PAGE),
) -> AdminBillingResponse:
    offset, limit = _page_bounds(page, per_page)

    async def plan_counts() -> dict[str, int]:
        async with AsyncSessionLocal() as db:
            rows = (await db.execute(
                select(Workspace.plan, func.count()).group_by(Workspace.plan)
            )).all()
            return {plan: int(n) for plan, n in rows}

    async def plan_revenue() -> dict[str, dict[str, float]]:
        async with AsyncSessionLocal() as db:
            rows = (await db.execute(
                select(Payment.plan, Payment.currency, func.coalesce(func.sum(Payment.amount), 0))
                .where(Payment.status == "paid")
                .group_by(Payment.plan, Payment.currency)
            )).all()
            out: dict[str, dict[str, float]] = {}
            for plan, currency, total in rows:
                out.setdefault(plan, {})[currency] = float(total)
            return out

    async def payments() -> tuple[list[AdminPaymentRow], int]:
        async with AsyncSessionLocal() as db:
            rows = (await db.execute(
                select(Payment, Workspace.name, User.email, func.count().over())
                .outerjoin(Workspace, Workspace.id == Payment.workspace_id)
                .outerjoin(User, User.id == Payment.user_id)
                .order_by(Payment.created_at.desc())
                .offset(offset).limit(limit)
            )).all()
            total = int(rows[0][3]) if rows else 0
            return [
                AdminPaymentRow(
                    id=p.id, workspace_id=p.workspace_id, workspace_name=ws_name,
                    user_email=email, provider=p.provider, plan=p.plan,
                    amount=float(p.amount), currency=p.currency, status=p.status,
                    created_at=p.created_at,
                )
                for p, ws_name, email, _ in rows
            ], total

    counts, revenue, (payment_rows, payments_total) = await asyncio.gather(
        plan_counts(), plan_revenue(), payments()
    )
    plans = [
        AdminPlanRow(
            id=plan.id, name=plan.name, usd=plan.usd, npr=plan.npr, seats=plan.seats,
            projects=plan.projects, credits=plan.credits, features=plan.features,
            workspace_count=counts.get(plan.id, 0), revenue=revenue.get(plan.id, {}),
        )
        for plan in PLANS.values()
    ]
    return AdminBillingResponse(plans=plans, payments=payment_rows, payments_total=payments_total)


# ---------------------------------------------------------------------------
# Audit log
# ---------------------------------------------------------------------------


@router.get("/audit", response_model=AdminAuditList)
async def audit_log(
    admin: SuperAdmin, db: DbDep,
    workspace_id: uuid.UUID | None = Query(default=None),
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=50, ge=1, le=200),
) -> AdminAuditList:
    offset, limit = _page_bounds(page, per_page)
    stmt = (
        select(Activity, Workspace.name, func.count().over())
        .outerjoin(Workspace, Workspace.id == Activity.workspace_id)
        .order_by(Activity.created_at.desc())
    )
    if workspace_id is not None:
        stmt = stmt.where(Activity.workspace_id == workspace_id)
    if q:
        stmt = stmt.where(Activity.summary.ilike(f"%{q}%"))
    rows = (await db.execute(stmt.offset(offset).limit(limit))).all()
    total = int(rows[0][2]) if rows else 0
    items = [
        AdminAuditRow(
            id=a.id, verb=a.verb, object_type=a.object_type, summary=a.summary,
            workspace_id=a.workspace_id, workspace_name=ws_name,
            actor_name=(a.meta or {}).get("actor_name"), created_at=a.created_at,
        )
        for a, ws_name, _ in rows
    ]
    return AdminAuditList(items=items, total=total, page=page, per_page=per_page)


@router.get("/audit/platform", response_model=AdminActionList)
async def platform_audit_log(
    admin: SuperAdmin, db: DbDep,
    q: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=50, ge=1, le=200),
) -> AdminActionList:
    """Actions taken by platform admins themselves (suspensions, plan changes,
    settings edits, …) - separate from the per-workspace activity feed."""
    offset, limit = _page_bounds(page, per_page)
    stmt = select(AdminAuditLog, func.count().over()).order_by(AdminAuditLog.created_at.desc())
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(
            AdminAuditLog.summary.ilike(like),
            AdminAuditLog.action.ilike(like),
            AdminAuditLog.actor_email.ilike(like),
        ))
    rows = (await db.execute(stmt.offset(offset).limit(limit))).all()
    total = int(rows[0][1]) if rows else 0
    return AdminActionList(
        items=[AdminActionRow.model_validate(a) for a, _ in rows],
        total=total, page=page, per_page=per_page,
    )


# ---------------------------------------------------------------------------
# Automation templates
# ---------------------------------------------------------------------------


@router.get("/automation-templates", response_model=list[AutomationTemplateRow])
async def list_templates(admin: SuperAdmin, db: DbDep) -> list[AutomationTemplateRow]:
    rows = (await db.execute(
        select(AutomationTemplate).order_by(AutomationTemplate.position, AutomationTemplate.created_at)
    )).scalars().all()
    return [AutomationTemplateRow.model_validate(t) for t in rows]


@router.post("/automation-templates", response_model=AutomationTemplateRow, status_code=201)
async def create_template(
    body: AutomationTemplateCreate, admin: SuperAdmin, db: DbDep
) -> AutomationTemplateRow:
    template = AutomationTemplate(**body.model_dump())
    db.add(template)
    await db.flush()
    await record_admin_audit(
        db, actor=admin, action="template.created", target_type="automation_template",
        target_id=template.id, summary=f"created automation template “{template.name}”",
    )
    return AutomationTemplateRow.model_validate(template)


async def _get_template(db: AsyncSession, template_id: uuid.UUID) -> AutomationTemplate:
    template = await db.get(AutomationTemplate, template_id)
    if template is None:
        raise NotFoundError("Automation template")
    return template


@router.patch("/automation-templates/{template_id}", response_model=AutomationTemplateRow)
async def update_template(
    template_id: uuid.UUID, body: AutomationTemplateUpdate, admin: SuperAdmin, db: DbDep
) -> AutomationTemplateRow:
    template = await _get_template(db, template_id)
    changes = body.model_dump(exclude_none=True)
    for field, value in changes.items():
        setattr(template, field, value)
    await db.flush()
    await record_admin_audit(
        db, actor=admin, action="template.updated", target_type="automation_template",
        target_id=template.id, summary=f"updated automation template “{template.name}”",
        meta={"fields": sorted(changes)},
    )
    # updated_at is server-side onupdate: flush expires it, and letting pydantic
    # touch the expired attribute would lazy-load outside the async context.
    await db.refresh(template)
    return AutomationTemplateRow.model_validate(template)


@router.delete("/automation-templates/{template_id}", status_code=204)
async def delete_template(template_id: uuid.UUID, admin: SuperAdmin, db: DbDep) -> None:
    template = await _get_template(db, template_id)
    name = template.name
    await db.delete(template)
    await record_admin_audit(
        db, actor=admin, action="template.deleted", target_type="automation_template",
        target_id=template_id, summary=f"deleted automation template “{name}”",
    )


# ---------------------------------------------------------------------------
# AI configuration / platform settings
# ---------------------------------------------------------------------------


@router.get("/ai-config", response_model=AdminAIConfig)
async def ai_config(admin: SuperAdmin, db: DbDep) -> AdminAIConfig:
    since_30d = _now() - _dt.timedelta(days=30)
    rows = (await db.execute(
        select(
            UsageEvent.feature,
            func.coalesce(func.sum(UsageEvent.credits), 0),
            func.count(UsageEvent.id),
            func.coalesce(func.sum(UsageEvent.tokens), 0),
        ).where(UsageEvent.created_at >= since_30d)
        .group_by(UsageEvent.feature)
        .order_by(func.sum(UsageEvent.credits).desc())
    )).all()
    provider = "openai" if gemini.openai_active() else ("gemini" if gemini.ai_enabled() else "disabled")
    return AdminAIConfig(
        enabled=gemini.ai_enabled(),
        provider=provider,
        model=gemini.active_model_label(),
        selectable_models=list(gemini.SELECTABLE_MODELS),
        plan_credits={plan.id: plan.credits for plan in PLANS.values()},
        usage_30d=[
            AdminAIFeatureUsage(feature=f, credits=int(c), requests=int(r), tokens=int(t))
            for f, c, r, t in rows
        ],
    )


@router.get("/settings", response_model=PlatformSettingsResponse)
async def platform_settings(admin: SuperAdmin, db: DbDep) -> PlatformSettingsResponse:
    return PlatformSettingsResponse(**await get_platform_settings(db))  # type: ignore[arg-type]


@router.put("/settings", response_model=PlatformSettingsResponse)
async def save_platform_settings(
    body: PlatformSettingsUpdate, admin: SuperAdmin, db: DbDep
) -> PlatformSettingsResponse:
    values = {k: v for k, v in body.model_dump().items() if v is not None}
    if "default_plan" in values and values["default_plan"] not in PLANS:
        raise AppError(f"Unknown plan '{values['default_plan']}'")
    updated = await update_platform_settings(db, values)
    await record_admin_audit(
        db, actor=admin, action="settings.updated", target_type="platform",
        summary=f"updated platform settings ({', '.join(sorted(values))})", meta={"changes": values},
    )
    await db.commit()
    return PlatformSettingsResponse(**updated)  # type: ignore[arg-type]
