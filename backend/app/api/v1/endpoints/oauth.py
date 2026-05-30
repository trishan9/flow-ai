from __future__ import annotations

import secrets

from fastapi import APIRouter, Request, Response
from fastapi.responses import RedirectResponse

import uuid

from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError
from app.models.user import User
from app.repositories.user import UserRepository
from app.services.auth.oauth import (
    GITHUB_CONNECT_SCOPE,
    exchange_github_code,
    exchange_google_code,
    github_authorization_url,
    google_authorization_url,
)
from app.services.auth.tokens import create_oauth_state, decode_token

from .auth import _set_auth_cookies, _start_session

router = APIRouter(tags=["oauth"])


async def _find_or_create_oauth_user(db, provider: str, user_info: dict):
    """Return (user, created). Creates or links the OAuth account as needed."""
    repo = UserRepository(db)

    oauth_account = await repo.get_oauth_account(
        provider=provider,
        provider_user_id=user_info["provider_user_id"],
    )
    if oauth_account:
        user = await repo.get_by_id(oauth_account.user_id)
        await _backfill_avatar(repo, user, user_info)
        return user

    # No existing OAuth account - check if the email is already registered
    email = user_info.get("email", "")
    user = await repo.get_by_email(email) if email else None

    if user:
        # Link the new OAuth provider to the existing account
        await repo.link_oauth_account(
            user_id=user.id,
            provider=provider,
            provider_user_id=user_info["provider_user_id"],
            access_token=user_info.get("access_token"),
        )
    else:
        # Create a brand-new user; OAuth providers verify the email
        user = await repo.create_user(
            email=email,
            name=user_info.get("name"),
            password_hash=None,
            is_verified=True,
        )
        await repo.link_oauth_account(
            user_id=user.id,
            provider=provider,
            provider_user_id=user_info["provider_user_id"],
            access_token=user_info.get("access_token"),
        )

    await _backfill_avatar(repo, user, user_info)
    return user


async def _backfill_avatar(repo: UserRepository, user, user_info: dict) -> None:
    """Use the provider avatar (e.g. the Google account photo) when the user
    hasn't set one of their own. Never overwrites a custom-uploaded avatar."""
    if user and not user.avatar_url and user_info.get("avatar_url"):
        await repo.update_user(user, avatar_url=user_info["avatar_url"])


@router.get("/google")
async def google_login() -> RedirectResponse:
    if not settings.google_client_id:
        raise AppError("Google OAuth not configured.")
    state = secrets.token_urlsafe(16)
    url = google_authorization_url(state)
    return RedirectResponse(url=url)


def _decode_gmail_state(state: str) -> dict | None:
    try:
        payload = decode_token(state)
    except Exception:
        return None
    if payload.get("type") == "oauth_state" and payload.get("purpose") == "gmail_connect":
        return payload
    return None


def _decode_gcal_state(state: str) -> dict | None:
    try:
        payload = decode_token(state)
    except Exception:
        return None
    if payload.get("type") == "oauth_state" and payload.get("purpose") == "gcalendar_connect":
        return payload
    return None


def _decode_gdrive_state(state: str) -> dict | None:
    try:
        payload = decode_token(state)
    except Exception:
        return None
    if payload.get("type") == "oauth_state" and payload.get("purpose") == "gdrive_connect":
        return payload
    return None


