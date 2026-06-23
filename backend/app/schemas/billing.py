from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class PlanResponse(BaseModel):
    id: str
    name: str
    npr: int
    usd: int
    seats: int
    projects: int
    credits: int
    storage_mb: int = 0
    max_file_mb: int = 0
    features: list[str]
    caps: list[str] = []


class CreditPackResponse(BaseModel):
    id: str
    credits: int
    usd: int
    npr: int


class CheckoutRequest(BaseModel):
    workspace_id: uuid.UUID
    plan: str
    provider: str = Field(pattern="^(esewa|khalti|stripe|lemonsqueezy)$")


class BuyCreditsRequest(BaseModel):
    workspace_id: uuid.UUID
    pack: str
    provider: str = Field(pattern="^(esewa|khalti|stripe|lemonsqueezy)$")


class CheckoutResponse(BaseModel):
    payment_id: uuid.UUID
    kind: str                      # "form" (eSewa) | "redirect" (Khalti/Stripe)
    url: str | None = None         # redirect target
    action_url: str | None = None  # form POST target (eSewa)
    fields: dict | None = None     # form fields to submit (eSewa)


class LinkCardResponse(BaseModel):
    url: str                       # Stripe hosted setup page


class InvoiceResponse(BaseModel):
    id: uuid.UUID
    provider: str
    kind: str
    plan: str
    credits: int
    amount: float
    currency: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LinkedCard(BaseModel):
    brand: str
    last4: str
    exp: str = ""


class BillingOverviewResponse(BaseModel):
    plan: str
    plan_name: str
    seats: int
    seats_used: int
    projects: int = 0
    projects_used: int = 0
    storage_mb: int = 0
    storage_used_mb: int = 0
    max_file_mb: int = 0
    credits: int                       # monthly plan allowance
    status: str                        # "active" (paid plan) | "free"
    available_providers: list[str]
    overage_enabled: bool = False      # pay-as-you-go opted in
    pay_as_you_go: bool = False        # opted in AND card on file
    credits_used: int = 0
    overage_credits: int = 0           # usage beyond plan this period
    purchased_credits: int = 0         # credit-pack pool
    credits_available: int = 0         # monthly remaining + pool
    overage_owed: int = 0              # pay-as-you-go credits awaiting settlement
    card: LinkedCard | None = None     # linked payment method
    can_manage: bool = False           # current user is the workspace creator/owner


class UsageResponse(BaseModel):
    total: int
    limit: int
    by_feature: dict
    period_start: datetime
    overage_enabled: bool = False
    overage_credits: int = 0
    purchased_credits: int = 0
    credits_available: int = 0


class MemberUsageResponse(BaseModel):
    user_id: uuid.UUID
    credits: int
    requests: int
    tokens: int


class ChangePlanRequest(BaseModel):
    workspace_id: uuid.UUID
    plan: str                 # target plan id (a lower/equal tier; "free" = cancel)


class CancelRequest(BaseModel):
    workspace_id: uuid.UUID


class OverageRequest(BaseModel):
    workspace_id: uuid.UUID
    enabled: bool
