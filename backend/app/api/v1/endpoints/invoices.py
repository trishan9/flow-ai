from __future__ import annotations

import datetime as _dt
import uuid

from fastapi import APIRouter, Query
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.v1.guards import ensure_permission
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.invoice import Invoice, InvoiceItem
from app.models.user import User
from app.schemas.invoice import (
    InvoiceCreate,
    InvoiceItemOut,
    InvoiceResponse,
    InvoiceStats,
    InvoiceUpdate,
    SendInvoiceRequest,
)
from app.services.audit import record_audit

router = APIRouter(tags=["invoices"])

_PERM = "view_invoicing"
STATUSES = ("draft", "sent", "paid", "overdue", "void")


def _round(v: float) -> float:
    return float(round(v + 1e-9, 2))


def _totals(items: list[InvoiceItem], tax_rate: float, discount: float) -> tuple[float, float]:
    subtotal = _round(sum(float(i.amount or 0) for i in items))
    taxed = _round((subtotal - float(discount or 0)) * (1 + float(tax_rate or 0) / 100))
    return subtotal, max(0.0, taxed)


def _out(inv: Invoice) -> InvoiceResponse:
    return InvoiceResponse(
        id=inv.id, number=inv.number, contact_id=inv.contact_id,
        client_name=inv.client_name or "", client_email=inv.client_email,
        client_address=inv.client_address, status=inv.status, template=inv.template,
        accent=inv.accent, currency=inv.currency, issue_date=inv.issue_date, due_date=inv.due_date,
        tax_rate=float(inv.tax_rate or 0), discount=float(inv.discount or 0),
        subtotal=float(inv.subtotal or 0), total=float(inv.total or 0),
        notes=inv.notes, terms=inv.terms, from_details=dict(inv.from_details or {}),
        sent_at=inv.sent_at, paid_at=inv.paid_at, created_at=inv.created_at,
        items=[
            InvoiceItemOut(
                id=i.id, description=i.description, quantity=float(i.quantity or 0),
                unit_price=float(i.unit_price or 0), amount=float(i.amount or 0), position=i.position,
            )
            for i in sorted(inv.items, key=lambda x: x.position)
        ],
    )


async def _next_number(db, workspace_id: uuid.UUID) -> str:
    """Sequential per-workspace invoice number: INV-0001, INV-0002, …"""
    n = int((await db.execute(
        select(func.count()).select_from(Invoice).where(Invoice.workspace_id == workspace_id)
    )).scalar_one())
    return f"INV-{n + 1:04d}"


async def _load(db, workspace_id: uuid.UUID, invoice_id: uuid.UUID) -> Invoice:
    inv = (await db.execute(
        select(Invoice).options(selectinload(Invoice.items)).where(Invoice.id == invoice_id)
    )).scalar_one_or_none()
    if inv is None or inv.workspace_id != workspace_id:
        raise NotFoundError("Invoice")
    return inv


@router.get("", response_model=list[InvoiceResponse])
async def list_invoices(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[InvoiceResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(Invoice).options(selectinload(Invoice.items))
        .where(Invoice.workspace_id == workspace_id)
        .order_by(Invoice.created_at.desc())
    )).scalars().all()
    return [_out(i) for i in rows]


@router.get("/stats", response_model=InvoiceStats)
async def invoice_stats(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> InvoiceStats:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(Invoice.status, func.count(), func.coalesce(func.sum(Invoice.total), 0))
        .where(Invoice.workspace_id == workspace_id).group_by(Invoice.status)
    )).all()
    by = {s: (int(c), float(v)) for s, c, v in rows}
    g = lambda k: by.get(k, (0, 0.0))  # noqa: E731
    return InvoiceStats(
        draft_count=g("draft")[0], sent_count=g("sent")[0],
        paid_count=g("paid")[0], overdue_count=g("overdue")[0],
        outstanding=_round(g("sent")[1] + g("overdue")[1]),
        paid_total=_round(g("paid")[1]), draft_total=_round(g("draft")[1]),
    )


@router.get("/{invoice_id}", response_model=InvoiceResponse)
async def get_invoice(
    invoice_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> InvoiceResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    return _out(await _load(db, workspace_id, invoice_id))


@router.post("", response_model=InvoiceResponse, status_code=201)
async def create_invoice(
    body: InvoiceCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> InvoiceResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)

    data = body.model_dump(exclude={"items", "number"})
    inv = Invoice(
        workspace_id=workspace_id, created_by=user.id,
        number=body.number or await _next_number(db, workspace_id),
        issue_date=body.issue_date or _dt.date.today(),
        **{k: v for k, v in data.items() if k != "issue_date"},
    )
    db.add(inv)
    await db.flush()

    for idx, it in enumerate(body.items):
        amount = _round(float(it.quantity or 0) * float(it.unit_price or 0))
        db.add(InvoiceItem(
            invoice_id=inv.id, description=it.description, quantity=it.quantity,
            unit_price=it.unit_price, amount=amount, position=idx,
        ))
    await db.flush()

    inv = await _load(db, workspace_id, inv.id)
    inv.subtotal, inv.total = _totals(inv.items, float(inv.tax_rate or 0), float(inv.discount or 0))
    await db.flush()
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="created_invoice",
                       summary=f"Created invoice {inv.number}", object_type="invoice", object_id=inv.id)
    return _out(inv)


