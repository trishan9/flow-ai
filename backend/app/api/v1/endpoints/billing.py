from __future__ import annotations

import datetime as _dt
import uuid

from fastapi import APIRouter, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select

from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.models.user import User
from app.models.workspace import Project
from app.repositories.billing import BillingRepository
from app.repositories.usage import UsageRepository
from app.repositories.workspace import WorkspaceRepository
from app.schemas.billing import (
    BillingOverviewResponse,
    BuyCreditsRequest,
    CancelRequest,
    ChangePlanRequest,
    CheckoutRequest,
    CheckoutResponse,
    CreditPackResponse,
    InvoiceResponse,
    LinkCardResponse,
    LinkedCard,
    MemberUsageResponse,
    OverageRequest,
    PlanResponse,
    UsageResponse,
)
from app.services import limits
from app.services.audit import record_audit
from app.services.billing import esewa, khalti, lemonsqueezy, stripe
from app.services.billing.base import BillingError
from app.services.billing.plans import (
    CREDIT_PACKS,
    PLANS,
    currency_for_provider,
    get_credit_pack,
    get_plan,
)

router = APIRouter(tags=["billing"])


def _available_providers() -> list[str]:
    providers = ["esewa"]  # sandbox works out of the box
    if khalti.configured():
        providers.append("khalti")
    if stripe.configured():
        providers.append("stripe")
    if lemonsqueezy.configured():
        providers.append("lemonsqueezy")
    return providers


def _billing_redirect(workspace_id: uuid.UUID, result: str) -> RedirectResponse:
    # 303 so a POSTed provider callback lands as a GET on the billing page
    # (the default 307 would make the browser re-POST to the frontend).
    return RedirectResponse(
        url=f"{settings.frontend_url}/w/{workspace_id}/billing?billing={result}", status_code=303
    )


async def _projects_used(db, workspace_id: uuid.UUID) -> int:
    return int((await db.execute(
        select(func.count()).select_from(Project).where(Project.workspace_id == workspace_id)
    )).scalar_one())


async def _overview(db, ws, user: User) -> BillingOverviewResponse:
    """Full billing snapshot for a workspace, from the caller's perspective."""
    plan = get_plan(ws.plan) or PLANS["free"]
    creds = await limits.available_credits(db, ws)
    projects_used = await _projects_used(db, ws.id)
    storage_used = await limits.storage_used_bytes(db, ws.id)
    card = limits._billing(ws).get("card")
    return BillingOverviewResponse(
        plan=plan.id,
        plan_name=plan.name,
        seats=plan.seats,
        seats_used=len(ws.members),
        projects=plan.projects,
        projects_used=projects_used,
        storage_mb=plan.storage_mb,
        storage_used_mb=storage_used // (1024 * 1024),
        max_file_mb=plan.max_file_mb,
        credits=plan.credits,
        status="free" if plan.id == "free" else "active",
        available_providers=_available_providers(),
        overage_enabled=limits.overage_enabled(ws),
        pay_as_you_go=limits.pay_as_you_go(ws),
        credits_used=creds["used"],
        overage_credits=max(0, creds["used"] - plan.credits),
        purchased_credits=creds["purchased_credits"],
        credits_available=creds["available"],
        overage_owed=creds["overage_owed"],
        card=LinkedCard(**card) if isinstance(card, dict) else None,
        can_manage=ws.owner_id == user.id,
    )


