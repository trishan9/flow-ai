from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.meeting import Meeting


class MeetingRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(self, workspace_id: uuid.UUID) -> list[Meeting]:
        result = await self.session.execute(
            select(Meeting).where(Meeting.workspace_id == workspace_id).order_by(Meeting.created_at.desc())
        )
        return list(result.scalars().all())

    async def get(self, meeting_id: uuid.UUID) -> Meeting | None:
        return await self.session.get(Meeting, meeting_id)

    async def create(self, **kwargs: object) -> Meeting:
        meeting = Meeting(**kwargs)
        self.session.add(meeting)
        await self.session.flush()
        await self.session.refresh(meeting)
        return meeting

    async def update(self, meeting: Meeting, data: dict) -> Meeting:
        for key, value in data.items():
            setattr(meeting, key, value)
        await self.session.flush()
        await self.session.refresh(meeting)
        return meeting

    async def delete(self, meeting: Meeting) -> None:
        await self.session.delete(meeting)
        await self.session.flush()
