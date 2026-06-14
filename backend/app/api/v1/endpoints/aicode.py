from __future__ import annotations

import asyncio
import uuid
from datetime import datetime

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from app.api.v1.guards import ensure_member
from app.core.database import AsyncSessionLocal
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.codegen import CodeMessage, CodeProject
from app.models.user import User
from app.services import sandbox as sbx
from app.services.ai import code_agent

router = APIRouter(tags=["aicode"])


# ── Schemas ──────────────────────────────────────────────────────────────────

class CodeMessageResponse(BaseModel):
    id: uuid.UUID
    role: str
    content: str
    status: str
    fragment_title: str | None
    sandbox_url: str | None
    files: dict
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CodeProjectSummary(BaseModel):
    id: uuid.UUID
    name: str
    sandbox_id: str | None
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class CodeProjectDetail(CodeProjectSummary):
    messages: list[CodeMessageResponse] = []


class CreateProjectRequest(BaseModel):
    prompt: str = Field(min_length=1)
    name: str | None = None


class SendMessageRequest(BaseModel):
    content: str = Field(min_length=1)


class SandboxStatus(BaseModel):
    enabled: bool
    template: str
    model: str
    reason: str | None = None


# ── Status ───────────────────────────────────────────────────────────────────

@router.get("/status", response_model=SandboxStatus)
async def status(current_user: CurrentUser) -> SandboxStatus:
    from app.core.config import settings

    reason = None
    if not settings.e2b_api_key:
        reason = "Set E2B_API_KEY in the backend .env to enable live Next.js sandboxes."
    elif not settings.openai_api_key:
        reason = "Set OPENAI_API_KEY in the backend .env to enable the code agent."
    return SandboxStatus(
        enabled=code_agent.agent_enabled(),
        template=settings.e2b_template,
        model=settings.openai_code_model,
        reason=reason,
    )


# ── Background agent run ─────────────────────────────────────────────────────

async def _run_agent(project_id: uuid.UUID, assistant_id: uuid.UUID, prompt: str) -> None:
    """Run the code agent against the project's sandbox and fill in the pending
    assistant message. Runs detached from the request; owns its own session."""
    async with AsyncSessionLocal() as db:
        try:
            project = await db.get(CodeProject, project_id)
            assistant = await db.get(CodeMessage, assistant_id)
            if project is None or assistant is None:
                return

            # Reuse the project's sandbox when it's still alive, else make a new one.
            sandbox_id = project.sandbox_id
            if sandbox_id:
                try:
                    await sbx.get_sandbox(sandbox_id)
                except Exception:  # noqa: BLE001
                    sandbox_id = None
            if not sandbox_id:
                sandbox_id = await sbx.create_sandbox()
                project.sandbox_id = sandbox_id
                await db.flush()

            # Prior turns give the agent context for follow-up edits.
            rows = await db.execute(
                select(CodeMessage)
                .where(CodeMessage.project_id == project_id, CodeMessage.id != assistant_id)
                .order_by(CodeMessage.created_at.asc())
            )
            history = [{"role": m.role, "content": m.content} for m in rows.scalars().all()][-10:]

            result = await code_agent.run_code_agent(sandbox_id, prompt, history)
            url = await sbx.sandbox_url(sandbox_id)

            assistant.content = result["response"] or result["summary"]
            assistant.fragment_title = result["title"]
            assistant.sandbox_url = url
            assistant.files = result["files"]
            assistant.status = "done"
            await db.commit()
        except Exception as exc:  # noqa: BLE001
            try:
                assistant = await db.get(CodeMessage, assistant_id)
                if assistant is not None:
                    assistant.status = "error"
                    assistant.content = f"Generation failed: {exc}"
                    await db.commit()
            except Exception:  # noqa: BLE001
                pass


async def _kick_off(db, project: CodeProject, user: User, prompt: str) -> CodeMessage:
    """Persist the user turn + a pending assistant turn, then start the agent."""
    db.add(CodeMessage(project_id=project.id, role="USER", content=prompt, status="done", author_id=user.id))
    assistant = CodeMessage(project_id=project.id, role="ASSISTANT", content="", status="pending")
    db.add(assistant)
    await db.flush()
    await db.refresh(assistant)
    assistant_id = assistant.id
    project_id = project.id
    await db.commit()
    # Detached so the HTTP request returns immediately; the UI polls for the result.
    asyncio.create_task(_run_agent(project_id, assistant_id, prompt))
    return assistant


# ── Projects ─────────────────────────────────────────────────────────────────

