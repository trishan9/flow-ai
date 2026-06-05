from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import NotFoundError
from app.models.user import User
from app.repositories.notification import ActivityRepository
from app.repositories.user import UserRepository
from app.services.notify import notify
from app.models.task import Task
from app.repositories.task import TaskRepository
from app.schemas.task import TaskCommentCreate, TaskCreate, TaskResponse, TaskUpdate

STATUS_LABELS = {
    "backlog": "Backlog", "todo": "Todo", "in_progress": "In Progress",
    "in_review": "In Review", "completed": "Completed",
}

router = APIRouter(tags=["tasks"])


@router.get("", response_model=list[TaskResponse])
async def list_tasks(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    status: str | None = None,
    priority: str | None = None,
    assignee_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
    due_before: date | None = None,
) -> list[TaskResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    tasks = await TaskRepository(db).list(
        workspace_id,
        status=status,
        priority=priority,
        assignee_id=assignee_id,
        project_id=project_id,
        due_before=due_before,
    )
    return [TaskResponse.model_validate(t) for t in tasks]


@router.post("", response_model=TaskResponse, status_code=201)
async def create_task(
    body: TaskCreate,
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> TaskResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    payload = body.model_dump()
    # New cards belong at the top of their column, where the UI shows them.
    task = await TaskRepository(db).create(
        workspace_id=workspace_id,
        reporter_id=user.id,
        position=-1,
        **payload,
    )
    await ActivityRepository(db).record(
        workspace_id=workspace_id,
        actor_id=user.id,
        verb="created_task",
        object_type="task",
        object_id=task.id,
        summary=f"created task “{task.name}”",
    )
    if task.assignee_id and task.assignee_id != user.id:
        actor = getattr(user, "name", None) or "Someone"
        recipient = await UserRepository(db).get_by_id(task.assignee_id)
        await notify(
            db, workspace_id=workspace_id, recipient=recipient, recipient_id=task.assignee_id,
            actor_id=user.id, type="assignment", title=f"{actor} assigned you a task", body=task.name,
        )
    return TaskResponse.model_validate(task)


@router.get("/{task_id}", response_model=TaskResponse)
async def get_task(task_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> TaskResponse:
    user: User = current_user  # type: ignore[assignment]
    task = await TaskRepository(db).get(task_id)
    if task is None:
        raise NotFoundError("Task")
    await ensure_member(db, task.workspace_id, user)
    return TaskResponse.model_validate(task)


@router.patch("/{task_id}", response_model=TaskResponse)
async def update_task(
    task_id: uuid.UUID, body: TaskUpdate, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = TaskRepository(db)
    task = await repo.get(task_id)
    if task is None:
        raise NotFoundError("Task")
    await ensure_member(db, task.workspace_id, user)
    prev_assignee = task.assignee_id
    prev_status = task.status
    updates = body.model_dump(exclude_unset=True)
    task = await repo.update(task, updates)
    if "status" in updates and task.status != prev_status:
        label = STATUS_LABELS.get(task.status, task.status)
        await ActivityRepository(db).record(
            workspace_id=task.workspace_id, actor_id=user.id, verb="changed_status",
            object_type="task", object_id=task.id,
            summary=f"changed status to {label}",
            meta={"actor_name": getattr(user, "name", None), "task_name": task.name},
        )
    if (
        "assignee_id" in updates
        and task.assignee_id
        and task.assignee_id != prev_assignee
        and task.assignee_id != user.id
    ):
        actor = getattr(user, "name", None) or "Someone"
        recipient = await UserRepository(db).get_by_id(task.assignee_id)
        await notify(
            db, workspace_id=task.workspace_id, recipient=recipient, recipient_id=task.assignee_id,
            actor_id=user.id, type="assignment", title=f"{actor} assigned you a task", body=task.name,
        )
    return TaskResponse.model_validate(task)


@router.post("/{task_id}/comments", response_model=TaskResponse)
async def add_task_comment(
    task_id: uuid.UUID, body: TaskCommentCreate, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    from datetime import datetime, timezone

    user: User = current_user  # type: ignore[assignment]
    repo = TaskRepository(db)
    task = await repo.get(task_id)
    if task is None:
        raise NotFoundError("Task")
    await ensure_member(db, task.workspace_id, user)
    comment = {
        "id": uuid.uuid4().hex[:12],
        "author_id": str(user.id),
        "author_name": getattr(user, "name", None) or "Member",
        "text": body.text.strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    task = await repo.update(task, {"comments": [*(task.comments or []), comment]})
    await ActivityRepository(db).record(
        workspace_id=task.workspace_id, actor_id=user.id, verb="commented",
        object_type="task", object_id=task.id, summary="added a comment",
        meta={"text": comment["text"], "actor_name": comment["author_name"]},
    )
    # Let the assignee know someone commented on their task.
    if task.assignee_id and task.assignee_id != user.id:
        recipient = await UserRepository(db).get_by_id(task.assignee_id)
        await notify(
            db, workspace_id=task.workspace_id, recipient=recipient, recipient_id=task.assignee_id,
            actor_id=user.id, type="mention",
            title=f"{comment['author_name']} commented on “{task.name}”", body=comment["text"][:200],
        )
    return TaskResponse.model_validate(task)


class MoveTaskRequest(BaseModel):
    status: str
    # The target column's full order after the drop, front to back.
    ordered_ids: list[uuid.UUID] = Field(default_factory=list)


@router.post("/{task_id}/move", response_model=TaskResponse)
async def move_task(
    task_id: uuid.UUID, body: MoveTaskRequest, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    """Drag-and-drop: set the task's status and re-index the target column so the
    card lands exactly where it was dropped instead of falling to the end."""
    from sqlalchemy import select

    user: User = current_user  # type: ignore[assignment]
    repo, task = await _load_task(db, task_id, user)
    status = body.status if body.status in STATUS_LABELS else task.status
    prev = task.status
    task.status = status

    if body.ordered_ids:
        rows = (await db.execute(
            select(Task).where(Task.workspace_id == task.workspace_id, Task.id.in_(body.ordered_ids))
        )).scalars().all()
        by_id = {r.id: r for r in rows}
        for idx, tid in enumerate(body.ordered_ids):
            row = by_id.get(tid)
            if row is not None:
                row.position = idx
                row.status = status
    await db.flush()

    if prev != status:
        await ActivityRepository(db).record(
            workspace_id=task.workspace_id, actor_id=user.id, verb="moved_task",
            object_type="task", object_id=task.id,
            summary=f"moved this from {STATUS_LABELS.get(prev, prev)} to {STATUS_LABELS.get(status, status)}",
            meta={"actor_name": getattr(user, "name", None)},
        )
    await db.refresh(task)
    return TaskResponse.model_validate(task)


class AttachmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    url: str = Field(min_length=1, max_length=2000)
    mime: str | None = Field(default=None, max_length=120)
    size: int | None = None


class LinkCreate(BaseModel):
    # github_pr | jira | linear | url
    kind: str = Field(default="url", max_length=20)
    url: str = Field(min_length=1, max_length=2000)
    title: str = Field(min_length=1, max_length=400)
    number: int | None = None
    repo: str | None = Field(default=None, max_length=200)
    state: str | None = Field(default=None, max_length=40)
    author: str | None = Field(default=None, max_length=120)


async def _load_task(db, task_id: uuid.UUID, user: User):
    repo = TaskRepository(db)
    task = await repo.get(task_id)
    if task is None:
        raise NotFoundError("Task")
    await ensure_member(db, task.workspace_id, user)
    return repo, task


@router.post("/{task_id}/attachments", response_model=TaskResponse)
async def add_attachment(
    task_id: uuid.UUID, body: AttachmentCreate, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    """Attach an already-uploaded file/image (see /uploads) to the task."""
    from datetime import datetime, timezone

    user: User = current_user  # type: ignore[assignment]
    repo, task = await _load_task(db, task_id, user)
    item = {
        "id": uuid.uuid4().hex[:12],
        "name": body.name.strip(),
        "url": body.url,
        "mime": body.mime,
        "size": body.size,
        "uploaded_by": str(user.id),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    task = await repo.update(task, {"attachments": [*(task.attachments or []), item]})
    await ActivityRepository(db).record(
        workspace_id=task.workspace_id, actor_id=user.id, verb="attached",
        object_type="task", object_id=task.id, summary=f"attached “{item['name']}”",
        meta={"actor_name": getattr(user, "name", None)},
    )
    return TaskResponse.model_validate(task)


@router.delete("/{task_id}/attachments/{attachment_id}", response_model=TaskResponse)
async def remove_attachment(
    task_id: uuid.UUID, attachment_id: str, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    user: User = current_user  # type: ignore[assignment]
    repo, task = await _load_task(db, task_id, user)
    kept = [a for a in (task.attachments or []) if a.get("id") != attachment_id]
    task = await repo.update(task, {"attachments": kept})
    return TaskResponse.model_validate(task)


@router.post("/{task_id}/links", response_model=TaskResponse)
async def add_link(
    task_id: uuid.UUID, body: LinkCreate, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    """Link outside work to this task - a GitHub PR, a Jira/Linear issue, or a URL."""
    from datetime import datetime, timezone

    user: User = current_user  # type: ignore[assignment]
    repo, task = await _load_task(db, task_id, user)
    existing = task.links or []
    # Same URL twice is always a mistake, not an intent.
    if any((l.get("url") or "").rstrip("/") == body.url.rstrip("/") for l in existing):
        return TaskResponse.model_validate(task)
    item = {
        "id": uuid.uuid4().hex[:12],
        "kind": body.kind,
        "url": body.url,
        "title": body.title.strip(),
        "number": body.number,
        "repo": body.repo,
        "state": body.state,
        "author": body.author,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    task = await repo.update(task, {"links": [*existing, item]})
    label = f"#{body.number}" if body.number else body.title
    await ActivityRepository(db).record(
        workspace_id=task.workspace_id, actor_id=user.id, verb="linked",
        object_type="task", object_id=task.id, summary=f"linked {body.kind.replace('_', ' ')} {label}",
        meta={"actor_name": getattr(user, "name", None), "url": body.url},
    )
    return TaskResponse.model_validate(task)


@router.delete("/{task_id}/links/{link_id}", response_model=TaskResponse)
async def remove_link(
    task_id: uuid.UUID, link_id: str, current_user: CurrentUser, db: DbDep
) -> TaskResponse:
    user: User = current_user  # type: ignore[assignment]
    repo, task = await _load_task(db, task_id, user)
    kept = [l for l in (task.links or []) if l.get("id") != link_id]
    task = await repo.update(task, {"links": kept})
    return TaskResponse.model_validate(task)


@router.delete("/{task_id}", status_code=204)
async def delete_task(task_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = TaskRepository(db)
    task = await repo.get(task_id)
    if task is None:
        raise NotFoundError("Task")
    await ensure_member(db, task.workspace_id, user)
    await repo.delete(task)
