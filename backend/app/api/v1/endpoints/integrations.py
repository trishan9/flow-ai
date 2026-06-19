from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, ForbiddenError
from app.models.integration import IntegrationConnection
from app.models.user import User
from app.services import integrations as svc
from app.services.audit import record_audit

router = APIRouter(tags=["integrations"])


def _check_provider(provider: str) -> str:
    if provider not in svc.PROVIDERS:
        raise AppError(f"Unknown integration '{provider}'.", 404)
    return provider


async def _get_conn(db, workspace_id: uuid.UUID, provider: str) -> IntegrationConnection | None:
    return (await db.execute(
        select(IntegrationConnection).where(
            IntegrationConnection.workspace_id == workspace_id,
            IntegrationConnection.provider == provider,
        )
    )).scalar_one_or_none()


async def _require_conn(db, workspace_id: uuid.UUID, provider: str) -> IntegrationConnection:
    conn = await _get_conn(db, workspace_id, provider)
    if conn is None:
        raise AppError(f"{provider.capitalize()} is not connected to this workspace.", 409)
    return conn


def _status(conn: IntegrationConnection | None, provider: str) -> dict:
    return {
        "provider": provider,
        "connected": conn is not None,
        "account_label": conn.account_label if conn else None,
        "extra_public": ({"site": (conn.extra or {}).get("site")} if conn and provider == "jira" else None),
    }


@router.get("")
async def list_statuses(current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)) -> list[dict]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    # One query for all providers - the DB is remote, per-provider queries add up.
    rows = (await db.execute(
        select(IntegrationConnection).where(IntegrationConnection.workspace_id == workspace_id)
    )).scalars().all()
    by_provider = {c.provider: c for c in rows}
    return [_status(by_provider.get(p), p) for p in svc.PROVIDERS]


class ConnectRequest(BaseModel):
    token: str = Field(min_length=8, max_length=800)
    extra: dict | None = None


