from __future__ import annotations

"""Plan-limit enforcement. Every workspace has a plan (free/pro/business) whose
limits live in app.services.billing.plans. These helpers raise an AppError when
an action would exceed the workspace's current plan so the limits are enforced
from the database, not just shown in the UI."""

import datetime as _dt
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.usage import UsageEvent
from app.models.workspace import Project, Workspace, WorkspaceMember
from app.services.billing.plans import PLANS, Plan, get_plan


def plan_for(ws: Workspace) -> Plan:
    return get_plan(ws.plan) or PLANS["free"]


async def _member_count(db: AsyncSession, workspace_id: uuid.UUID) -> int:
    res = await db.execute(
        select(func.count()).select_from(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id
        )
    )
    return int(res.scalar_one())


async def _project_count(db: AsyncSession, workspace_id: uuid.UUID) -> int:
    res = await db.execute(
        select(func.count()).select_from(Project).where(Project.workspace_id == workspace_id)
    )
    return int(res.scalar_one())


def _period_start() -> _dt.datetime:
    now = _dt.datetime.now(_dt.timezone.utc)
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


async def credits_used(db: AsyncSession, workspace_id: uuid.UUID) -> int:
    res = await db.execute(
        select(func.coalesce(func.sum(UsageEvent.credits), 0)).where(
            UsageEvent.workspace_id == workspace_id,
            UsageEvent.created_at >= _period_start(),
        )
    )
    return int(res.scalar_one())


# Backward-compatible alias.
_credits_used = credits_used


def _billing(ws: Workspace) -> dict:
    return (ws.settings or {}).get("billing") or {}


def overage_enabled(ws: Workspace) -> bool:
    """Pay-as-you-go: usage past the plan limit + purchased packs is allowed and
    billed to the linked card, instead of hard-blocking. Requires a linked card."""
    return bool(_billing(ws).get("overage_enabled", False))


def card_linked(ws: Workspace) -> bool:
    return bool(_billing(ws).get("card"))


def pay_as_you_go(ws: Workspace) -> bool:
    """Effective pay-as-you-go: opted in AND a card is on file to bill."""
    return overage_enabled(ws) and card_linked(ws)


def purchased_credits(ws: Workspace) -> int:
    """One-off credit-pack balance that persists across months."""
    return int(_billing(ws).get("purchased_credits", 0) or 0)


def overage_owed(ws: Workspace) -> int:
    """Pay-as-you-go credits consumed past all allowances, awaiting settlement."""
    return int(_billing(ws).get("overage_owed", 0) or 0)


async def update_billing(db: AsyncSession, ws: Workspace, **fields) -> Workspace:
    """Merge `fields` into ws.settings['billing'] and persist."""
    from app.repositories.workspace import WorkspaceRepository

    merged = {**(ws.settings or {})}
    merged["billing"] = {**(merged.get("billing") or {}), **fields}
    return await WorkspaceRepository(db).update_workspace(ws, settings=merged)


async def grant_credits(db: AsyncSession, ws: Workspace, amount: int) -> Workspace:
    """Add purchased credits to the persistent pool (credit-pack purchase)."""
    return await update_billing(db, ws, purchased_credits=purchased_credits(ws) + max(0, amount))


# Human labels for capability flags, used in the upgrade-nudge error message.
_CAP_LABELS = {
    "files_sync": "Files syncing (Google Drive)",
    "github": "the GitHub integration",
    "sso": "SSO & audit log",
    "priority_support": "priority support",
}


def ensure_cap(ws: Workspace, cap: str) -> None:
    """Raise unless the workspace's plan includes capability `cap`.
    Mirrors the UI lock so a gated feature can't be reached via the API."""
    plan = plan_for(ws)
    if plan.has_cap(cap):
        return
    required = next((p for p in PLANS.values() if p.has_cap(cap)), None)
    label = _CAP_LABELS.get(cap, cap)
    raise AppError(
        f"{label} isn't included in the {plan.name} plan. "
        f"Upgrade to {required.name if required else 'a paid plan'} to unlock it.",
        403,
    )


