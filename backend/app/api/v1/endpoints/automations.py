from __future__ import annotations

import uuid

from fastapi import APIRouter, Body, Query
from pydantic import BaseModel, Field

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.user import User
from app.repositories.automation import AutomationRepository
from app.schemas.automation import (
    AutomationCreate,
    AutomationResponse,
    AutomationRunResponse,
    AutomationUpdate,
)

router = APIRouter(tags=["automations"])


async def _resync_scheduler(db) -> None:
    """Flush pending changes, then reconcile cron jobs with the DB."""
    from app.services.automation_scheduler import sync_jobs

    await db.commit()
    try:
        await sync_jobs()
    except Exception:  # noqa: BLE001 - scheduling must not break the API call
        import logging
        logging.getLogger("flowai.scheduler").exception("scheduler resync failed")


# Declared before /{automation_id} so the literal path wins route matching.
class ModelsRequest(BaseModel):
    provider: str = Field(pattern="^(openai|claude|gemini)$")
    # Optional: the user's own key. Blank falls back to the server's env key.
    api_key: str = ""


@router.post("/models")
async def list_provider_models(body: ModelsRequest, current_user: CurrentUser) -> dict:
    """Fetch the REAL model list from the provider, using the caller's key when
    supplied. Never returns a hardcoded list - if we can't reach the provider we
    say so, so the UI can't silently show models the key can't use."""
    import httpx

    from app.core.config import settings as cfg
    from app.core.crypto import decrypt_secret

    key = decrypt_secret(body.api_key) or {
        "openai": cfg.openai_api_key, "claude": cfg.anthropic_api_key, "gemini": cfg.gemini_api_key,
    }[body.provider]
    if not key:
        raise AppError("Add an API key for this node to load its models.", 400)

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            if body.provider == "openai":
                r = await client.get("https://api.openai.com/v1/models", headers={"Authorization": f"Bearer {key}"})
                r.raise_for_status()
                ids = [m["id"] for m in r.json().get("data", [])]
                models = sorted({i for i in ids if i.startswith(("gpt-", "o1", "o3", "o4")) and "instruct" not in i})
            elif body.provider == "claude":
                r = await client.get(
                    "https://api.anthropic.com/v1/models",
                    headers={"x-api-key": key, "anthropic-version": "2023-06-01"},
                )
                r.raise_for_status()
                models = [m["id"] for m in r.json().get("data", [])]
            else:
                r = await client.get(f"https://generativelanguage.googleapis.com/v1beta/models?key={key}")
                r.raise_for_status()
                models = [
                    m["name"].split("/")[-1] for m in r.json().get("models", [])
                    if "generateContent" in (m.get("supportedGenerationMethods") or [])
                ]
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        if code in (401, 403):
            raise AppError("That API key was rejected by the provider.", 400)
        raise AppError(f"Provider returned HTTP {code} while listing models.", 502)
    except Exception as exc:  # noqa: BLE001
        raise AppError(f"Could not reach the provider: {exc}", 502)

    return {"provider": body.provider, "models": models}


class EncryptRequest(BaseModel):
    # Any node type may store a secret (AI providers, Notion, Sheets, Figma…).
    provider: str = Field(default="", max_length=40)
    api_key: str = ""


@router.post("/credentials/encrypt")
async def encrypt_credential(body: EncryptRequest, current_user: CurrentUser) -> dict:
    """Encrypt a user-supplied provider key so the workflow can store it safely.
    The plaintext key never goes back to the browser."""
    from app.core.crypto import encrypt_secret, mask_secret

    key = (body.api_key or "").strip()
    if not key:
        raise AppError("Enter an API key.", 400)
    sealed = encrypt_secret(key)
    return {"api_key": sealed, "masked": mask_secret(sealed)}


