from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.session import Session


class SessionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create(
        self, *, user_id: uuid.UUID, device: str | None, user_agent: str | None, ip: str | None
    ) -> Session:
        row = Session(user_id=user_id, device=device, user_agent=user_agent, ip=ip)
        self.session.add(row)
        await self.session.flush()
        await self.session.refresh(row)
        return row

    async def get(self, session_id: uuid.UUID) -> Session | None:
        return await self.session.get(Session, session_id)

    async def list_for_user(self, user_id: uuid.UUID) -> list[Session]:
        result = await self.session.execute(
            select(Session)
            .where(Session.user_id == user_id, Session.revoked.is_(False))
            .order_by(Session.last_seen_at.desc())
        )
        return list(result.scalars().all())

    async def is_active(self, session_id: uuid.UUID) -> bool:
        row = await self.session.get(Session, session_id)
        return row is not None and not row.revoked

    async def touch(self, session_id: uuid.UUID) -> None:
        await self.session.execute(
            update(Session)
            .where(Session.id == session_id)
            .values(last_seen_at=datetime.now(timezone.utc))
        )
        await self.session.flush()

    async def revoke(self, session: Session) -> None:
        session.revoked = True
        await self.session.flush()

    async def revoke_all_except(self, user_id: uuid.UUID, keep_id: uuid.UUID | None) -> None:
        stmt = update(Session).where(Session.user_id == user_id, Session.revoked.is_(False))
        if keep_id is not None:
            stmt = stmt.where(Session.id != keep_id)
        await self.session.execute(stmt.values(revoked=True))
        await self.session.flush()
