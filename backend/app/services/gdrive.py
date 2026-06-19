from __future__ import annotations

"""Google Drive integration.

Uses the same Google OAuth app as sign-in (GOOGLE_CLIENT_ID/SECRET) but a
separate connect flow that requests the drive.readonly scope with offline
access, stored under the "gdrive" provider so it never interferes with login.
Access tokens expire hourly; DriveClient refreshes them transparently with the
stored refresh token and persists the new access token.
"""

from urllib.parse import urlencode

import httpx

from app.core.config import settings
from app.services.auth.oauth import GOOGLE_AUTH_URL, GOOGLE_TOKEN_URL, _google_redirect_uri

DRIVE_API = "https://www.googleapis.com/drive/v3"
DRIVE_SCOPE = "openid email https://www.googleapis.com/auth/drive.readonly"

# Google Workspace mime types that must be exported (they have no raw bytes).
GOOGLE_DOC = "application/vnd.google-apps.document"


class DriveError(Exception):
    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


def _explain_drive_error(resp: httpx.Response) -> DriveError:
    """Turn a Google Drive API error response into an actionable message.

    Google returns a rich error body ({"error": {"message", "status",
    "errors": [{"reason"}]}}); the generic "scope or rate limit" text hid it,
    so users couldn't tell an un-enabled API from a real quota hit. We surface
    the reason and map the common ones to a fix."""
    reason = ""
    message = ""
    try:
        err = (resp.json() or {}).get("error", {})
        message = err.get("message", "") or ""
        errors = err.get("errors") or []
        if errors:
            reason = (errors[0].get("reason") or "").strip()
        if not reason:
            reason = (err.get("status") or "").strip()
    except Exception:  # noqa: BLE001 - non-JSON error body
        pass

    r = reason.lower()
    if resp.status_code == 403:
        if "accessnotconfigured" in r or "has not been used" in message.lower() or "is disabled" in message.lower():
            return DriveError(
                "The Google Drive API is not enabled for this app's Google Cloud project. "
                "Enable it at console.cloud.google.com → APIs & Services → Library → Google Drive API, then reconnect.",
                status=403,
            )
        if "insufficient" in r or "insufficient" in message.lower():
            return DriveError(
                "This Google account connected without Drive access. Disconnect and reconnect Google Drive to grant read access.",
                status=403,
            )
        if "ratelimit" in r or "userratelimit" in r or "quota" in r or "rate limit" in message.lower():
            return DriveError("Google Drive rate limit reached - please wait a moment and try again.", status=429)
        # Fall back to Google's own message when present, so it is never opaque.
        return DriveError(message or "Google Drive denied the request.", status=403)

    return DriveError(message or f"Google Drive API error ({resp.status_code}).", status=502)


def gdrive_authorization_url(state: str) -> str:
    """Consent URL for connecting Drive. Reuses the registered sign-in redirect
    URI; the signed state routes the callback into the connect branch."""
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": _google_redirect_uri(),
        "response_type": "code",
        "scope": DRIVE_SCOPE,
        "state": state,
        "access_type": "offline",
        # Force the consent screen so Google reissues a refresh_token even if
        # the user connected before.
        "prompt": "consent",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_gdrive_code(code: str) -> dict:
    """Exchange the connect-flow code. Returns {provider_user_id, email,
    access_token, refresh_token}."""
    async with httpx.AsyncClient(timeout=20) as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": _google_redirect_uri(),
                "grant_type": "authorization_code",
            },
            headers={"Accept": "application/json"},
        )
        token_resp.raise_for_status()
        token_data = token_resp.json()

        userinfo = await client.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {token_data['access_token']}"},
        )
        userinfo.raise_for_status()
        info = userinfo.json()

    return {
        "provider_user_id": str(info["sub"]),
        "email": info.get("email", ""),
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
        raise DriveError("Google Drive access expired - please reconnect.", status=401)
    return resp.json()["access_token"]


class DriveClient:
    """Drive REST client bound to a stored oauth account. On a 401 it refreshes
    the access token once and retries; `token_updated` reports the new token so
    the caller can persist it."""

    def __init__(self, access_token: str | None, refresh_token: str | None) -> None:
        self._access = access_token or ""
        self._refresh = refresh_token
        self.token_updated: str | None = None

    async def _request(self, path: str, params: dict | None = None, *, raw: bool = False):
        for attempt in (0, 1):
            async with httpx.AsyncClient(timeout=25) as client:
                resp = await client.get(
                    f"{DRIVE_API}{path}",
                    headers={"Authorization": f"Bearer {self._access}"},
                    params=params,
                )
            if resp.status_code == 401 and attempt == 0 and self._refresh:
                self._access = await _refresh_access_token(self._refresh)
                self.token_updated = self._access
                continue
            if resp.status_code == 401:
                raise DriveError("Google Drive access expired - please reconnect.", status=401)
            if resp.status_code == 403:
                raise _explain_drive_error(resp)
            if resp.status_code == 404:
                raise DriveError("File not found in Google Drive.", status=404)
            if resp.status_code >= 400:
                raise _explain_drive_error(resp)
            return resp.content if raw else resp.json()
        raise DriveError("Google Drive request failed.", status=502)

    async def list_files(self, query: str | None = None, page_size: int = 25) -> list[dict]:
        q = "trashed = false"
        if query:
            safe = query.replace("\\", "\\\\").replace("'", "\\'")
            q += f" and name contains '{safe}'"
        data = await self._request(
            "/files",
            {
                "q": q,
                "pageSize": page_size,
                "orderBy": "modifiedTime desc",
                "fields": "files(id,name,mimeType,webViewLink,iconLink,modifiedTime,size,owners(displayName))",
            },
        )
        return [
            {
                "id": f["id"],
                "name": f.get("name", "Untitled"),
                "mime_type": f.get("mimeType"),
                "web_view_link": f.get("webViewLink"),
                "icon_link": f.get("iconLink"),
                "modified_time": f.get("modifiedTime"),
                "size": f.get("size"),
                "owner": ((f.get("owners") or [{}])[0]).get("displayName"),
            }
            for f in (data.get("files") or [])
        ]

    async def export_doc_text(self, file_id: str) -> str:
        """Plain-text export of a Google Doc (for import into FlowAI Docs)."""
        content = await self._request(f"/files/{file_id}/export", {"mimeType": "text/plain"}, raw=True)
        return content.decode("utf-8", errors="replace")

    async def get_file(self, file_id: str) -> dict:
        return await self._request(
            f"/files/{file_id}",
            {"fields": "id,name,mimeType,webViewLink,iconLink,modifiedTime"},
        )
