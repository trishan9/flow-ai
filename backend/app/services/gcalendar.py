from __future__ import annotations

"""Google Calendar sync.

Mirrors the Drive integration: same Google OAuth app, its own connect flow
requesting the calendar.events scope with offline access, stored under the
"gcalendar" provider so it never interferes with sign-in or Drive.

FlowAI is the source of truth. Sync PUSHES local events to Google (create/update/
delete) and can PULL Google events that FlowAI doesn't have yet. Google's event
id is stored on the row so the pairing survives edits on either side.
"""

import datetime as _dt
from urllib.parse import urlencode

import httpx

from app.core.config import settings
from app.services.auth.oauth import GOOGLE_AUTH_URL, GOOGLE_TOKEN_URL, _google_redirect_uri

CALENDAR_API = "https://www.googleapis.com/calendar/v3"
CALENDAR_SCOPE = "openid email https://www.googleapis.com/auth/calendar.events"
PROVIDER = "gcalendar"


class CalendarError(Exception):
    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


def calendar_authorization_url(state: str) -> str:
    """Consent URL for connecting Google Calendar."""
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": _google_redirect_uri(),
        "response_type": "code",
        "scope": CALENDAR_SCOPE,
        "state": state,
        "access_type": "offline",
        # Force consent so Google reissues a refresh_token for returning users.
        "prompt": "consent",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_calendar_code(code: str) -> dict:
    """Exchange the connect-flow code for tokens + the account's email."""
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
            raise CalendarError("Google rejected the calendar connection.", status=400)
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
        raise CalendarError("Google Calendar access expired - please reconnect.", status=401)
    return resp.json()["access_token"]


def _explain(resp: httpx.Response) -> CalendarError:
    message = ""
    reason = ""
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
            return CalendarError(
                "The Google Calendar API isn't enabled for this app's Google Cloud project. "
                "Enable it at console.cloud.google.com → APIs & Services → Library → Google Calendar API, then reconnect.",
                status=403,
            )
        if "insufficient" in reason or "insufficient" in message.lower():
            return CalendarError(
                "This Google account connected without Calendar access. Disconnect and reconnect Google Calendar.",
                status=403,
            )
        return CalendarError(message or "Google Calendar denied the request.", status=403)
    return CalendarError(message or f"Google Calendar API error ({resp.status_code}).", status=502)


class CalendarClient:
    """Calendar REST client bound to a stored oauth account. Refreshes the access
    token once on 401 and retries; `token_updated` reports the new token so the
    caller can persist it."""

    def __init__(self, access_token: str | None, refresh_token: str | None) -> None:
        self._access = access_token or ""
        self._refresh = refresh_token
        self.token_updated: str | None = None

    async def _request(self, method: str, path: str, *, params: dict | None = None, json: dict | None = None):
        for attempt in (0, 1):
            async with httpx.AsyncClient(timeout=25) as client:
                resp = await client.request(
                    method, f"{CALENDAR_API}{path}",
                    headers={"Authorization": f"Bearer {self._access}"},
                    params=params, json=json,
                )
            if resp.status_code == 401 and attempt == 0 and self._refresh:
                self._access = await _refresh_access_token(self._refresh)
                self.token_updated = self._access
                continue
            if resp.status_code == 401:
                raise CalendarError("Google Calendar access expired - please reconnect.", status=401)
            if resp.status_code == 404:
                raise CalendarError("Event not found in Google Calendar.", status=404)
            if resp.status_code == 410:  # already deleted
                return {}
            if resp.status_code >= 400:
                raise _explain(resp)
            if resp.status_code == 204 or not resp.content:
                return {}
            return resp.json()
        raise CalendarError("Google Calendar request failed.", status=502)

    # ── event payload ──
    @staticmethod
    def to_google(event) -> dict:
        """Map a CalendarEvent row onto Google's event resource."""
        if event.all_day:
            when = {
                "start": {"date": event.start_at.date().isoformat()},
                "end": {"date": (event.end_at.date() + _dt.timedelta(days=1)).isoformat()},
            }
        else:
            when = {
                "start": {"dateTime": event.start_at.isoformat()},
                "end": {"dateTime": event.end_at.isoformat()},
            }
        body = {
            "summary": event.title,
            "description": event.description or "",
            "location": event.location or "",
            **when,
        }
        return body

    async def list_events(self, time_min: _dt.datetime, time_max: _dt.datetime, calendar_id: str = "primary") -> list[dict]:
        data = await self._request(
            "GET", f"/calendars/{calendar_id}/events",
            params={
                "timeMin": time_min.isoformat(),
                "timeMax": time_max.isoformat(),
                "singleEvents": "true",
                "orderBy": "startTime",
                "maxResults": 250,
            },
        )
        return data.get("items", []) if isinstance(data, dict) else []

    async def create_event(self, event, calendar_id: str = "primary") -> dict:
        return await self._request("POST", f"/calendars/{calendar_id}/events", json=self.to_google(event))

    async def update_event(self, google_event_id: str, event, calendar_id: str = "primary") -> dict:
        return await self._request(
            "PATCH", f"/calendars/{calendar_id}/events/{google_event_id}", json=self.to_google(event)
        )

    async def delete_event(self, google_event_id: str, calendar_id: str = "primary") -> None:
        await self._request("DELETE", f"/calendars/{calendar_id}/events/{google_event_id}")


def parse_google_event(item: dict) -> dict | None:
    """Map a Google event resource back to CalendarEvent fields. Returns None for
    items we can't place on a timeline (cancelled / no start)."""
    if item.get("status") == "cancelled":
        return None
    start, end = item.get("start") or {}, item.get("end") or {}
    all_day = "date" in start

    def _dtparse(node: dict, key_dt: str = "dateTime", key_d: str = "date"):
        raw = node.get(key_dt) or node.get(key_d)
        if not raw:
            return None
        if len(raw) == 10:  # YYYY-MM-DD
            return _dt.datetime.fromisoformat(raw).replace(tzinfo=_dt.timezone.utc)
        return _dt.datetime.fromisoformat(raw.replace("Z", "+00:00"))

    s = _dtparse(start)
    e = _dtparse(end) or s
    if s is None:
        return None
    if all_day and e:
        # Google's all-day end is exclusive; pull it back a day for display.
        e = e - _dt.timedelta(days=1)
    return {
        "title": item.get("summary") or "(no title)",
        "description": item.get("description"),
        "location": item.get("location"),
        "start_at": s,
        "end_at": e or s,
        "all_day": all_day,
        "google_event_id": item.get("id"),
    }