@router.patch("/{invoice_id}", response_model=InvoiceResponse)
async def update_invoice(
    invoice_id: uuid.UUID, body: InvoiceUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> InvoiceResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    inv = await _load(db, workspace_id, invoice_id)

    payload = body.model_dump(exclude_unset=True)
    items = payload.pop("items", None)
    if "status" in payload and payload["status"] not in STATUSES:
        payload.pop("status")
    for k, v in payload.items():
        setattr(inv, k, v)

    # Replacing line items wholesale keeps ordering + amounts consistent.
    if items is not None:
        for old in list(inv.items):
            await db.delete(old)
        await db.flush()
        for idx, it in enumerate(items):
            amount = _round(float(it.get("quantity") or 0) * float(it.get("unit_price") or 0))
            db.add(InvoiceItem(
                invoice_id=inv.id, description=it.get("description") or "",
                quantity=it.get("quantity") or 0, unit_price=it.get("unit_price") or 0,
                amount=amount, position=idx,
            ))
        await db.flush()

    inv = await _load(db, workspace_id, invoice_id)
    inv.subtotal, inv.total = _totals(inv.items, float(inv.tax_rate or 0), float(inv.discount or 0))
    if inv.status == "paid" and inv.paid_at is None:
        inv.paid_at = _dt.datetime.now(_dt.timezone.utc)
    await db.flush()
    return _out(inv)


@router.delete("/{invoice_id}", status_code=204)
async def delete_invoice(
    invoice_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    inv = await _load(db, workspace_id, invoice_id)
    await db.delete(inv)


@router.post("/{invoice_id}/send", response_model=InvoiceResponse)
async def send_invoice(
    invoice_id: uuid.UUID, body: SendInvoiceRequest, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> InvoiceResponse:
    """Email the invoice to the client and mark it sent. Delivery uses the same
    Resend pipeline as auth email - it logs instead of sending when
    RESEND_API_KEY isn't configured, so the status change still works in dev."""
    from app.services.auth.email import send_invoice_email

    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    inv = await _load(db, workspace_id, invoice_id)

    to = (body.to or inv.client_email or "").strip()
    if not to:
        raise AppError("Add a client email before sending.", 422)

    send_invoice_email(
        to=to,
        number=inv.number,
        client_name=inv.client_name or "there",
        total=float(inv.total or 0),
        currency=inv.currency,
        due_date=inv.due_date.isoformat() if inv.due_date else None,
        message=body.message,
        from_name=(inv.from_details or {}).get("name") or "FlowAI",
    )

    inv.status = "sent" if inv.status in ("draft", "overdue") else inv.status
    inv.sent_at = _dt.datetime.now(_dt.timezone.utc)
    await db.flush()
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="sent_invoice",
                       summary=f"Sent invoice {inv.number} to {to}", object_type="invoice", object_id=inv.id)
    return _out(await _load(db, workspace_id, invoice_id))


@router.post("/{invoice_id}/duplicate", response_model=InvoiceResponse, status_code=201)
async def duplicate_invoice(
    invoice_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> InvoiceResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    src = await _load(db, workspace_id, invoice_id)
    copy = Invoice(
        workspace_id=workspace_id, created_by=user.id,
        number=await _next_number(db, workspace_id),
        contact_id=src.contact_id, client_name=src.client_name, client_email=src.client_email,
        client_address=src.client_address, status="draft", template=src.template, accent=src.accent,
        currency=src.currency, issue_date=_dt.date.today(), due_date=src.due_date,
        tax_rate=src.tax_rate, discount=src.discount, notes=src.notes, terms=src.terms,
        from_details=dict(src.from_details or {}),
    )
    db.add(copy)
    await db.flush()
    for it in sorted(src.items, key=lambda x: x.position):
        db.add(InvoiceItem(
            invoice_id=copy.id, description=it.description, quantity=it.quantity,
            unit_price=it.unit_price, amount=it.amount, position=it.position,
        ))
    await db.flush()
    copy = await _load(db, workspace_id, copy.id)
    copy.subtotal, copy.total = _totals(copy.items, float(copy.tax_rate or 0), float(copy.discount or 0))
    await db.flush()
    return _out(copy)