@router.get("/projects", response_model=list[CodeProjectSummary])
async def list_projects(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[CodeProjectSummary]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    rows = await db.execute(
        select(CodeProject).where(CodeProject.workspace_id == workspace_id).order_by(CodeProject.updated_at.desc())
    )
    return [CodeProjectSummary.model_validate(p) for p in rows.scalars().all()]


@router.post("/projects", response_model=CodeProjectDetail, status_code=201)
async def create_project(
    body: CreateProjectRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> CodeProjectDetail:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    if not code_agent.agent_enabled():
        raise AppError("AI Code sandboxes are not configured (set E2B_API_KEY and OPENAI_API_KEY).", 503)

    name = (body.name or body.prompt.strip().split("\n")[0])[:60] or "Untitled"
    project = CodeProject(workspace_id=workspace_id, author_id=user.id, name=name)
    db.add(project)
    await db.flush()
    await db.refresh(project)
    await _kick_off(db, project, user, body.prompt.strip())
    return await _detail(db, project.id)


@router.get("/projects/{project_id}", response_model=CodeProjectDetail)
async def get_project(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> CodeProjectDetail:
    user: User = current_user  # type: ignore[assignment]
    project = await db.get(CodeProject, project_id)
    if project is None:
        raise NotFoundError("Project")
    await ensure_member(db, project.workspace_id, user)
    return await _detail(db, project_id)


@router.post("/projects/{project_id}/messages", response_model=CodeProjectDetail)
async def send_message(
    project_id: uuid.UUID, body: SendMessageRequest, current_user: CurrentUser, db: DbDep
) -> CodeProjectDetail:
    user: User = current_user  # type: ignore[assignment]
    project = await db.get(CodeProject, project_id)
    if project is None:
        raise NotFoundError("Project")
    await ensure_member(db, project.workspace_id, user)
    if not code_agent.agent_enabled():
        raise AppError("AI Code sandboxes are not configured (set E2B_API_KEY and OPENAI_API_KEY).", 503)
    await _kick_off(db, project, user, body.content.strip())
    return await _detail(db, project_id)


# ── Export ───────────────────────────────────────────────────────────────────

class GithubExportRequest(BaseModel):
    repo_name: str = Field(min_length=1, max_length=90)
    private: bool = True


async def _project_for(db, project_id: uuid.UUID, user: User) -> CodeProject:
    project = await db.get(CodeProject, project_id)
    if project is None:
        raise NotFoundError("Project")
    await ensure_member(db, project.workspace_id, user)
    if not project.sandbox_id:
        raise AppError("This project has no sandbox yet - build something first.", 409)
    return project


@router.get("/projects/{project_id}/download")
async def download_codebase(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep):
    """Zip the entire generated codebase (minus node_modules/.next) and stream it."""
    import io
    import zipfile

    from fastapi.responses import Response

    user: User = current_user  # type: ignore[assignment]
    project = await _project_for(db, project_id, user)
    try:
        files = await sbx.snapshot_codebase(project.sandbox_id or "")
    except Exception as exc:  # noqa: BLE001
        raise AppError(f"Could not read the sandbox (it may have expired): {exc}", 502)
    if not files:
        raise AppError("Nothing to download yet.", 409)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for path, content in files.items():
            zf.writestr(path, content)
    safe = (project.name or "app").strip().replace('"', "") or "app"
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{safe}.zip"'},
    )


@router.post("/projects/{project_id}/export/github")
async def export_to_github(
    project_id: uuid.UUID, body: GithubExportRequest, current_user: CurrentUser, db: DbDep
) -> dict:
    """Create a brand-new GitHub repo from the generated codebase."""
    from app.api.v1.endpoints.github import _client as github_client

    user: User = current_user  # type: ignore[assignment]
    project = await _project_for(db, project_id, user)
    try:
        files = await sbx.snapshot_codebase(project.sandbox_id or "")
    except Exception as exc:  # noqa: BLE001
        raise AppError(f"Could not read the sandbox (it may have expired): {exc}", 502)
    if not files:
        raise AppError("Nothing to export yet.", 409)

    client = await github_client(user, db)
    return await client.create_repo_with_files(
        body.repo_name.strip(), files, private=body.private,
        description=f"Generated with FlowAI AI Code - {project.name}",
    )


@router.delete("/projects/{project_id}", status_code=204)
async def delete_project(project_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    project = await db.get(CodeProject, project_id)
    if project is None:
        raise NotFoundError("Project")
    await ensure_member(db, project.workspace_id, user)
    await db.delete(project)
    await db.flush()


async def _detail(db, project_id: uuid.UUID) -> CodeProjectDetail:
    project = await db.get(CodeProject, project_id)
    rows = await db.execute(
        select(CodeMessage).where(CodeMessage.project_id == project_id).order_by(CodeMessage.created_at.asc())
    )
    msgs = [CodeMessageResponse.model_validate(m) for m in rows.scalars().all()]
    return CodeProjectDetail(
        id=project.id, name=project.name, sandbox_id=project.sandbox_id,
        created_at=project.created_at, updated_at=project.updated_at, messages=msgs,
    )
