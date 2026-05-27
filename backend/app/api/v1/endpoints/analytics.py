from __future__ import annotations

import datetime as _dt
import uuid

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import NotFoundError
from app.models.user import User
from app.repositories.usage import UsageRepository
from app.repositories.workspace import WorkspaceRepository
from app.services.billing.plans import PLANS, get_plan

router = APIRouter(tags=["analytics"])


class FeatureRow(BaseModel):
    feature: str
    credits: int
    requests: int
    tokens: int


class UserRow(BaseModel):
    user_id: str | None
    name: str | None
    email: str | None
    credits: int
    requests: int
    tokens: int


class DayRow(BaseModel):
    date: str
    credits: int
    requests: int
    tokens: int


class AnalyticsResponse(BaseModel):
    days: int
    period_start: str
    credits_used: int
    credits_limit: int
    tokens_used: int
    requests: int
    active_users: int
    by_feature: list[FeatureRow]
    by_user: list[UserRow]
    daily: list[DayRow]


@router.get("/overview", response_model=AnalyticsResponse)
async def analytics_overview(
    current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    days: int = Query(default=30, ge=1, le=365),
) -> AnalyticsResponse:
    """AI usage analytics for the workspace: credits, requests, tokens, per
    feature, per user, and a daily time-series over the last `days` days."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)

    ws = await WorkspaceRepository(db).get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    plan = get_plan(ws.plan) or PLANS["free"]

    since = _dt.datetime.now(_dt.timezone.utc) - _dt.timedelta(days=days)
    data = await UsageRepository(db).analytics(workspace_id, since)

    # Resolve member names/emails for the per-user rows.
    ids = [uuid.UUID(u["user_id"]) for u in data["by_user"] if u["user_id"]]
    names: dict[str, tuple[str | None, str | None]] = {}
    if ids:
        rows = (await db.execute(
            select(User.id, User.name, User.email).where(User.id.in_(ids))
        )).all()
        names = {str(i): (n, e) for i, n, e in rows}

    by_user = [
        UserRow(
            user_id=u["user_id"],
            name=(names.get(u["user_id"], (None, None))[0] if u["user_id"] else None),
            email=(names.get(u["user_id"], (None, None))[1] if u["user_id"] else None),
            credits=u["credits"], requests=u["requests"], tokens=u["tokens"],
        )
        for u in data["by_user"]
    ]

    return AnalyticsResponse(
        days=days,
        period_start=since.date().isoformat(),
        credits_used=data["totals"]["credits"],
        credits_limit=plan.credits,
        tokens_used=data["totals"]["tokens"],
        requests=data["totals"]["requests"],
        active_users=data["totals"]["active_users"],
        by_feature=[FeatureRow(**f) for f in data["by_feature"]],
        by_user=by_user,
        daily=[DayRow(**d) for d in data["daily"]],
    )
