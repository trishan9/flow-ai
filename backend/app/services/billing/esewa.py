from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re

import httpx

from app.core.config import settings

from .base import BillingError

# eSewa signs exactly these fields, in this order. The `signed_field_names` form
# value, the signature message and the posted form values must all agree - any
# drift returns "ES104 Invalid payload signature".
SIGNED_FIELDS = ("total_amount", "transaction_uuid", "product_code")


def _secret() -> str:
    # A trailing newline/space picked up from .env silently breaks the HMAC.
    return (settings.esewa_secret_key or "").strip()


def sign(values: dict[str, str]) -> str:
    """HMAC-SHA256(base64) over `field=value` pairs joined by commas, in
    SIGNED_FIELDS order - built from the same dict that is posted, so the signed
    message can never disagree with the form."""
    message = ",".join(f"{f}={values[f]}" for f in SIGNED_FIELDS)
    digest = hmac.new(_secret().encode(), message.encode(), hashlib.sha256).digest()
    return base64.b64encode(digest).decode()


def _fmt_amount(amount: float) -> str:
    """eSewa compares the signed amount byte-for-byte with the posted one, so
    emit a bare integer string (no separators, no trailing .0)."""
    return str(int(round(float(amount))))


def safe_transaction_uuid(value: str) -> str:
    """ePay-v2 allows alphanumerics and hyphens only in transaction_uuid -
    anything else is rejected. uuid4().hex already satisfies this; this guards
    callers that pass something else."""
    cleaned = re.sub(r"[^A-Za-z0-9-]", "-", value)[:60]
    return cleaned or "tx"


def initiate(amount: float, transaction_uuid: str, success_url: str, failure_url: str) -> dict:
    """Build the signed form payload the browser auto-submits to eSewa's hosted
    payment page. eSewa never returns card/wallet data to us."""
    total_amount = _fmt_amount(amount)
    transaction_uuid = safe_transaction_uuid(transaction_uuid)
    fields = {
        "amount": total_amount,
        "tax_amount": "0",
        "total_amount": total_amount,
        "transaction_uuid": transaction_uuid,
        "product_code": settings.esewa_product_code.strip(),
        "product_service_charge": "0",
        "product_delivery_charge": "0",
        "success_url": success_url,
        "failure_url": failure_url,
        "signed_field_names": ",".join(SIGNED_FIELDS),
    }
    fields["signature"] = sign(fields)
    return {"kind": "form", "action_url": settings.esewa_form_url, "fields": fields}


def decode_callback_data(data: str) -> dict | None:
    """eSewa appends a base64-encoded JSON `data` param to the success URL."""
    try:
        return json.loads(base64.b64decode(data).decode())
    except Exception:
        return None


async def verify(transaction_uuid: str, total_amount: float) -> tuple[bool, str | None]:
    """Server-to-server status check - the authoritative confirmation."""
    params = {
        "product_code": settings.esewa_product_code.strip(),
        "total_amount": _fmt_amount(total_amount),
        "transaction_uuid": transaction_uuid,
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(settings.esewa_status_url, params=params)
    except httpx.HTTPError as e:
        raise BillingError(f"eSewa status check failed: {e}")
    if resp.status_code != 200:
        return False, None
    data = resp.json()
    ref = data.get("ref_id")
    return data.get("status") == "COMPLETE", str(ref) if ref else None
