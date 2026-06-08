from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.usage import UsageEvent


class UsageRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def record(
        self, *, workspace_id: uuid.UUID, user_id: uuid.UUID | None, feature: str, credits: int = 1
    ) -> UsageEvent:
        event = UsageEvent(
            workspace_id=workspace_id, user_id=user_id, feature=feature, credits=credits
        )
        self.session.add(event)
        await self.session.flush()
        return event

    async def summary(self, workspace_id: uuid.UUID, since: datetime) -> dict:
        """Return total credits used and a per-feature breakdown since `since`."""
        result = await self.session.execute(
            select(UsageEvent.feature, func.coalesce(func.sum(UsageEvent.credits), 0))
            .where(UsageEvent.workspace_id == workspace_id, UsageEvent.created_at >= since)
            .group_by(UsageEvent.feature)
        )
        by_feature = {feature: int(total) for feature, total in result.all()}
        return {"total": sum(by_feature.values()), "by_feature": by_feature}

    async def analytics(self, workspace_id: uuid.UUID, since: datetime) -> dict:
        """Full analytics rollup since `since`: totals, per-feature, per-user, and
        a daily time-series of credits/requests/tokens."""
        base = (UsageEvent.workspace_id == workspace_id, UsageEvent.created_at >= since)

        # Totals
        totals_row = (await self.session.execute(
            select(
                func.coalesce(func.sum(UsageEvent.credits), 0),
                func.coalesce(func.sum(UsageEvent.tokens), 0),
                func.count(UsageEvent.id),
                func.count(func.distinct(UsageEvent.user_id)),
            ).where(*base)
        )).one()
        totals = {
            "credits": int(totals_row[0]), "tokens": int(totals_row[1]),
            "requests": int(totals_row[2]), "active_users": int(totals_row[3]),
        }

        # Per-feature: credits, requests, tokens
        feat_rows = (await self.session.execute(
            select(
                UsageEvent.feature,
                func.coalesce(func.sum(UsageEvent.credits), 0),
                func.count(UsageEvent.id),
                func.coalesce(func.sum(UsageEvent.tokens), 0),
            ).where(*base).group_by(UsageEvent.feature).order_by(func.sum(UsageEvent.credits).desc())
        )).all()
        by_feature = [
            {"feature": f, "credits": int(c), "requests": int(r), "tokens": int(t)}
            for f, c, r, t in feat_rows
        ]

        # Per-user: credits, requests, tokens (top spenders)
        user_rows = (await self.session.execute(
            select(
                UsageEvent.user_id,
                func.coalesce(func.sum(UsageEvent.credits), 0),
                func.count(UsageEvent.id),
                func.coalesce(func.sum(UsageEvent.tokens), 0),
            ).where(*base).group_by(UsageEvent.user_id).order_by(func.sum(UsageEvent.credits).desc())
        )).all()
        by_user = [
            {"user_id": str(u) if u else None, "credits": int(c), "requests": int(r), "tokens": int(t)}
            for u, c, r, t in user_rows
        ]

        # Daily time-series
        day = func.date_trunc("day", UsageEvent.created_at)
        day_rows = (await self.session.execute(
            select(
                day,
                func.coalesce(func.sum(UsageEvent.credits), 0),
                func.count(UsageEvent.id),
                func.coalesce(func.sum(UsageEvent.tokens), 0),
            ).where(*base).group_by(day).order_by(day)
        )).all()
        daily = [
            {"date": d.date().isoformat() if hasattr(d, "date") else str(d),
             "credits": int(c), "requests": int(r), "tokens": int(t)}
            for d, c, r, t in day_rows
        ]

        return {"totals": totals, "by_feature": by_feature, "by_user": by_user, "daily": daily}