@router.post("/{provider}/connect")
async def connect(
    provider: str, body: ConnectRequest, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> dict:
    """Validate the token LIVE against the platform, then store the connection."""
    _check_provider(provider)
    user: User = current_user  # type: ignore[assignment]
    role = await ensure_member(db, workspace_id, user)
    if role not in ("owner", "admin"):
        raise ForbiddenError("Only owners and admins can connect integrations")

    try:
        label = await svc.VALIDATORS[provider](body.token.strip(), body.extra)
    except svc.IntegrationError as e:
        raise AppError(e.message, e.status)

    conn = await _get_conn(db, workspace_id, provider)
    if conn is None:
        conn = IntegrationConnection(
            workspace_id=workspace_id, provider=provider, token=body.token.strip(),
            extra=body.extra, account_label=label, connected_by=user.id,
        )
        db.add(conn)
    else:
        conn.token = body.token.strip()
        conn.extra = body.extra if body.extra is not None else conn.extra
        conn.account_label = label
        conn.connected_by = user.id
    await db.flush()
    await record_audit(
        db, workspace_id=workspace_id, actor=user, verb="connected_integration",
        summary=f"connected {provider.capitalize()} ({label})", object_type="integration", object_id=conn.id,
    )
    return _status(conn, provider)


@router.delete("/{provider}", status_code=204)
async def disconnect(
    provider: str, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    _check_provider(provider)
    user: User = current_user  # type: ignore[assignment]
    role = await ensure_member(db, workspace_id, user)
    if role not in ("owner", "admin"):
        raise ForbiddenError("Only owners and admins can disconnect integrations")
    conn = await _require_conn(db, workspace_id, provider)
    await db.delete(conn)
    await record_audit(
        db, workspace_id=workspace_id, actor=user, verb="disconnected_integration",
        summary=f"disconnected {provider.capitalize()}", object_type="integration", object_id=None,
    )


@router.get("/{provider}/items")
async def list_items(
    provider: str, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[dict]:
    """Live items from the platform: Linear/Jira issues, Slack channels, or the
    workspace's registered Figma files."""
    _check_provider(provider)
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    conn = await _require_conn(db, workspace_id, provider)
    if provider == "figma":
        return list(((conn.extra or {}).get("files") or []))
    # Webhook-style connections (Discord, Slack incoming webhooks) have no
    # listable items - they are write-only targets for automations.
    if provider not in svc.LISTERS or conn.token.startswith(("http://", "https://")):
        return []
    try:
        return await svc.LISTERS[provider](conn.token, conn.extra)
    except svc.IntegrationError as e:
        raise AppError(e.message, e.status)


class ImportTaskRequest(BaseModel):
    id: str
    title: str = Field(min_length=1, max_length=300)
    description: str | None = None
    url: str | None = None


@router.post("/{provider}/import-task", status_code=201)
async def import_task(
    provider: str, body: ImportTaskRequest, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> dict:
    """Import a Linear/Jira issue as a real FlowAI task (sync inbound)."""
    if _check_provider(provider) not in ("linear", "jira"):
        raise AppError("Only Linear and Jira issues can be imported as tasks.", 422)
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    await _require_conn(db, workspace_id, provider)

    from app.repositories.task import TaskRepository
    desc = (body.description or "").strip()
    source_line = f"Imported from {provider.capitalize()}: {body.url or body.id}"
    task = await TaskRepository(db).create(
        workspace_id=workspace_id,
        name=body.title[:300],
        description=f"{desc}\n\n{source_line}".strip(),
        status="todo",
        priority="Medium",
    )
    await record_audit(
        db, workspace_id=workspace_id, actor=user, verb="imported_issue",
        summary=f"imported {body.id} from {provider.capitalize()}", object_type="task", object_id=task.id,
    )
    return {"task_id": str(task.id), "name": task.name}


class CreateIssueRequest(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str | None = None


@router.post("/linear/create-issue", status_code=201)
async def linear_create(
    body: CreateIssueRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    """Create a Linear issue from FlowAI (sync outbound)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    conn = await _require_conn(db, workspace_id, "linear")
    try:
        issue = await svc.linear_create_issue(conn.token, conn.extra, body.title, body.description)
    except svc.IntegrationError as e:
        raise AppError(e.message, e.status)
    await record_audit(
        db, workspace_id=workspace_id, actor=user, verb="created_linear_issue",
        summary=f"created Linear issue {issue.get('id')}", object_type="integration", object_id=None,
    )
    return issue


class FigmaAddRequest(BaseModel):
    url: str = Field(min_length=10, max_length=600)


@router.post("/figma/add-file", status_code=201)
async def figma_add_file(
    body: FigmaAddRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    """Register a Figma file with the workspace (validated + titled via the API)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    conn = await _require_conn(db, workspace_id, "figma")
    try:
        meta = await svc.figma_file_meta(conn.token, body.url)
    except svc.IntegrationError as e:
        raise AppError(e.message, e.status)
    files = list(((conn.extra or {}).get("files") or []))
    if not any(f.get("id") == meta["id"] for f in files):
        files.insert(0, meta)
        conn.extra = {**(conn.extra or {}), "files": files[:50]}
        await db.flush()
    return meta


class SlackSendRequest(BaseModel):
    channel: str = Field(min_length=1, max_length=80)
    text: str = Field(min_length=1, max_length=4000)


@router.post("/slack/send")
async def slack_send(
    body: SlackSendRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    """Post a message to Slack from FlowAI (share summaries, decisions, alerts)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    conn = await _require_conn(db, workspace_id, "slack")
    try:
        if conn.token.startswith("https://hooks.slack.com/"):
            import httpx
            async with httpx.AsyncClient(timeout=15) as c:
                resp = await c.post(conn.token, json={"text": body.text})
            if resp.status_code >= 400:
                raise AppError("Slack webhook rejected the message.", 502)
        else:
            await svc.slack_post(conn.token, body.channel, body.text)
    except svc.IntegrationError as e:
        raise AppError(e.message, e.status)
    return {"sent": True}


class DiscordSendRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


@router.post("/discord/send")
async def discord_send(
    body: DiscordSendRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    """Post a message to the workspace's Discord webhook (also used as a live test)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    conn = await _require_conn(db, workspace_id, "discord")
    import httpx
    async with httpx.AsyncClient(timeout=15) as c:
        resp = await c.post(conn.token, json={"content": body.text})
    if resp.status_code >= 400:
        raise AppError("Discord webhook rejected the message - it may have been deleted.", 502)
    return {"sent": True}
