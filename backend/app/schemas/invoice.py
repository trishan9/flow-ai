from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class InvoiceItemIn(BaseModel):
    description: str = ""
    quantity: float = 1
    unit_price: float = 0


class InvoiceItemOut(InvoiceItemIn):
    id: uuid.UUID
    amount: float
    position: int

    model_config = ConfigDict(from_attributes=True)


class InvoiceBase(BaseModel):
    number: str | None = None
    contact_id: uuid.UUID | None = None
    client_name: str = ""
    client_email: str | None = None
    client_address: str | None = None
    template: str = "modern"
    accent: str = "#15803d"
    currency: str = "USD"
    issue_date: date | None = None
    due_date: date | None = None
    tax_rate: float = 0
    discount: float = 0
    notes: str | None = None
    terms: str | None = None
    from_details: dict = Field(default_factory=dict)


class InvoiceCreate(InvoiceBase):
    items: list[InvoiceItemIn] = Field(default_factory=list)


class InvoiceUpdate(BaseModel):
    number: str | None = None
    contact_id: uuid.UUID | None = None
    client_name: str | None = None
    client_email: str | None = None
    client_address: str | None = None
    status: str | None = None
    template: str | None = None
    accent: str | None = None
    currency: str | None = None
    issue_date: date | None = None
    due_date: date | None = None
    tax_rate: float | None = None
    discount: float | None = None
    notes: str | None = None
    terms: str | None = None
    from_details: dict | None = None
    items: list[InvoiceItemIn] | None = None


class InvoiceResponse(InvoiceBase):
    id: uuid.UUID
    number: str
    status: str
    subtotal: float
    total: float
    sent_at: datetime | None = None
    paid_at: datetime | None = None
    created_at: datetime
    items: list[InvoiceItemOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class SendInvoiceRequest(BaseModel):
    to: str | None = None          # defaults to client_email
    subject: str | None = None
    message: str | None = None


class InvoiceStats(BaseModel):
    draft_count: int
    sent_count: int
    paid_count: int
    overdue_count: int
    outstanding: float             # sent + overdue totals
    paid_total: float
    draft_total: float