async def storage_used_bytes(db: AsyncSession, workspace_id: uuid.UUID) -> int:
    """Total bytes of files uploaded to this workspace."""
    from app.models.file import WorkspaceFile

    res = await db.execute(
        select(func.coalesce(func.sum(WorkspaceFile.size), 0)).where(
            WorkspaceFile.workspace_id == workspace_id
        )
    )
    return int(res.scalar_one())


async def ensure_file_upload(db: AsyncSession, ws: Workspace, *, size_bytes: int) -> None:
    """Enforce the plan's per-file and total-storage caps before accepting an
    upload, so the limit is real rather than advisory in the UI."""
    plan = plan_for(ws)
    mb = 1024 * 1024

    if plan.max_file_mb and size_bytes > plan.max_file_mb * mb:
        raise AppError(
            f"That file is larger than the {plan.max_file_mb} MB per-file limit on the "
            f"{plan.name} plan. Upgrade for larger uploads.",
            413,
        )
    if plan.storage_mb:
        used = await storage_used_bytes(db, ws.id)
        if used + size_bytes > plan.storage_mb * mb:
            remaining = max(0, plan.storage_mb * mb - used)
            raise AppError(
                f"Storage full - the {plan.name} plan includes {plan.storage_mb} MB and "
                f"only {remaining // mb} MB is left. Delete files or upgrade the plan.",
                413,
            )


async def ensure_seat(db: AsyncSession, ws: Workspace, *, adding: int = 1) -> None:
    """Raise if adding `adding` member(s) would exceed the plan's seat limit."""
    plan = plan_for(ws)
    used = await _member_count(db, ws.id)
    if used + adding > plan.seats:
        raise AppError(
            f"Seat limit reached. The {plan.name} plan allows {plan.seats} members. "
            "Upgrade the plan to add more.",
            403,
        )


async def ensure_project(db: AsyncSession, ws: Workspace) -> None:
    plan = plan_for(ws)
    used = await _project_count(db, ws.id)
    if used >= plan.projects:
        raise AppError(
            f"Project limit reached. The {plan.name} plan allows {plan.projects} "
            "projects. Upgrade the plan to create more.",
            403,
        )


async def available_credits(db: AsyncSession, ws: Workspace) -> dict:
    """Snapshot of a workspace's AI credit position for the current period."""
    plan = plan_for(ws)
    used = await credits_used(db, ws.id)
    monthly_remaining = max(0, plan.credits - used)
    pool = purchased_credits(ws)
    return {
        "plan_credits": plan.credits,
        "used": used,
        "monthly_remaining": monthly_remaining,
        "purchased_credits": pool,
        "available": monthly_remaining + pool,
        "pay_as_you_go": pay_as_you_go(ws),
        "overage_owed": overage_owed(ws),
    }


async def ensure_credits(db: AsyncSession, ws: Workspace, *, cost: int = 1) -> None:
    """Draw `cost` credits from the monthly plan allowance, then the purchased
    pack pool, then pay-as-you-go (if a card is linked). Otherwise hard-stop.

    Consuming the pack pool / tallying overage is a side effect persisted to
    ws.settings['billing'] so the balance stays accurate across actions."""
    plan = plan_for(ws)
    used = await credits_used(db, ws.id)
    monthly_remaining = max(0, plan.credits - used)
    if cost <= monthly_remaining:
        return  # covered by this month's included allowance

    need_extra = cost - monthly_remaining
    pool = purchased_credits(ws)
    if need_extra <= pool:
        await update_billing(db, ws, purchased_credits=pool - need_extra)
        return  # covered by the purchased credit-pack pool

    if pay_as_you_go(ws):
        # Drain any remaining pool, then tally the rest as billable overage.
        overage = need_extra - pool
        await update_billing(db, ws, purchased_credits=0, overage_owed=overage_owed(ws) + overage)
        return

    have = monthly_remaining + pool
    raise AppError(
        f"AI credit limit reached - {have:,} of the {cost:,} credits this action needs are left. "
        f"The {plan.name} plan includes {plan.credits:,} credits per month. "
        "Buy a credit pack, enable pay-as-you-go, or upgrade the plan.",
        403,
    )
