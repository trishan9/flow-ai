from __future__ import annotations

import httpx

from app.core.config import settings

from .base import BillingError

STRIPE_API = "https://api.stripe.com/v1"


def configured() -> bool:
    return bool(settings.stripe_secret_key)


def _auth() -> tuple[str, str]:
    if not settings.stripe_secret_key:
        raise BillingError("Stripe is not configured - set STRIPE_SECRET_KEY.", 503)
    return (settings.stripe_secret_key, "")


async def _request(method: str, path: str, *, data: dict | None = None) -> dict:
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.request(method, f"{STRIPE_API}{path}", data=data, auth=_auth())
    except httpx.HTTPError as e:
        raise BillingError(f"Stripe request failed: {e}")
    if resp.status_code not in (200, 201):
        # Surface Stripe's own error message when present.
        try:
            msg = resp.json().get("error", {}).get("message") or resp.text
        except ValueError:
            msg = resp.text
        raise BillingError(f"Stripe error: {msg}")
    return resp.json()


# ── Subscription checkout (plan upgrade) ────────────────────────────────────

async def create_checkout_session(
    amount_usd: float,
    *,
    plan_name: str,
    success_url: str,
    cancel_url: str,
    customer_email: str | None,
    client_reference_id: str,
) -> dict:
    """Hosted subscription Checkout. Inline price_data avoids pre-created Prices.
    The session (retrieved on the callback) carries the customer + subscription
    ids we store for later cancel/charge."""
    data = {
        "mode": "subscription",
        "success_url": success_url,
        "cancel_url": cancel_url,
        "client_reference_id": client_reference_id,
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": "usd",
        "line_items[0][price_data][unit_amount]": str(int(round(amount_usd * 100))),
        "line_items[0][price_data][recurring][interval]": "month",
        "line_items[0][price_data][product_data][name]": f"FlowAI {plan_name}",
    }
    if customer_email:
        data["customer_email"] = customer_email
    body = await _request("POST", "/checkout/sessions", data=data)
    return {"kind": "redirect", "url": body["url"], "provider_ref": body["id"]}


# ── One-off payment (credit pack / overage settle when interactive) ─────────

async def create_payment_session(
    amount_usd: float,
    *,
    label: str,
    success_url: str,
    cancel_url: str,
    customer_email: str | None,
    customer_id: str | None,
    client_reference_id: str,
) -> dict:
    data = {
        "mode": "payment",
        "success_url": success_url,
        "cancel_url": cancel_url,
        "client_reference_id": client_reference_id,
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": "usd",
        "line_items[0][price_data][unit_amount]": str(int(round(amount_usd * 100))),
        "line_items[0][price_data][product_data][name]": label,
    }
    if customer_id:
        data["customer"] = customer_id
    elif customer_email:
        data["customer_email"] = customer_email
    body = await _request("POST", "/checkout/sessions", data=data)
    return {"kind": "redirect", "url": body["url"], "provider_ref": body["id"]}


# ── Card linking (setup mode) for pay-as-you-go ─────────────────────────────

async def create_setup_session(
    *, success_url: str, cancel_url: str, customer_email: str | None, customer_id: str | None
) -> dict:
    """Checkout in setup mode saves a card without charging. Stripe creates a
    Customer if one isn't supplied; we read both back on the callback."""
    data = {
        "mode": "setup",
        "success_url": success_url,
        "cancel_url": cancel_url,
        # Stripe requires `currency` in setup mode whenever an existing customer
        # isn't supplied - omitting it fails with "Missing required param: currency".
        "currency": "usd",
    }
    if customer_id:
        data["customer"] = customer_id
    elif customer_email:
        data["customer_email"] = customer_email
    body = await _request("POST", "/checkout/sessions", data=data)
    return {"kind": "redirect", "url": body["url"], "provider_ref": body["id"]}


# ── Session / intent retrieval ──────────────────────────────────────────────

async def retrieve_session(session_id: str) -> tuple[bool, dict]:
    """Returns (paid, session). For subscription/payment sessions."""
    body = await _request("GET", f"/checkout/sessions/{session_id}")
    return body.get("payment_status") == "paid", body


async def retrieve_setup(session_id: str) -> dict:
    """Resolve a completed setup session into stored card details.
    Returns {customer_id, payment_method, brand, last4, exp}."""
    session = await _request("GET", f"/checkout/sessions/{session_id}")
    setup_intent_id = session.get("setup_intent")
    customer_id = session.get("customer")
    if not setup_intent_id:
        raise BillingError("Card was not saved - no setup intent on the session.")
    si = await _request("GET", f"/setup_intents/{setup_intent_id}")
    pm_id = si.get("payment_method")
    customer_id = customer_id or si.get("customer")
    if not pm_id:
        raise BillingError("No payment method was saved.")
    pm = await _request("GET", f"/payment_methods/{pm_id}")
    card = pm.get("card") or {}
    return {
        "customer_id": customer_id,
        "payment_method": pm_id,
        "brand": card.get("brand", "card"),
        "last4": card.get("last4", "••••"),
        "exp": f"{card.get('exp_month', ''):0>2}/{str(card.get('exp_year', ''))[-2:]}"
        if card.get("exp_month") else "",
    }


# ── Off-session charge (settle pay-as-you-go overage) ───────────────────────

async def charge_off_session(
    amount_usd: float, *, customer_id: str, payment_method: str, description: str
) -> tuple[bool, str | None]:
    data = {
        "amount": str(int(round(amount_usd * 100))),
        "currency": "usd",
        "customer": customer_id,
        "payment_method": payment_method,
        "off_session": "true",
        "confirm": "true",
        "description": description,
    }
    body = await _request("POST", "/payment_intents", data=data)
    return body.get("status") == "succeeded", body.get("id")


# ── Lifecycle: cancel subscription / detach card ────────────────────────────

async def cancel_subscription(subscription_id: str) -> None:
    if not subscription_id:
        return
    try:
        await _request("DELETE", f"/subscriptions/{subscription_id}")
    except BillingError:
        # Already canceled / unknown - cancelling should be idempotent.
        pass


async def detach_payment_method(payment_method: str) -> None:
    if not payment_method:
        return
    try:
        await _request("POST", f"/payment_methods/{payment_method}/detach")
    except BillingError:
        pass
