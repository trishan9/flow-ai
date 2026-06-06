from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.chat import Channel, Message


class ChatRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    # ── Channels ──
    async def list_channels(self, workspace_id: uuid.UUID) -> list[Channel]:
        result = await self.session.execute(
            select(Channel)
            .where(Channel.workspace_id == workspace_id, Channel.kind == "channel")
            .order_by(Channel.created_at.asc())
        )
        return list(result.scalars().all())

    async def list_dms(self, workspace_id: uuid.UUID, user_id: uuid.UUID) -> list[Channel]:
        result = await self.session.execute(
            select(Channel)
            .where(
                Channel.workspace_id == workspace_id,
                Channel.kind == "dm",
                Channel.dm_members.contains([str(user_id)]),
            )
            .order_by(Channel.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_or_create_dm(
        self, workspace_id: uuid.UUID, a: uuid.UUID, b: uuid.UUID
    ) -> Channel:
        pair = sorted([str(a), str(b)])
        result = await self.session.execute(
            select(Channel).where(
                Channel.workspace_id == workspace_id,
                Channel.kind == "dm",
                Channel.dm_members.contains(pair),
            )
        )
        existing = result.scalars().first()
        if existing is not None:
            return existing
        channel = Channel(
            name="dm", description=None, is_private=True, kind="dm",
            dm_members=pair, workspace_id=workspace_id, created_by=a,
        )
        self.session.add(channel)
        await self.session.flush()
        await self.session.refresh(channel)
        return channel

    async def get_channel(self, channel_id: uuid.UUID) -> Channel | None:
        return await self.session.get(Channel, channel_id)

    # ── Threads ──
    async def reply_counts(self, parent_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
        if not parent_ids:
            return {}
        result = await self.session.execute(
            select(Message.thread_parent_id, func.count())
            .where(Message.thread_parent_id.in_(parent_ids))
            .group_by(Message.thread_parent_id)
        )
        return {pid: int(n) for pid, n in result.all()}

    async def list_replies(self, parent_id: uuid.UUID, *, limit: int = 100) -> list[Message]:
        result = await self.session.execute(
            select(Message)
            .where(Message.thread_parent_id == parent_id)
            .order_by(Message.created_at.asc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def create_channel(self, **kwargs: object) -> Channel:
        channel = Channel(**kwargs)
        self.session.add(channel)
        await self.session.flush()
        await self.session.refresh(channel)
        return channel

    # ── Messages ──
    async def list_messages(
        self, channel_id: uuid.UUID, *, limit: int = 50, before: uuid.UUID | None = None
    ) -> list[Message]:
        query = select(Message).where(
            Message.channel_id == channel_id,
            Message.thread_parent_id.is_(None),
        )
        if before is not None:
            anchor = await self.session.get(Message, before)
            if anchor is not None:
                query = query.where(Message.created_at < anchor.created_at)
        query = query.order_by(Message.created_at.desc()).limit(limit)
        result = await self.session.execute(query)
        rows = list(result.scalars().all())
        rows.reverse()  # return chronological
        return rows

    async def get_message(self, message_id: uuid.UUID) -> Message | None:
        return await self.session.get(Message, message_id)

    async def create_message(self, **kwargs: object) -> Message:
        message = Message(**kwargs)
        self.session.add(message)
        await self.session.flush()
        await self.session.refresh(message)
        return message

    async def save(self, message: Message) -> Message:
        await self.session.flush()
        await self.session.refresh(message)
        return message