@router.get("/templates")
async def list_automation_templates(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[dict]:
    """Active platform templates for the builder's 'Start from template' picker."""
    from sqlalchemy import select

    from app.models.automation import AutomationTemplate

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    rows = (await db.execute(
        select(AutomationTemplate)
        .where(AutomationTemplate.is_active.is_(True))
        .order_by(AutomationTemplate.position, AutomationTemplate.created_at)
    )).scalars().all()
    return [
        {
            "id": str(t.id), "name": t.name, "description": t.description,
            "category": t.category, "nodes": t.nodes, "edges": t.edges,
        }
        for t in rows
    ]


@router.get("", response_model=list[AutomationResponse])
async def list_automations(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[AutomationResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await AutomationRepository(db).list(workspace_id)
    return [AutomationResponse.model_validate(a) for a in items]


@router.post("", response_model=AutomationResponse, status_code=201)
async def create_automation(
    body: AutomationCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> AutomationResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    automation = await AutomationRepository(db).create(
        workspace_id=workspace_id, created_by=user.id, **body.model_dump()
    )
    await _resync_scheduler(db)
    return AutomationResponse.model_validate(automation)


@router.get("/{automation_id}", response_model=AutomationResponse)
async def get_automation(
    automation_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> AutomationResponse:
    user: User = current_user  # type: ignore[assignment]
    automation = await AutomationRepository(db).get(automation_id)
    if automation is None:
        raise NotFoundError("Automation")
    await ensure_member(db, automation.workspace_id, user)
    return AutomationResponse.model_validate(automation)


@router.patch("/{automation_id}", response_model=AutomationResponse)
async def update_automation(
    automation_id: uuid.UUID, body: AutomationUpdate, current_user: CurrentUser, db: DbDep
) -> AutomationResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = AutomationRepository(db)
    automation = await repo.get(automation_id)
    if automation is None:
        raise NotFoundError("Automation")
    await ensure_member(db, automation.workspace_id, user)
    automation = await repo.update(automation, body.model_dump(exclude_unset=True))
    await _resync_scheduler(db)
    return AutomationResponse.model_validate(automation)


@router.delete("/{automation_id}", status_code=204)
async def delete_automation(automation_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = AutomationRepository(db)
    automation = await repo.get(automation_id)
    if automation is None:
        raise NotFoundError("Automation")
    await ensure_member(db, automation.workspace_id, user)
    await repo.delete(automation)
    await _resync_scheduler(db)


@router.post("/{automation_id}/run", response_model=AutomationRunResponse, status_code=201)
async def run_automation(
    automation_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
    payload: dict | None = Body(default=None),
) -> AutomationRunResponse:
    """Execute the workflow for real (also serves as the webhook endpoint -
    the JSON body becomes the trigger payload)."""
    from app.services.automation_runner import execute_automation

    user: User = current_user  # type: ignore[assignment]
    repo = AutomationRepository(db)
    automation = await repo.get(automation_id)
    if automation is None:
        raise NotFoundError("Automation")
    await ensure_member(db, automation.workspace_id, user)

    status, log = await execute_automation(db, automation, user, payload)
    run = await repo.create_run(automation_id=automation.id, status=status, log=log)
    return AutomationRunResponse.model_validate(run)


@router.post("/hooks/{automation_id}/{webhook_key}", response_model=AutomationRunResponse, status_code=201)
async def trigger_webhook(
    automation_id: uuid.UUID,
    webhook_key: str,
    db: DbDep,
    payload: dict | None = Body(default=None),
) -> AutomationRunResponse:
    """PUBLIC trigger endpoint - no session required; the secret key in the URL
    is the credential. Point Stripe webhooks, Google Forms (Apps Script),
    GitHub webhooks, or anything else here; the JSON body becomes the trigger
    payload."""
    import secrets as _secrets

    from app.core.exceptions import AppError
    from app.repositories.user import UserRepository
    from app.services.automation_runner import execute_automation

    repo = AutomationRepository(db)
    automation = await repo.get(automation_id)
    if automation is None or not _secrets.compare_digest(automation.webhook_key, webhook_key):
        raise NotFoundError("Automation")
    if not automation.is_active:
        raise AppError("This automation is paused - activate it to accept webhooks.", 409)
    actor = await UserRepository(db).get_by_id(automation.created_by) if automation.created_by else None
    if actor is None:
        raise AppError("Automation has no owner to run as.", 409)

    status, log = await execute_automation(db, automation, actor, payload)
    run = await repo.create_run(automation_id=automation.id, status=status, log=log)
    return AutomationRunResponse.model_validate(run)


@router.get("/{automation_id}/runs", response_model=list[AutomationRunResponse])
async def list_runs(
    automation_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> list[AutomationRunResponse]:
    user: User = current_user  # type: ignore[assignment]
    repo = AutomationRepository(db)
    automation = await repo.get(automation_id)
    if automation is None:
        raise NotFoundError("Automation")
    await ensure_member(db, automation.workspace_id, user)
    runs = await repo.list_runs(automation_id)
    return [AutomationRunResponse.model_validate(r) for r in runs]
