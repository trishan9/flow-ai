from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Task


class TaskRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(
        self,
        workspace_id: uuid.UUID,
        *,
        status: str | None = None,
        priority: str | None = None,
        assignee_id: uuid.UUID | None = None,
        project_id: uuid.UUID | None = None,
        due_before: date | None = None,
    ) -> list[Task]:
        query = select(Task).where(Task.workspace_id == workspace_id)
        if status:
            query = query.where(Task.status == status)
        if priority:
            query = query.where(Task.priority == priority)
        if assignee_id:
            query = query.where(Task.assignee_id == assignee_id)
        if project_id:
            query = query.where(Task.project_id == project_id)
        if due_before:
            query = query.where(Task.due_date <= due_before)
        # Board order first, then newest - so drag-and-drop positions stick.
        query = query.order_by(Task.position, Task.created_at.desc())
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get(self, task_id: uuid.UUID) -> Task | None:
        return await self.session.get(Task, task_id)

    async def create(self, **kwargs: object) -> Task:
        task = Task(**kwargs)
        self.session.add(task)
        await self.session.flush()
        await self.session.refresh(task)
        return task

    async def update(self, task: Task, data: dict) -> Task:
        for key, value in data.items():
            setattr(task, key, value)
        await self.session.flush()
        await self.session.refresh(task)
        return task

    async def delete(self, task: Task) -> None:
        await self.session.delete(task)
        await self.session.flush()