async def _finalize_paid(db, payment, provider_ref: str | None, *, extra: dict | None = None) -> None:
    """Mark a payment paid and apply its effect: upgrade plan (subscription),
    grant credits (credit_pack), or clear the pay-as-you-go balance (overage)."""
    billing = BillingRepository(db)
    await billing.update_payment(payment, status="paid", provider_ref=provider_ref or payment.provider_ref)
    ws_repo = WorkspaceRepository(db)
    ws = await ws_repo.get_by_id(payment.workspace_id)
    if ws is None:
        return
    actor = await db.get(User, payment.user_id) if payment.user_id else None

    if payment.kind == "credit_pack":
        await limits.grant_credits(db, ws, payment.credits)
        await record_audit(
            db, workspace_id=ws.id, actor=actor, verb="purchased_credits",
            summary=f"Purchased {payment.credits:,} AI credits via {payment.provider}",
            meta={"credits": payment.credits, "provider": payment.provider},
        )
        return

    if payment.kind == "overage":
        await limits.update_billing(db, ws, overage_owed=0)
        await record_audit(
            db, workspace_id=ws.id, actor=actor, verb="settled_overage",
            summary=f"Settled {payment.credits:,} pay-as-you-go credits via {payment.provider}",
            meta={"credits": payment.credits, "provider": payment.provider},
        )
        return

    # subscription
    await ws_repo.update_workspace(ws, plan=payment.plan)
    if extra:
        await limits.update_billing(db, ws, **extra)
    plan_obj = get_plan(payment.plan)
    await record_audit(
        db, workspace_id=ws.id, actor=actor, verb="upgraded_plan",
        summary=f"Upgraded to the {plan_obj.name if plan_obj else payment.plan} plan via {payment.provider}",
        meta={"plan": payment.plan, "provider": payment.provider},
    )


# ── Catalog & overview ──────────────────────────────────────────────────────

@router.get("/plans", response_model=list[PlanResponse])
async def list_plans() -> list[PlanResponse]:
    return [PlanResponse(**vars(p)) for p in PLANS.values()]


@router.get("/credit-packs", response_model=list[CreditPackResponse])
async def list_credit_packs() -> list[CreditPackResponse]:
    return [CreditPackResponse(**vars(p)) for p in CREDIT_PACKS.values()]


async def _member_or_403(db, workspace_id: uuid.UUID, user: User):
    repo = WorkspaceRepository(db)
    ws = await repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    if await repo.get_member(workspace_id, user.id) is None:
        raise ForbiddenError("You are not a member of this workspace")
    return repo, ws


