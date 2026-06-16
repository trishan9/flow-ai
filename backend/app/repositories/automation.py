from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.automation import Automation, AutomationRun


class AutomationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, workspace_id: uuid.UUID) -> list[Automation]:
        result = await self.session.execute(
            select(Automation)
            .where(Automation.workspace_id == workspace_id)
            .order_by(Automation.created_at.desc())
        )
        return list(result.scalars().all())

    async def get(self, automation_id: uuid.UUID) -> Automation | None:
        return await self.session.get(Automation, automation_id)

    async def create(self, **kwargs: object) -> Automation:
        automation = Automation(**kwargs)
        self.session.add(automation)
        await self.session.flush()
        await self.session.refresh(automation)
        return automation

    async def update(self, automation: Automation, data: dict) -> Automation:
        for key, value in data.items():
            setattr(automation, key, value)
        await self.session.flush()
        await self.session.refresh(automation)
        return automation

    async def delete(self, automation: Automation) -> None:
        await self.session.delete(automation)
        await self.session.flush()

    async def list_runs(self, automation_id: uuid.UUID) -> list[AutomationRun]:
        result = await self.session.execute(
            select(AutomationRun)
            .where(AutomationRun.automation_id == automation_id)
            .order_by(AutomationRun.created_at.desc())
        )
        return list(result.scalars().all())

    async def create_run(self, **kwargs: object) -> AutomationRun:
        run = AutomationRun(**kwargs)
        self.session.add(run)
        await self.session.flush()
        await self.session.refresh(run)
        return run
