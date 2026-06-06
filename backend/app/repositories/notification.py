from __future__ import annotations

import uuid

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Activity, Notification


class NotificationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(
        self,
        workspace_id: uuid.UUID,
        user_id: uuid.UUID,
        *,
        type: str | None = None,
        unread: bool | None = None,
        limit: int = 50,
    ) -> list[Notification]:
        query = select(Notification).where(
            Notification.workspace_id == workspace_id,
            Notification.user_id == user_id,
        )
        if type:
            query = query.where(Notification.type == type)
        if unread:
            query = query.where(Notification.is_read.is_(False))
        query = query.order_by(Notification.created_at.desc()).limit(limit)
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get(self, notification_id: uuid.UUID) -> Notification | None:
        return await self.session.get(Notification, notification_id)

    async def create(self, **kwargs: object) -> Notification:
        notification = Notification(**kwargs)
        self.session.add(notification)
        await self.session.flush()
        await self.session.refresh(notification)
        return notification

    async def mark_read(self, notification: Notification) -> Notification:
        notification.is_read = True
        await self.session.flush()
        await self.session.refresh(notification)
        return notification

    async def mark_all_read(self, workspace_id: uuid.UUID, user_id: uuid.UUID) -> None:
        await self.session.execute(
            update(Notification)
            .where(
                Notification.workspace_id == workspace_id,
                Notification.user_id == user_id,
                Notification.is_read.is_(False),
            )
            .values(is_read=True)
        )
        await self.session.flush()


class ActivityRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list(
        self, workspace_id: uuid.UUID, *,
        object_id: uuid.UUID | None = None, limit: int = 20, offset: int = 0,
    ) -> list[Activity]:
        query = select(Activity).where(Activity.workspace_id == workspace_id)
        if object_id is not None:
            query = query.where(Activity.object_id == object_id)
        result = await self.session.execute(
            query.order_by(Activity.created_at.desc()).offset(offset).limit(limit)
        )
        return list(result.scalars().all())

    async def record(self, **kwargs: object) -> Activity:
        activity = Activity(**kwargs)
        self.session.add(activity)
        await self.session.flush()
        return activity
