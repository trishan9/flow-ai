from __future__ import annotations

import csv
import datetime as _dt
import io

from fastapi import APIRouter, Query
from fastapi.responses import Response
from sqlalchemy import func, select

from app.core.dependencies import DbDep, SuperAdmin
from app.models.billing import Payment
from app.models.platform import AdminAuditLog
from app.models.usage import UsageEvent
from app.models.user import User
from app.models.workspace import Project, Workspace, WorkspaceMember
from app.services.admin_audit import record_admin_audit

router = APIRouter(tags=["admin"])


def _csv_response(name: str, header: list[str], rows: list[list]) -> Response:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(header)
    writer.writerows(rows)
    stamp = _dt.date.today().isoformat()
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="flowai-{name}-{stamp}.csv"'},
    )


async def _audit_export(db, admin, name: str, rows: int) -> None:
    await record_admin_audit(
        db, actor=admin, action="report.exported", target_type="report",
        summary=f"exported the {name} report ({rows} rows)",
    )


@router.get("/users.csv")
async def users_report(admin: SuperAdmin, db: DbDep) -> Response:
    ws_count = (
        select(func.count()).where(WorkspaceMember.user_id == User.id).scalar_subquery()
    )
    rows = (await db.execute(
        select(User, ws_count).order_by(User.created_at)
    )).all()
    data = [
        [str(u.id), u.email, u.name or "", u.is_active, u.is_verified, u.is_superadmin,
         int(wc), u.created_at.isoformat()]
        for u, wc in rows
    ]
    await _audit_export(db, admin, "users", len(data))
    return _csv_response(
        "users",
        ["id", "email", "name", "is_active", "is_verified", "is_superadmin", "workspaces", "created_at"],
        data,
    )


@router.get("/workspaces.csv")
async def workspaces_report(admin: SuperAdmin, db: DbDep) -> Response:
    member_count = (
        select(func.count()).where(WorkspaceMember.workspace_id == Workspace.id).scalar_subquery()
    )
    project_count = (
        select(func.count()).where(Project.workspace_id == Workspace.id).scalar_subquery()
    )
    rows = (await db.execute(
        select(Workspace, User.email, member_count, project_count)
        .join(User, User.id == Workspace.owner_id)
        .order_by(Workspace.created_at)
    )).all()
    data = [
        [str(ws.id), ws.name, ws.slug, ws.plan, owner_email, int(mc), int(pc),
         ws.created_at.isoformat()]
        for ws, owner_email, mc, pc in rows
    ]
    await _audit_export(db, admin, "workspaces", len(data))
    return _csv_response(
        "workspaces",
        ["id", "name", "slug", "plan", "owner_email", "members", "projects", "created_at"],
        data,
    )


@router.get("/payments.csv")
async def payments_report(admin: SuperAdmin, db: DbDep) -> Response:
    rows = (await db.execute(
        select(Payment, Workspace.name, User.email)
        .outerjoin(Workspace, Workspace.id == Payment.workspace_id)
        .outerjoin(User, User.id == Payment.user_id)
        .order_by(Payment.created_at)
    )).all()
    data = [
        [str(p.id), ws_name or "", email or "", p.provider, p.plan, float(p.amount),
         p.currency, p.status, p.transaction_uuid, p.created_at.isoformat()]
        for p, ws_name, email in rows
    ]
    await _audit_export(db, admin, "payments", len(data))
    return _csv_response(
        "payments",
        ["id", "workspace", "payer_email", "provider", "plan", "amount", "currency",
         "status", "transaction_uuid", "created_at"],
        data,
    )


@router.get("/usage.csv")
async def usage_report(
    admin: SuperAdmin, db: DbDep, days: int = Query(default=30, ge=1, le=365)
) -> Response:
    """AI usage aggregated per workspace × feature × day over the last `days`."""
    since = _dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(days=days)
    day = func.date_trunc("day", UsageEvent.created_at)
    rows = (await db.execute(
        select(
            day,
            Workspace.name,
            UsageEvent.feature,
            func.coalesce(func.sum(UsageEvent.credits), 0),
            func.count(UsageEvent.id),
            func.coalesce(func.sum(UsageEvent.tokens), 0),
        )
        .join(Workspace, Workspace.id == UsageEvent.workspace_id)
        .where(UsageEvent.created_at >= since)
        .group_by(day, Workspace.name, UsageEvent.feature)
        .order_by(day)
    )).all()
    data = [
        [d.date().isoformat(), ws_name, feature, int(credits), int(requests), int(tokens)]
        for d, ws_name, feature, credits, requests, tokens in rows
    ]
    await _audit_export(db, admin, f"usage-{days}d", len(data))
    return _csv_response(
        "usage",
        ["date", "workspace", "feature", "credits", "requests", "tokens"],
        data,
    )


@router.get("/audit.csv")
async def audit_report(
    admin: SuperAdmin, db: DbDep, days: int = Query(default=90, ge=1, le=365)
) -> Response:
    """Platform admin actions over the last `days` days."""
    since = _dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(days=days)
    rows = (await db.execute(
        select(AdminAuditLog)
        .where(AdminAuditLog.created_at >= since)
        .order_by(AdminAuditLog.created_at)
    )).scalars().all()
    data = [
        [str(a.id), a.actor_email or "", a.action, a.target_type,
         str(a.target_id) if a.target_id else "", a.summary, a.created_at.isoformat()]
        for a in rows
    ]
    await _audit_export(db, admin, f"audit-{days}d", len(data))
    return _csv_response(
        "audit",
        ["id", "actor_email", "action", "target_type", "target_id", "summary", "created_at"],
        data,
    )
