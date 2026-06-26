from __future__ import annotations

import datetime as _dt
import uuid

from fastapi import APIRouter, Query
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select

from app.api.v1.guards import ensure_permission
from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.email import EmailMessage, EmailTemplate
from app.models.user import User
from app.repositories.user import UserRepository
from app.schemas.email import (
    BulkSendRequest,
    EmailStats,
    GmailStatus,
    MessageResponse,
    SendEmailRequest,
    TemplateCreate,
    TemplateResponse,
    TemplateUpdate,
)
from app.services.audit import record_audit
from app.services.auth.tokens import create_oauth_state
from app.services.gmail import GmailClient, GmailError, gmail_authorization_url

router = APIRouter(tags=["email"])

_PERM = "view_email"


# ── Saved templates ─────────────────────────────────────────────────────────

@router.get("/templates", response_model=list[TemplateResponse])
async def list_templates(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[TemplateResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(EmailTemplate).where(EmailTemplate.workspace_id == workspace_id)
        .order_by(EmailTemplate.created_at.desc())
    )).scalars().all()
    return [TemplateResponse.model_validate(r) for r in rows]


@router.post("/templates", response_model=TemplateResponse, status_code=201)
async def create_template(
    body: TemplateCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> TemplateResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    t = EmailTemplate(workspace_id=workspace_id, created_by=user.id, **body.model_dump())
    db.add(t)
    await db.flush()
    await db.refresh(t)
    return TemplateResponse.model_validate(t)


async def _get_template(db, workspace_id: uuid.UUID, template_id: uuid.UUID) -> EmailTemplate:
    t = await db.get(EmailTemplate, template_id)
    if t is None or t.workspace_id != workspace_id:
        raise NotFoundError("Template")
    return t


@router.patch("/templates/{template_id}", response_model=TemplateResponse)
async def update_template(
    template_id: uuid.UUID, body: TemplateUpdate, current_user: CurrentUser, db: DbDep,
    workspace_id: uuid.UUID = Query(...),
) -> TemplateResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    t = await _get_template(db, workspace_id, template_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    await db.flush()
    await db.refresh(t)
    return TemplateResponse.model_validate(t)


@router.delete("/templates/{template_id}", status_code=204)
async def delete_template(
    template_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> None:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    await db.delete(await _get_template(db, workspace_id, template_id))


# ── Sending ─────────────────────────────────────────────────────────────────

async def _gmail_client(db, user: User) -> GmailClient:
    account = await UserRepository(db).get_oauth_account_by_user(user.id, "gmail")
    if account is None:
        raise AppError("Connect Gmail first to send from your own address.", 409)
    return GmailClient(account.access_token, account.refresh_token, account.account_label)


async def _deliver(
    db, workspace_id: uuid.UUID, user: User, r: SendEmailRequest,
    gmail: GmailClient | None = None, from_name: str | None = None,
) -> EmailMessage:
    """Send one email and log it. Delivery failures are recorded on the row
    rather than raised, so a bulk send doesn't abort halfway through."""
    from app.services.auth.email import send_raw_email

    status, error = "sent", None
    try:
        if r.via == "gmail":
            if gmail is None:
                gmail = await _gmail_client(db, user)
            await gmail.send(to=r.to_email, subject=r.subject, html=r.body_html, from_name=from_name)
        else:
            send_raw_email(to=r.to_email, subject=r.subject, html=r.body_html)
    except GmailError as exc:
        status, error = "failed", exc.message[:2000]
    except Exception as exc:  # pragma: no cover - defensive
        status, error = "failed", str(exc)[:2000]

    msg = EmailMessage(
        workspace_id=workspace_id, template_id=r.template_id, contact_id=r.contact_id,
        to_email=r.to_email, to_name=r.to_name, subject=r.subject, body_html=r.body_html,
        design=r.design, status=status, error=error,
        sent_at=_dt.datetime.now(_dt.timezone.utc) if status == "sent" else None,
        sent_by=user.id,
    )
    db.add(msg)
    await db.flush()
    await db.refresh(msg)
    return msg


@router.post("/send", response_model=MessageResponse, status_code=201)
async def send_email(
    body: SendEmailRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> MessageResponse:
    user: User = current_user  # type: ignore[assignment]
    ws = await ensure_permission(db, workspace_id, user, _PERM)
    gmail = await _gmail_client(db, user) if body.via == "gmail" else None
    msg = await _deliver(db, workspace_id, user, body, gmail, getattr(ws, "name", None))
    if gmail and gmail.token_updated:
        acct = await UserRepository(db).get_oauth_account_by_user(user.id, "gmail")
        if acct is not None:
            acct.access_token = gmail.token_updated
    await record_audit(db, workspace_id=workspace_id, actor=user, verb="sent_email",
                       summary=f"Emailed {body.to_email}: {body.subject[:80]}",
                       object_type="email", object_id=msg.id)
    return MessageResponse.model_validate(msg)


@router.post("/send-bulk", response_model=list[MessageResponse], status_code=201)
async def send_bulk(
    body: BulkSendRequest, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[MessageResponse]:
    user: User = current_user  # type: ignore[assignment]
    ws = await ensure_permission(db, workspace_id, user, _PERM)
    needs_gmail = any(r.via == "gmail" for r in body.recipients)
    gmail = await _gmail_client(db, user) if needs_gmail else None
    ws_name = getattr(ws, "name", None)
    out = [await _deliver(db, workspace_id, user, r, gmail, ws_name) for r in body.recipients]
    if gmail and gmail.token_updated:
        acct = await UserRepository(db).get_oauth_account_by_user(user.id, "gmail")
        if acct is not None:
            acct.access_token = gmail.token_updated
    if out:
        await record_audit(db, workspace_id=workspace_id, actor=user, verb="sent_email",
                           summary=f"Emailed {len(out)} recipients", object_type="email")
    return [MessageResponse.model_validate(m) for m in out]


# ── Sent log & stats ────────────────────────────────────────────────────────

@router.get("/messages", response_model=list[MessageResponse])
async def list_messages(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...),
    limit: int = Query(default=100, le=500),
) -> list[MessageResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(EmailMessage).where(EmailMessage.workspace_id == workspace_id)
        .order_by(EmailMessage.created_at.desc()).limit(limit)
    )).scalars().all()
    return [MessageResponse.model_validate(r) for r in rows]


@router.get("/messages/{message_id}/html")
async def message_html(
    message_id: uuid.UUID, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> dict:
    """The exact HTML that was delivered (snapshot), for the log preview."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    m = await db.get(EmailMessage, message_id)
    if m is None or m.workspace_id != workspace_id:
        raise NotFoundError("Message")
    return {"html": m.body_html, "subject": m.subject, "to_email": m.to_email}


@router.get("/stats", response_model=EmailStats)
async def email_stats(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> EmailStats:
    user: User = current_user  # type: ignore[assignment]
    await ensure_permission(db, workspace_id, user, _PERM)
    rows = (await db.execute(
        select(EmailMessage.status, func.count()).where(EmailMessage.workspace_id == workspace_id)
        .group_by(EmailMessage.status)
    )).all()
    by = {s: int(c) for s, c in rows}
    tpl = int((await db.execute(
        select(func.count()).select_from(EmailTemplate).where(EmailTemplate.workspace_id == workspace_id)
    )).scalar_one())
    return EmailStats(
        sent_count=by.get("sent", 0), failed_count=by.get("failed", 0),
        template_count=tpl, configured=bool(settings.resend_api_key),
    )


# ── Gmail connection ────────────────────────────────────────────────────────

@router.get("/gmail/status", response_model=GmailStatus)
async def gmail_status(current_user: CurrentUser, db: DbDep) -> GmailStatus:
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, "gmail")
    return GmailStatus(
        connected=account is not None,
        address=account.account_label if account else None,
        configured=bool(settings.google_client_id),
    )


@router.get("/gmail/connect")
async def gmail_connect(current_user: CurrentUser, next: str = "/") -> RedirectResponse:
    """Start the Gmail consent flow (gmail.send scope - send-only, no inbox read)."""
    if not settings.google_client_id:
        raise AppError("Google OAuth is not configured.", 503)
    user: User = current_user  # type: ignore[assignment]
    safe_next = next if next.startswith("/") else "/"
    state = create_oauth_state("gmail_connect", str(user.id), safe_next)
    return RedirectResponse(url=gmail_authorization_url(state))


@router.delete("/gmail/connection", status_code=204)
async def gmail_disconnect(current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    account = await UserRepository(db).get_oauth_account_by_user(user.id, "gmail")
    if account is not None:
        await db.delete(account)
