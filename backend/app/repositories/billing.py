from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.billing import Payment


class BillingRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_payment(
        self,
        *,
        workspace_id: uuid.UUID,
        user_id: uuid.UUID | None,
        provider: str,
        plan: str,
        amount: float,
        currency: str,
        transaction_uuid: str,
        kind: str = "subscription",
        credits: int = 0,
    ) -> Payment:
        payment = Payment(
            workspace_id=workspace_id,
            user_id=user_id,
            provider=provider,
            kind=kind,
            plan=plan,
            credits=credits,
            amount=amount,
            currency=currency,
            status="pending",
            transaction_uuid=transaction_uuid,
        )
        self.session.add(payment)
        await self.session.flush()
        await self.session.refresh(payment)
        return payment

    async def get_by_id(self, payment_id: uuid.UUID) -> Payment | None:
        return await self.session.get(Payment, payment_id)

    async def get_by_transaction_uuid(self, transaction_uuid: str) -> Payment | None:
        result = await self.session.execute(
            select(Payment).where(Payment.transaction_uuid == transaction_uuid)
        )
        return result.scalar_one_or_none()

    async def update_payment(self, payment: Payment, **kwargs: object) -> Payment:
        for key, value in kwargs.items():
            setattr(payment, key, value)
        await self.session.flush()
        await self.session.refresh(payment)
        return payment

    async def list_for_workspace(self, workspace_id: uuid.UUID) -> list[Payment]:
        result = await self.session.execute(
            select(Payment)
            .where(Payment.workspace_id == workspace_id)
            .order_by(Payment.created_at.desc())
        )
        return list(result.scalars().all())
