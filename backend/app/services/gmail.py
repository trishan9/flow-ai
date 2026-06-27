from __future__ import annotations

"""Gmail send integration.

Same Google OAuth app as sign-in/Drive/Calendar, but its own connect flow
requesting the gmail.send scope with offline access, stored under the "gmail"
provider. Connecting lets a workspace send from their OWN address (better
deliverability and replies land in their inbox) instead of the shared Resend
sender.

Scope note: gmail.send is send-only - it cannot read the user's mailbox.
"""

import base64
from email.message import EmailMessage
from urllib.parse import urlencode

import httpx

from app.core.config import settings
from app.services.auth.oauth import GOOGLE_AUTH_URL, GOOGLE_TOKEN_URL, _google_redirect_uri

GMAIL_API = "https://gmail.googleapis.com/gmail/v1"
GMAIL_SCOPE = "openid email https://www.googleapis.com/auth/gmail.send"
PROVIDER = "gmail"


class GmailError(Exception):
    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


def gmail_authorization_url(state: str) -> str:
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": _google_redirect_uri(),
        "response_type": "code",
        "scope": GMAIL_SCOPE,
        "state": state,
        "access_type": "offline",
        "prompt": "consent",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_gmail_code(code: str) -> dict:
    async with httpx.AsyncClient(timeout=20) as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "code": code,
                "grant_type": "authorization_code",
                "redirect_uri": _google_redirect_uri(),
            },
            headers={"Accept": "application/json"},
        )
        if token_resp.status_code >= 400:
            raise GmailError("Google rejected the Gmail connection.", status=400)
        token_data = token_resp.json()

        info = await client.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {token_data['access_token']}"},
        )
        profile = info.json() if info.status_code < 400 else {}

    return {
        "provider_user_id": str(profile.get("id") or profile.get("email") or "google"),
        "email": profile.get("email"),
        "access_token": token_data.get("access_token"),
        "refresh_token": token_data.get("refresh_token"),
    }


async def _refresh_access_token(refresh_token: str) -> str:
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
            headers={"Accept": "application/json"},
        )
    if resp.status_code >= 400:
        raise GmailError("Gmail access expired - please reconnect.", status=401)
    return resp.json()["access_token"]


def _explain(resp: httpx.Response) -> GmailError:
    message, reason = "", ""
    try:
        err = (resp.json() or {}).get("error", {})
        message = err.get("message", "") or ""
        errors = err.get("errors") or []
        if errors:
            reason = (errors[0].get("reason") or "").lower()
    except Exception:  # noqa: BLE001
        pass
    if resp.status_code == 403:
        if "accessnotconfigured" in reason or "has not been used" in message.lower():
            return GmailError(
                "The Gmail API isn't enabled for this app's Google Cloud project. "
                "Enable it at console.cloud.google.com → APIs & Services → Library → Gmail API, then reconnect.",
                status=403,
            )
        if "insufficient" in reason or "insufficient" in message.lower():
            return GmailError(
                "This Google account connected without send access. Disconnect and reconnect Gmail.",
                status=403,
            )
        return GmailError(message or "Gmail denied the request.", status=403)
    return GmailError(message or f"Gmail API error ({resp.status_code}).", status=502)


def build_raw_message(*, to: str, subject: str, html: str, from_email: str, from_name: str | None = None) -> str:
    """RFC-822 message, base64url encoded as Gmail's `raw` field expects.

    `EmailMessage` handles header encoding for non-ASCII subjects/names, which
    hand-rolled MIME strings routinely get wrong.
    """
    msg = EmailMessage()
    msg["To"] = to
    msg["From"] = f"{from_name} <{from_email}>" if from_name else from_email
    msg["Subject"] = subject
    # Plain-text fallback first, then the HTML alternative.
    msg.set_content("This email requires an HTML-capable client.")
    msg.add_alternative(html, subtype="html")
    return base64.urlsafe_b64encode(msg.as_bytes()).decode()


class GmailClient:
    """Send-only Gmail client. Refreshes the access token once on 401 and
    retries; `token_updated` reports the new token so the caller can persist it."""

    def __init__(self, access_token: str | None, refresh_token: str | None, address: str | None = None) -> None:
        self._access = access_token or ""
        self._refresh = refresh_token
        self.address = address
        self.token_updated: str | None = None

    async def send(self, *, to: str, subject: str, html: str, from_name: str | None = None) -> dict:
        if not self.address:
            raise GmailError("The connected Gmail account has no address on file - reconnect Gmail.", status=409)
        raw = build_raw_message(
            to=to, subject=subject, html=html, from_email=self.address, from_name=from_name,
        )
        for attempt in (0, 1):
            async with httpx.AsyncClient(timeout=25) as client:
                resp = await client.post(
                    f"{GMAIL_API}/users/me/messages/send",
                    headers={"Authorization": f"Bearer {self._access}"},
                    json={"raw": raw},
                )
            if resp.status_code == 401 and attempt == 0 and self._refresh:
                self._access = await _refresh_access_token(self._refresh)
                self.token_updated = self._access
                continue
            if resp.status_code == 401:
                raise GmailError("Gmail access expired - please reconnect.", status=401)
            if resp.status_code >= 400:
                raise _explain(resp)
            return resp.json()
        raise GmailError("Gmail send failed.", status=502)
