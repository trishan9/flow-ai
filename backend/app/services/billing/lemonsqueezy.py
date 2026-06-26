from __future__ import annotations

import hashlib
import hmac

import httpx

from app.core.config import settings

from .base import BillingError

LS_API = "https://api.lemonsqueezy.com/v1"

# Per-plan Lemon Squeezy variant ids (created in the LS dashboard).
_VARIANTS = {
    "pro": lambda: settings.lemonsqueezy_variant_pro,
    "business": lambda: settings.lemonsqueezy_variant_business,
}


def variant_for(plan_id: str) -> str | None:
    getter = _VARIANTS.get(plan_id)
    return getter() if getter else None


def configured() -> bool:
    return bool(settings.lemonsqueezy_api_key and settings.lemonsqueezy_store_id)


async def create_checkout(
    *,
    plan_id: str,
    email: str,
    redirect_url: str,
    custom: dict,
) -> dict:
    if not configured():
        raise BillingError("Lemon Squeezy is not configured.", 503)
    variant_id = variant_for(plan_id)
    if not variant_id:
        raise BillingError(f"No Lemon Squeezy variant configured for the {plan_id} plan.", 503)

    payload = {
        "data": {
            "type": "checkouts",
            "attributes": {
                "checkout_data": {
                    "email": email,
                    # LS echoes custom data back on the order webhook as meta.custom_data.
                    "custom": {k: str(v) for k, v in custom.items()},
                },
                "product_options": {"redirect_url": redirect_url},
            },
            "relationships": {
                "store": {"data": {"type": "stores", "id": str(settings.lemonsqueezy_store_id)}},
                "variant": {"data": {"type": "variants", "id": str(variant_id)}},
            },
        }
    }
    headers = {
        "Authorization": f"Bearer {settings.lemonsqueezy_api_key}",
        "Accept": "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json",
    }
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(f"{LS_API}/checkouts", json=payload, headers=headers)
    except httpx.HTTPError as e:
        raise BillingError(f"Lemon Squeezy checkout failed: {e}")
    if resp.status_code not in (200, 201):
        raise BillingError(f"Lemon Squeezy error: {resp.text}")
    body = resp.json()
    url = body.get("data", {}).get("attributes", {}).get("url")
    ref = body.get("data", {}).get("id")
    if not url:
        raise BillingError("Lemon Squeezy did not return a checkout URL.")
    return {"kind": "redirect", "url": url, "provider_ref": ref}


def verify_webhook(raw_body: bytes, signature: str | None) -> bool:
    """LS signs each webhook with HMAC-SHA256 (hex) of the raw body."""
    secret = settings.lemonsqueezy_webhook_secret
    if not secret or not signature:
        return False
    digest = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature)