@router.get("/google/callback")
async def google_callback(
    code: str,
    state: str,
    request: Request,
    response: Response,
    db: DbDep,
) -> RedirectResponse:
    # ── Gmail connect flow (same redirect URI, routed by signed state). ──
    gmail = _decode_gmail_state(state)
    if gmail:
        from app.services.gmail import exchange_gmail_code

        try:
            info = await exchange_gmail_code(code)
        except Exception:
            return RedirectResponse(url=f"{settings.frontend_url}{gmail['next']}?gmail=error")

        repo = UserRepository(db)
        uid = uuid.UUID(gmail["uid"])
        account = await repo.get_oauth_account_by_user(uid, "gmail")
        if account is not None:
            account.provider_user_id = info["provider_user_id"]
            account.access_token = info.get("access_token")
            if info.get("refresh_token"):
                account.refresh_token = info["refresh_token"]
        else:
            account = await repo.link_oauth_account(
                user_id=uid,
                provider="gmail",
                provider_user_id=info["provider_user_id"],
                access_token=info.get("access_token"),
            )
            account.refresh_token = info.get("refresh_token")
        account.account_label = info.get("email") or None
        await db.flush()
        return RedirectResponse(url=f"{settings.frontend_url}{gmail['next']}?gmail=connected")

    # ── Calendar connect flow (same redirect URI, routed by signed state). ──
    gcal = _decode_gcal_state(state)
    if gcal:
        from app.services.gcalendar import exchange_calendar_code

        try:
            info = await exchange_calendar_code(code)
        except Exception:
            return RedirectResponse(url=f"{settings.frontend_url}{gcal['next']}?gcalendar=error")

        repo = UserRepository(db)
        uid = uuid.UUID(gcal["uid"])
        account = await repo.get_oauth_account_by_user(uid, "gcalendar")
        if account is not None:
            account.provider_user_id = info["provider_user_id"]
            account.access_token = info.get("access_token")
            if info.get("refresh_token"):
                account.refresh_token = info["refresh_token"]
        else:
            account = await repo.link_oauth_account(
                user_id=uid,
                provider="gcalendar",
                provider_user_id=info["provider_user_id"],
                access_token=info.get("access_token"),
            )
            account.refresh_token = info.get("refresh_token")
        account.account_label = info.get("email") or None
        await db.flush()
        return RedirectResponse(url=f"{settings.frontend_url}{gcal['next']}?gcalendar=connected")

    # ── Drive connect flow: same registered redirect URI, routed by state. ──
    gdrive = _decode_gdrive_state(state)
    if gdrive:
        from app.services.gdrive import exchange_gdrive_code

        try:
            info = await exchange_gdrive_code(code)
        except Exception:
            return RedirectResponse(url=f"{settings.frontend_url}{gdrive['next']}?gdrive=error")

        repo = UserRepository(db)
        uid = uuid.UUID(gdrive["uid"])
        account = await repo.get_oauth_account_by_user(uid, "gdrive")
        if account is not None:
            account.provider_user_id = info["provider_user_id"]
            account.access_token = info.get("access_token")
            # Google only reissues the refresh token on fresh consent - keep
            # the old one if this grant didn't include a new one.
            if info.get("refresh_token"):
                account.refresh_token = info["refresh_token"]
        else:
            account = await repo.link_oauth_account(
                user_id=uid,
                provider="gdrive",
                provider_user_id=info["provider_user_id"],
                access_token=info.get("access_token"),
            )
            account.refresh_token = info.get("refresh_token")
        account.account_label = info.get("email") or None
        await db.flush()
        return RedirectResponse(url=f"{settings.frontend_url}{gdrive['next']}?gdrive=connected")

    # ── Sign-in flow ──
    try:
        user_info = await exchange_google_code(code)
    except Exception:
        return RedirectResponse(url=f"{settings.frontend_url}/login?error=oauth_failed")

    user = await _find_or_create_oauth_user(db, "google", user_info)
    if not user or not user.is_active:
        return RedirectResponse(url=f"{settings.frontend_url}/login?error=account_inactive")

    redirect = RedirectResponse(url=f"{settings.frontend_url}/")
    sid = await _start_session(db, user, request)
    _set_auth_cookies(redirect, user, sid)
    return redirect


@router.get("/github")
async def github_login() -> RedirectResponse:
    if not settings.github_client_id:
        raise AppError("GitHub OAuth not configured.")
    state = secrets.token_urlsafe(16)
    url = github_authorization_url(state)
    return RedirectResponse(url=url)


@router.get("/github/connect")
async def github_connect(
    current_user: CurrentUser,
    next: str = "/",
) -> RedirectResponse:
    """Start the GitHub OAuth flow for an already-authenticated user, requesting
    the `repo` scope so FlowAI can read their repositories, PRs, and issues."""
    if not settings.github_client_id:
        raise AppError("GitHub OAuth not configured.")
    user: User = current_user  # type: ignore[assignment]
    safe_next = next if next.startswith("/") else "/"
    state = create_oauth_state("github_connect", str(user.id), safe_next)
    url = github_authorization_url(state, scope=GITHUB_CONNECT_SCOPE)
    return RedirectResponse(url=url)


def _decode_connect_state(state: str) -> dict | None:
    try:
        payload = decode_token(state)
    except Exception:
        return None
    if payload.get("type") == "oauth_state" and payload.get("purpose") == "github_connect":
        return payload
    return None


@router.get("/github/callback")
async def github_callback(
    code: str,
    state: str,
    request: Request,
    response: Response,
    db: DbDep,
) -> RedirectResponse:
    connect = _decode_connect_state(state)

    try:
        user_info = await exchange_github_code(code)
    except Exception:
        if connect:
            return RedirectResponse(url=f"{settings.frontend_url}{connect['next']}?github=error")
        return RedirectResponse(url=f"{settings.frontend_url}/login?error=oauth_failed")

    # ── Connect flow: link/refresh the GitHub token for the initiating user. ──
    if connect:
        repo = UserRepository(db)
        uid = uuid.UUID(connect["uid"])
        provider_user_id = user_info["provider_user_id"]
        token = user_info.get("access_token")

        existing = await repo.get_oauth_account(provider="github", provider_user_id=provider_user_id)
        if existing and existing.user_id != uid:
            return RedirectResponse(url=f"{settings.frontend_url}{connect['next']}?github=conflict")

        account = await repo.get_oauth_account_by_user(uid, "github")
        if account is not None:
            account.provider_user_id = provider_user_id
            await repo.update_oauth_token(account, token)
        else:
            account = await repo.link_oauth_account(
                user_id=uid,
                provider="github",
                provider_user_id=provider_user_id,
                access_token=token,
            )
        account.account_label = user_info.get("name") or user_info.get("email") or None
        await db.flush()
        return RedirectResponse(url=f"{settings.frontend_url}{connect['next']}?github=connected")

    # ── Login flow ──
    user = await _find_or_create_oauth_user(db, "github", user_info)
    if not user or not user.is_active:
        return RedirectResponse(url=f"{settings.frontend_url}/login?error=account_inactive")

    redirect = RedirectResponse(url=f"{settings.frontend_url}/")
    sid = await _start_session(db, user, request)
    _set_auth_cookies(redirect, user, sid)
    return redirect
