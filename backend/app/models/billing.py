from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import TimestampedBase


class Payment(TimestampedBase):
    """A single checkout attempt against a payment provider. On successful
    verification the workspace plan is upgraded (subscription) or credits are
    granted (credit_pack / overage), and the row becomes an invoice."""

    __tablename__ = "payments"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    provider: Mapped[str] = mapped_column(String(20), nullable=False)  # esewa | khalti | stripe
    # subscription (plan upgrade) | credit_pack (one-off top-up) | overage (pay-as-you-go settle)
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="subscription", server_default="subscription")
    plan: Mapped[str] = mapped_column(String(30), nullable=False)
    # Credits granted (credit_pack / overage rows); 0 for subscriptions.
    credits: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    amount: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False)  # NPR | USD
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")  # pending|paid|failed|canceled
    # Our own idempotent reference (used as eSewa transaction_uuid).
    transaction_uuid: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    # Provider-side reference (Khalti pidx, Stripe session id, eSewa ref id).
    provider_ref: Mapped[str | None] = mapped_column(String(255), nullable=True)