@router.get("/overview", response_model=BillingOverviewResponse)
async def billing_overview(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> BillingOverviewResponse:
    user: User = current_user  # type: ignore[assignment]
    _, ws = await _member_or_403(db, workspace_id, user)
    return await _overview(db, ws, user)


@router.get("/usage", response_model=UsageResponse)
async def billing_usage(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> UsageResponse:
    user: User = current_user  # type: ignore[assignment]
    _, ws = await _member_or_403(db, workspace_id, user)

    plan = get_plan(ws.plan) or PLANS["free"]
    now = _dt.datetime.now(_dt.timezone.utc)
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    summary = await UsageRepository(db).summary(workspace_id, period_start)
    creds = await limits.available_credits(db, ws)
    return UsageResponse(
        total=summary["total"], limit=plan.credits,
        by_feature=summary["by_feature"], period_start=period_start,
        overage_enabled=limits.overage_enabled(ws),
        overage_credits=max(0, summary["total"] - plan.credits),
        purchased_credits=creds["purchased_credits"],
        credits_available=creds["available"],
    )


@router.get("/members-usage", response_model=list[MemberUsageResponse])
async def members_usage(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[MemberUsageResponse]:
    """Per-member AI usage this period (credits / requests / tokens)."""
    user: User = current_user  # type: ignore[assignment]
    await _member_or_403(db, workspace_id, user)
    now = _dt.datetime.now(_dt.timezone.utc)
    period_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    analytics = await UsageRepository(db).analytics(workspace_id, period_start)
    out: list[MemberUsageResponse] = []
    for row in analytics.get("by_user", []):
        if not row.get("user_id"):
            continue
        out.append(MemberUsageResponse(
            user_id=uuid.UUID(row["user_id"]), credits=row["credits"],
            requests=row["requests"], tokens=row["tokens"],
        ))
    return out


@router.get("/invoices", response_model=list[InvoiceResponse])
async def list_invoices(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[InvoiceResponse]:
    user: User = current_user  # type: ignore[assignment]
    await _member_or_403(db, workspace_id, user)
    billing = BillingRepository(db)
    payments = await billing.list_for_workspace(workspace_id)
    return [InvoiceResponse.model_validate(p) for p in payments]


# ── Ownership gate: only the workspace creator/owner manages billing ─────────

async def _billing_owner(db, workspace_id: uuid.UUID, user: User):
    ws_repo = WorkspaceRepository(db)
    ws = await ws_repo.get_by_id(workspace_id)
    if ws is None:
        raise NotFoundError("Workspace")
    if ws.owner_id != user.id:
        raise ForbiddenError("Only the workspace owner can manage billing")
    return ws_repo, ws


_PLAN_RANK = {"free": 0, "pro": 1, "business": 2}


@router.post("/change-plan", response_model=BillingOverviewResponse)
async def change_plan(body: ChangePlanRequest, current_user: CurrentUser, db: DbDep) -> BillingOverviewResponse:
    """Downgrade a subscription (immediate, no payment). Use /cancel for → free
    and /checkout to upgrade."""
    user: User = current_user  # type: ignore[assignment]
    target = get_plan(body.plan)
    if target is None:
        raise AppError("Unknown plan.", 422)
    ws_repo, ws = await _billing_owner(db, body.workspace_id, user)
    current = get_plan(ws.plan) or PLANS["free"]

    if _PLAN_RANK.get(target.id, 0) > _PLAN_RANK.get(current.id, 0):
        raise AppError("Use checkout to upgrade to a higher plan.", 422)
    if target.id == current.id:
        raise AppError(f"You're already on the {current.name} plan.", 422)

    await _guard_downgrade(db, ws, target)
    ws = await ws_repo.update_workspace(ws, plan=target.id)
    await record_audit(db, workspace_id=ws.id, actor=user, verb="downgraded_plan",
                       summary=f"Downgraded from {current.name} to {target.name}",
                       object_type="workspace", object_id=ws.id)
    return await _overview(db, ws, user)


async def _guard_downgrade(db, ws, target) -> None:
    """A downgrade can't leave the workspace over the new plan's hard limits."""
    seats_used = len(ws.members)
    if seats_used > target.seats:
        raise AppError(
            f"Remove {seats_used - target.seats} member(s) before downgrading - "
            f"the {target.name} plan allows {target.seats} seats.", 409,
        )
    proj_used = await _projects_used(db, ws.id)
    if proj_used > target.projects:
        raise AppError(
            f"Delete {proj_used - target.projects} project(s) before downgrading - "
            f"the {target.name} plan allows {target.projects} projects.", 409,
        )


@router.post("/cancel", response_model=BillingOverviewResponse)
async def cancel_subscription(body: CancelRequest, current_user: CurrentUser, db: DbDep) -> BillingOverviewResponse:
    """Cancel the paid subscription: end the Stripe subscription (if any) and
    drop to Free immediately. The linked card stays on file for pay-as-you-go
    unless separately unlinked."""
    user: User = current_user  # type: ignore[assignment]
    ws_repo, ws = await _billing_owner(db, body.workspace_id, user)
    current = get_plan(ws.plan) or PLANS["free"]
    if current.id == "free":
        raise AppError("You're already on the Free plan.", 422)

    free = PLANS["free"]
    await _guard_downgrade(db, ws, free)

    sub_id = limits._billing(ws).get("stripe_subscription_id")
    if sub_id:
        await stripe.cancel_subscription(str(sub_id))
    ws = await ws_repo.update_workspace(ws, plan="free")
    await limits.update_billing(db, ws, stripe_subscription_id=None)
    await record_audit(db, workspace_id=ws.id, actor=user, verb="canceled_subscription",
                       summary=f"Canceled the {current.name} subscription (now on Free)",
                       object_type="workspace", object_id=ws.id)
    return await _overview(db, ws, user)


@router.patch("/overage", response_model=BillingOverviewResponse)
async def set_overage(body: OverageRequest, current_user: CurrentUser, db: DbDep) -> BillingOverviewResponse:
    """Turn pay-as-you-go on/off. Enabling requires a linked card so overage can
    actually be billed."""
    user: User = current_user  # type: ignore[assignment]
    ws_repo, ws = await _billing_owner(db, body.workspace_id, user)
    if body.enabled and not limits.card_linked(ws):
        raise AppError("Link a card before enabling pay-as-you-go.", 409)
    ws = await limits.update_billing(db, ws, overage_enabled=body.enabled)
    await record_audit(db, workspace_id=ws.id, actor=user, verb="updated_settings",
                       summary=f"{'Enabled' if body.enabled else 'Disabled'} pay-as-you-go",
                       object_type="workspace", object_id=ws.id)
    return await _overview(db, ws, user)


# ── Card linking (Stripe setup) ─────────────────────────────────────────────

@router.post("/link-card", response_model=LinkCardResponse)
async def link_card(body: CancelRequest, current_user: CurrentUser, db: DbDep) -> LinkCardResponse:
    """Start Stripe's hosted setup flow to save a card for pay-as-you-go."""
    user: User = current_user  # type: ignore[assignment]
    _, ws = await _billing_owner(db, body.workspace_id, user)
    if not stripe.configured():
        raise AppError("Card linking needs Stripe - set STRIPE_SECRET_KEY.", 503)
    api = settings.api_base_url
    customer_id = limits._billing(ws).get("stripe_customer_id")
    try:
        action = await stripe.create_setup_session(
            success_url=f"{api}/api/v1/billing/stripe/setup-callback?workspace_id={ws.id}&session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{settings.frontend_url}/w/{ws.id}/billing?billing=canceled&tab=payment",
            customer_email=user.email,
            customer_id=str(customer_id) if customer_id else None,
        )
    except BillingError as e:
        raise AppError(e.message, e.status)
    return LinkCardResponse(url=action["url"])


@router.post("/unlink-card", response_model=BillingOverviewResponse)
async def unlink_card(body: CancelRequest, current_user: CurrentUser, db: DbDep) -> BillingOverviewResponse:
    """Detach the saved card and turn off pay-as-you-go."""
    user: User = current_user  # type: ignore[assignment]
    _, ws = await _billing_owner(db, body.workspace_id, user)
    pm = limits._billing(ws).get("payment_method")
    if pm:
        await stripe.detach_payment_method(str(pm))
    ws = await limits.update_billing(db, ws, card=None, payment_method=None, overage_enabled=False)
    await record_audit(db, workspace_id=ws.id, actor=user, verb="updated_settings",
                       summary="Unlinked the saved card", object_type="workspace", object_id=ws.id)
    return await _overview(db, ws, user)


@router.get("/stripe/setup-callback")
async def stripe_setup_callback(
    db: DbDep, workspace_id: uuid.UUID = Query(...), session_id: str = Query(...)
) -> RedirectResponse:
    ws_repo = WorkspaceRepository(db)
    ws = await ws_repo.get_by_id(workspace_id)
    if ws is None:
        return RedirectResponse(url=f"{settings.frontend_url}/")
    try:
        info = await stripe.retrieve_setup(session_id)
    except BillingError:
        return RedirectResponse(url=f"{settings.frontend_url}/w/{workspace_id}/billing?billing=failed&tab=payment")
    await limits.update_billing(
        db, ws,
        stripe_customer_id=info["customer_id"],
        payment_method=info["payment_method"],
        card={"brand": info["brand"], "last4": info["last4"], "exp": info["exp"]},
    )
    return RedirectResponse(url=f"{settings.frontend_url}/w/{workspace_id}/billing?billing=card_linked&tab=payment")


# ── Settle pay-as-you-go overage ────────────────────────────────────────────

@router.post("/settle", response_model=BillingOverviewResponse)
async def settle_overage(body: CancelRequest, current_user: CurrentUser, db: DbDep) -> BillingOverviewResponse:
    """Charge the linked card for accumulated pay-as-you-go overage."""
    from app.services.billing.plans import overage_rate_per_1k

    user: User = current_user  # type: ignore[assignment]
    _, ws = await _billing_owner(db, body.workspace_id, user)
    owed = limits.overage_owed(ws)
    if owed <= 0:
        raise AppError("No pay-as-you-go balance to settle.", 422)
    billing_info = limits._billing(ws)
    customer_id = billing_info.get("stripe_customer_id")
    pm = billing_info.get("payment_method")
    if not (customer_id and pm):
        raise AppError("No linked card to charge. Link a card first.", 409)

    amount = round(owed / 1000 * overage_rate_per_1k("USD"), 2)
    try:
        ok, ref = await stripe.charge_off_session(
            amount, customer_id=str(customer_id), payment_method=str(pm),
            description=f"FlowAI pay-as-you-go: {owed:,} credits",
        )
    except BillingError as e:
        raise AppError(e.message, e.status)
    if not ok:
        raise AppError("The card could not be charged. Update your card and retry.", 402)

    tx = uuid.uuid4().hex
    payment = await BillingRepository(db).create_payment(
        workspace_id=ws.id, user_id=user.id, provider="stripe", kind="overage",
        plan=ws.plan, credits=owed, amount=amount, currency="USD", transaction_uuid=tx,
    )
    await _finalize_paid(db, payment, ref)
    ws = await ws_repo_reload(db, ws.id)
    return await _overview(db, ws, user)


async def ws_repo_reload(db, workspace_id: uuid.UUID):
    return await WorkspaceRepository(db).get_by_id(workspace_id)


# ── Checkout (subscription upgrade) ─────────────────────────────────────────

@router.post("/checkout", response_model=CheckoutResponse)
async def checkout(body: CheckoutRequest, current_user: CurrentUser, db: DbDep) -> CheckoutResponse:
    user: User = current_user  # type: ignore[assignment]

    plan = get_plan(body.plan)
    if plan is None or plan.id == "free":
        raise AppError("Choose a paid plan to continue.", 422)
    currency = currency_for_provider(body.provider)
    if currency is None:
        raise AppError("Unknown payment provider.", 422)

    _, ws = await _billing_owner(db, body.workspace_id, user)

    amount = plan.amount_for(currency)
    transaction_uuid = uuid.uuid4().hex
    billing = BillingRepository(db)
    payment = await billing.create_payment(
        workspace_id=ws.id, user_id=user.id, provider=body.provider, kind="subscription",
        plan=plan.id, credits=0, amount=amount, currency=currency, transaction_uuid=transaction_uuid,
    )
    return await _dispatch_checkout(
        db, billing, payment, ws, user, body.provider,
        amount=amount, label=f"FlowAI {plan.name}", plan_name=plan.name, transaction_uuid=transaction_uuid,
    )


@router.post("/buy-credits", response_model=CheckoutResponse)
async def buy_credits(body: BuyCreditsRequest, current_user: CurrentUser, db: DbDep) -> CheckoutResponse:
    user: User = current_user  # type: ignore[assignment]
    pack = get_credit_pack(body.pack)
    if pack is None:
        raise AppError("Unknown credit pack.", 422)
    currency = currency_for_provider(body.provider)
    if currency is None:
        raise AppError("Unknown payment provider.", 422)

    _, ws = await _billing_owner(db, body.workspace_id, user)
    amount = pack.amount_for(currency)
    transaction_uuid = uuid.uuid4().hex
    billing = BillingRepository(db)
    payment = await billing.create_payment(
        workspace_id=ws.id, user_id=user.id, provider=body.provider, kind="credit_pack",
        plan=ws.plan, credits=pack.credits, amount=amount, currency=currency,
        transaction_uuid=transaction_uuid,
    )
    return await _dispatch_checkout(
        db, billing, payment, ws, user, body.provider,
        amount=amount, label=f"FlowAI {pack.credits:,} credits", plan_name="credits",
        transaction_uuid=transaction_uuid, one_off=True,
    )


async def _dispatch_checkout(
    db, billing, payment, ws, user, provider, *, amount, label, plan_name, transaction_uuid, one_off=False,
) -> CheckoutResponse:
    """Hand the pending payment to the chosen provider's hosted flow."""
    api = settings.api_base_url
    customer_id = limits._billing(ws).get("stripe_customer_id")
    try:
        if provider == "esewa":
            action = esewa.initiate(
                amount=amount,
                transaction_uuid=transaction_uuid,
                success_url=f"{api}/api/v1/billing/esewa/callback",
                failure_url=f"{api}/api/v1/billing/esewa/callback?status=failed&payment_id={payment.id}",
            )
            return CheckoutResponse(payment_id=payment.id, kind="form", action_url=action["action_url"], fields=action["fields"])

        if provider == "khalti":
            action = await khalti.initiate(
                amount=amount, purchase_order_id=transaction_uuid, purchase_order_name=label,
                return_url=f"{api}/api/v1/billing/khalti/callback?payment_id={payment.id}",
                website_url=settings.frontend_url,
                customer={"name": user.name or "FlowAI user", "email": user.email},
            )
            await billing.update_payment(payment, provider_ref=action["provider_ref"])
            return CheckoutResponse(payment_id=payment.id, kind="redirect", url=action["url"])

        if provider == "stripe":
            success = f"{api}/api/v1/billing/stripe/callback?payment_id={payment.id}&session_id={{CHECKOUT_SESSION_ID}}"
            cancel = f"{settings.frontend_url}/w/{ws.id}/billing?billing=canceled"
            if one_off:
                action = await stripe.create_payment_session(
                    amount, label=label, success_url=success, cancel_url=cancel,
                    customer_email=user.email, customer_id=str(customer_id) if customer_id else None,
                    client_reference_id=transaction_uuid,
                )
            else:
                action = await stripe.create_checkout_session(
                    amount, plan_name=plan_name, success_url=success, cancel_url=cancel,
                    customer_email=user.email, client_reference_id=transaction_uuid,
                )
            await billing.update_payment(payment, provider_ref=action["provider_ref"])
            return CheckoutResponse(payment_id=payment.id, kind="redirect", url=action["url"])

        # lemonsqueezy (subscriptions only)
        action = await lemonsqueezy.create_checkout(
            plan_id=payment.plan, email=user.email,
            redirect_url=f"{settings.frontend_url}/w/{ws.id}/billing?billing=processing",
            custom={"payment_id": str(payment.id)},
        )
        await billing.update_payment(payment, provider_ref=action["provider_ref"])
        return CheckoutResponse(payment_id=payment.id, kind="redirect", url=action["url"])

    except BillingError as e:
        await billing.update_payment(payment, status="failed")
        raise AppError(e.message, e.status)


# ── Provider callbacks (no auth - verified against the provider) ─────────────

@router.get("/esewa/callback")
async def esewa_callback_get(request: Request, db: DbDep) -> RedirectResponse:
    return await _handle_esewa_callback(request, db)


@router.post("/esewa/callback")
async def esewa_callback_post(request: Request, db: DbDep) -> RedirectResponse:
    """eSewa v2 may deliver the result as a form POST rather than a GET redirect.
    Accepting both is what makes the sandbox round-trip complete reliably."""
    return await _handle_esewa_callback(request, db)


async def _handle_esewa_callback(request: Request, db: DbDep) -> RedirectResponse:
    billing = BillingRepository(db)
    payment = None

    # `data` (base64 JSON) may arrive on the query string or in a POSTed form.
    data = request.query_params.get("data")
    form_status = None
    if request.method == "POST":
        try:
            form = await request.form()
        except Exception:
            form = {}
        data = data or (form.get("data") if hasattr(form, "get") else None)
        form_status = form.get("status") if hasattr(form, "get") else None

    if data:
        decoded = esewa.decode_callback_data(str(data))
        if decoded and decoded.get("transaction_uuid"):
            payment = await billing.get_by_transaction_uuid(decoded["transaction_uuid"])
    if payment is None:
        pid = request.query_params.get("payment_id")
        if pid:
            try:
                payment = await billing.get_by_id(uuid.UUID(pid))
            except ValueError:
                payment = None
    if payment is None:
        return RedirectResponse(url=f"{settings.frontend_url}/", status_code=303)

    if request.query_params.get("status") == "failed" or form_status == "failed":
        await billing.update_payment(payment, status="failed")
        return _billing_redirect(payment.workspace_id, "failed")

    try:
        paid, ref = await esewa.verify(payment.transaction_uuid, float(payment.amount))
    except BillingError:
        paid, ref = False, None
    if paid:
        await _finalize_paid(db, payment, ref)
        return _billing_redirect(payment.workspace_id, "success")
    await billing.update_payment(payment, status="failed")
    return _billing_redirect(payment.workspace_id, "failed")


@router.get("/khalti/callback")
async def khalti_callback(request: Request, db: DbDep, payment_id: uuid.UUID = Query(...)) -> RedirectResponse:
    billing = BillingRepository(db)
    payment = await billing.get_by_id(payment_id)
    if payment is None:
        return RedirectResponse(url=f"{settings.frontend_url}/")

    pidx = request.query_params.get("pidx") or payment.provider_ref
    if not pidx:
        await billing.update_payment(payment, status="failed")
        return _billing_redirect(payment.workspace_id, "failed")
    try:
        paid, txn = await khalti.lookup(pidx)
    except BillingError:
        paid, txn = False, None
    if paid:
        await _finalize_paid(db, payment, txn)
        return _billing_redirect(payment.workspace_id, "success")
    await billing.update_payment(payment, status="failed")
    return _billing_redirect(payment.workspace_id, "failed")


@router.get("/stripe/callback")
async def stripe_callback(
    db: DbDep, payment_id: uuid.UUID = Query(...), session_id: str = Query(...)
) -> RedirectResponse:
    billing = BillingRepository(db)
    payment = await billing.get_by_id(payment_id)
    if payment is None:
        return RedirectResponse(url=f"{settings.frontend_url}/")
    try:
        paid, session = await stripe.retrieve_session(session_id)
    except BillingError:
        paid, session = False, {}
    if paid:
        extra = None
        if payment.kind == "subscription":
            extra = {
                "stripe_customer_id": session.get("customer"),
                "stripe_subscription_id": session.get("subscription"),
            }
        await _finalize_paid(db, payment, session_id, extra=extra)
        return _billing_redirect(payment.workspace_id, "success")
    await billing.update_payment(payment, status="failed")
    return _billing_redirect(payment.workspace_id, "failed")


@router.post("/lemonsqueezy/webhook")
async def lemonsqueezy_webhook(request: Request, db: DbDep) -> dict:
    raw = await request.body()
    signature = request.headers.get("X-Signature")
    if not lemonsqueezy.verify_webhook(raw, signature):
        raise AppError("Invalid webhook signature.", 401)

    import json

    try:
        event = json.loads(raw)
    except ValueError:
        raise AppError("Invalid payload.", 400)

    custom = (event.get("meta") or {}).get("custom_data") or {}
    payment_id = custom.get("payment_id")
    attrs = (event.get("data") or {}).get("attributes") or {}
    status = attrs.get("status")

    if not payment_id:
        return {"ok": True}

    billing = BillingRepository(db)
    try:
        payment = await billing.get_by_id(uuid.UUID(payment_id))
    except ValueError:
        payment = None
    if payment is None:
        return {"ok": True}

    if status == "paid":
        await _finalize_paid(db, payment, str((event.get("data") or {}).get("id")))
    else:
        await billing.update_payment(payment, status="failed")
    return {"ok": True}
