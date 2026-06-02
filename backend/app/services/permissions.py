from __future__ import annotations

"""Granular workspace permissions (Discord-style roles).

A member's effective permissions are the union of their assigned roles' keys,
PLUS the base tier from WorkspaceMember.role:
  - the workspace OWNER always has every permission,
  - `admin` members implicitly get every permission too,
  - everyone else gets only what their roles grant, on top of a small baseline
    every member needs to use the app at all.

Permission keys are stable strings grouped into categories for the UI. Adding a
new gated page = add a `view_*` key here and reference it in the frontend nav
gate + the page guard.
"""

import uuid
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


@dataclass(frozen=True)
class Permission:
    key: str
    label: str
    category: str
    desc: str = ""


# ── Catalog ──────────────────────────────────────────────────────────────────
PERMISSIONS: list[Permission] = [
    # Workspace-level actions
    Permission("manage_workspace", "Manage workspace", "Administration", "Edit workspace name, icon and general settings"),
    Permission("manage_members", "Manage members", "Administration", "Invite, remove and change member roles"),
    Permission("manage_roles", "Manage roles", "Administration", "Create, edit and assign roles & permissions"),
    Permission("manage_billing", "Manage billing", "Administration", "Change plan, buy credits, manage payment methods"),
    Permission("view_analytics", "View analytics", "Administration", "See workspace usage & analytics"),
    Permission("view_audit_log", "View audit log", "Administration", "See the workspace activity/audit log"),

    # Collaboration pages
    Permission("view_dashboard", "Dashboard", "Workspace", "Home dashboard & briefings"),
    Permission("view_chat", "Chat", "Workspace", "Team channels & DMs"),
    Permission("view_tasks", "Tasks", "Workspace", "Task board & projects"),
    Permission("view_docs", "Docs", "Workspace", "Collaborative documents"),
    Permission("view_files", "Files", "Workspace", "Shared file space"),
    Permission("view_meetings", "Meetings", "Workspace", "Meetings & video rooms"),
    Permission("view_calendar", "Calendar", "Workspace", "Calendar & events"),
    Permission("view_decisions", "Decisions", "Workspace", "Decision log"),

    # Business pages
    Permission("view_crm", "CRM", "Business", "Customer pipeline"),
    Permission("view_invoicing", "Invoicing", "Business", "Create & send client invoices"),
    Permission("view_timesheet", "Timesheet", "Business", "Log & export time"),
    Permission("view_email", "Email templates", "Business", "Email templates & sending"),

    # AI tools
    Permission("view_ai_code", "AI Code", "AI Tools", "In-browser IDE"),
    Permission("view_ai_content", "AI Content", "AI Tools", "Content studio"),
    Permission("view_ai_design", "AI Design", "AI Tools", "Design generator"),
    Permission("view_automation", "Automation", "AI Tools", "Workflow automation"),
    Permission("view_github", "GitHub", "AI Tools", "GitHub integration & PR review"),
    Permission("view_integrations", "Integrations", "AI Tools", "Connected apps"),
    Permission("use_ai", "Use AI features", "AI Tools", "Run AI actions that spend credits"),
]

PERMISSION_KEYS = [p.key for p in PERMISSIONS]
_KEY_SET = set(PERMISSION_KEYS)
ALL = "*"  # sentinel meaning "every permission"

# Baseline every member gets regardless of roles, so a workspace is never a
# locked room - they can always see the dashboard, chat and use AI.
BASELINE = {"view_dashboard", "view_chat", "use_ai"}


def valid_keys(keys: list[str]) -> list[str]:
    """Keep only known permission keys (drops anything stale / typo'd)."""
    return [k for k in keys if k in _KEY_SET or k == ALL]


# ── Preset roles seeded into every workspace ─────────────────────────────────
@dataclass(frozen=True)
class PresetRole:
    key: str
    name: str
    color: str
    position: int
    permissions: list[str] = field(default_factory=list)


_COLLAB = ["view_dashboard", "view_chat", "view_tasks", "view_docs", "view_files", "view_meetings", "view_calendar", "view_decisions"]

PRESET_ROLES: list[PresetRole] = [
    PresetRole("admin", "Admin", "#dc2626", 100, [ALL]),
    PresetRole("developer", "Developer", "#2563eb", 80, _COLLAB + [
        "view_ai_code", "view_github", "view_automation", "view_integrations", "use_ai",
    ]),
    PresetRole("marketing", "Marketing", "#db2777", 70, _COLLAB + [
        "view_ai_content", "view_ai_design", "view_crm", "view_email", "use_ai",
    ]),
    PresetRole("sales", "Sales", "#0891b2", 65, _COLLAB + [
        "view_crm", "view_invoicing", "view_email", "use_ai",
    ]),
    PresetRole("hr", "HR", "#7c3aed", 60, _COLLAB + [
        "manage_members", "view_timesheet", "use_ai",
    ]),
    PresetRole("finance", "Finance", "#15803d", 55, _COLLAB + [
        "view_invoicing", "view_timesheet", "view_analytics", "manage_billing", "use_ai",
    ]),
    PresetRole("member", "Member", "#6a7570", 20, _COLLAB + ["use_ai"]),
    PresetRole("guest", "Guest", "#99a39d", 10, ["view_dashboard", "view_chat"]),
]


def expand(perms: list[str]) -> set[str]:
    """Expand the ALL sentinel into the full permission set."""
    if ALL in perms:
        return set(PERMISSION_KEYS)
    return set(perms)


async def seed_workspace_roles(db: AsyncSession, workspace_id: uuid.UUID) -> None:
    """Create the preset roles for a workspace if they don't exist yet.
    Idempotent - matches on (workspace_id, key)."""
    from app.models.role import Role

    existing = (await db.execute(
        select(Role.key).where(Role.workspace_id == workspace_id, Role.is_system.is_(True))
    )).scalars().all()
    have = set(existing)
    created = False
    for preset in PRESET_ROLES:
        if preset.key in have:
            continue
        db.add(Role(
            workspace_id=workspace_id, name=preset.name, color=preset.color,
            permissions=list(preset.permissions), is_system=True, key=preset.key,
            position=preset.position,
        ))
        created = True
    if created:
        await db.flush()


async def permissions_for(db: AsyncSession, ws, user_id: uuid.UUID) -> set[str]:
    """Effective permission keys for a user in a workspace."""
    from app.models.role import MemberRole, Role
    from app.models.workspace import WorkspaceMember

    # Owner → everything.
    if getattr(ws, "owner_id", None) == user_id:
        return set(PERMISSION_KEYS)

    member = (await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == ws.id, WorkspaceMember.user_id == user_id
        )
    )).scalar_one_or_none()
    if member is None:
        return set()
    # Base-tier admins → everything (kept for backward compatibility).
    if member.role in ("owner", "admin"):
        return set(PERMISSION_KEYS)

    perms = set(BASELINE)
    rows = (await db.execute(
        select(Role.permissions).join(MemberRole, MemberRole.role_id == Role.id).where(
            MemberRole.workspace_id == ws.id, MemberRole.user_id == user_id
        )
    )).scalars().all()
    for plist in rows:
        perms |= expand(list(plist or []))
    return perms


async def has_permission(db: AsyncSession, ws, user_id: uuid.UUID, key: str) -> bool:
    return key in await permissions_for(db, ws, user_id)
