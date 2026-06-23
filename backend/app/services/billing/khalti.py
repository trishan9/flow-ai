from __future__ import annotations

import httpx

from app.core.config import settings

from .base import BillingError


def configured() -> bool:
    return bool((settings.khalti_secret_key or "").strip())


def _headers() -> dict:
    if not configured():
        raise BillingError("Khalti is not configured - set KHALTI_SECRET_KEY.", 503)
    return {"Authorization": f"Key {settings.khalti_secret_key.strip()}"}


async def initiate(
    amount: float,
    *,
    purchase_order_id: str,
    purchase_order_name: str,
    return_url: str,
    website_url: str,
    customer: dict,
) -> dict:
    """Create a Khalti e-payment and return its hosted payment_url + pidx."""
    payload = {
        "return_url": return_url,
        "website_url": website_url,
        "amount": int(round(amount * 100)),  # Khalti amounts are in paisa
        "purchase_order_id": purchase_order_id,
        "purchase_order_name": purchase_order_name,
        "customer_info": customer,
    }
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(
                f"{settings.khalti_base_url}/epayment/initiate/",
                json=payload,
                headers=_headers(),
            )
    except httpx.HTTPError as e:
        raise BillingError(f"Khalti initiate failed: {e}")
    if resp.status_code not in (200, 201):
        raise BillingError(f"Khalti initiate failed: {resp.text}")
    data = resp.json()
    return {"kind": "redirect", "url": data["payment_url"], "provider_ref": data["pidx"]}


async def lookup(pidx: str) -> tuple[bool, str | None]:
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(
                f"{settings.khalti_base_url}/epayment/lookup/",
                json={"pidx": pidx},
                headers=_headers(),
            )
    except httpx.HTTPError as e:
        raise BillingError(f"Khalti lookup failed: {e}")
    if resp.status_code != 200:
        return False, None
    data = resp.json()
    return data.get("status") == "Completed", data.get("transaction_id")
