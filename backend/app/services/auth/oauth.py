from __future__ import annotations

from urllib.parse import urlencode

import httpx

from app.core.config import settings

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"

GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_URL = "https://api.github.com/user"
GITHUB_EMAILS_URL = "https://api.github.com/user/emails"


def _google_redirect_uri() -> str:
    return f"{settings.api_base_url}/api/v1/oauth/google/callback"


def _github_redirect_uri() -> str:
    return f"{settings.api_base_url}/api/v1/oauth/github/callback"


def google_authorization_url(state: str) -> str:
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": _google_redirect_uri(),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "access_type": "offline",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_google_code(code: str) -> dict:
    """Exchange authorization code for user info. Returns {provider_user_id, email, name, avatar_url}."""
    async with httpx.AsyncClient() as client:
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
        access_token = token_data["access_token"]

        userinfo_resp = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        userinfo_resp.raise_for_status()
        userinfo = userinfo_resp.json()

    return {
        "provider_user_id": str(userinfo["sub"]),
        "email": userinfo.get("email", ""),
        "name": userinfo.get("name"),
        "avatar_url": userinfo.get("picture"),
    }


# Login only needs identity; the repo-aware features request `repo` via the
# dedicated "connect" flow.
GITHUB_LOGIN_SCOPE = "read:user user:email"
GITHUB_CONNECT_SCOPE = "read:user user:email repo"


def github_authorization_url(state: str, scope: str = GITHUB_LOGIN_SCOPE) -> str:
    params = {
        "client_id": settings.github_client_id,
        "redirect_uri": _github_redirect_uri(),
        "scope": scope,
        "state": state,
    }
    return f"{GITHUB_AUTH_URL}?{urlencode(params)}"


async def exchange_github_code(code: str) -> dict:
    """Exchange authorization code for user info. Returns {provider_user_id, email, name, avatar_url}."""
    async with httpx.AsyncClient() as client:
        token_resp = await client.post(
            GITHUB_TOKEN_URL,
            data={
                "client_id": settings.github_client_id,
                "client_secret": settings.github_client_secret,
                "code": code,
                "redirect_uri": _github_redirect_uri(),
            },
            headers={"Accept": "application/json"},
        )
        token_resp.raise_for_status()
        token_data = token_resp.json()
        access_token = token_data["access_token"]

        auth_headers = {
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/vnd.github+json",
        }

        user_resp = await client.get(GITHUB_USER_URL, headers=auth_headers)
        user_resp.raise_for_status()
        user_data = user_resp.json()

        # GitHub may not expose email on /user if the user has it private
        email: str | None = user_data.get("email")
        if not email:
            emails_resp = await client.get(GITHUB_EMAILS_URL, headers=auth_headers)
            emails_resp.raise_for_status()
            emails = emails_resp.json()
            # Prefer primary + verified
            for entry in emails:
                if entry.get("primary") and entry.get("verified"):
                    email = entry["email"]
                    break
            if not email:
                for entry in emails:
                    if entry.get("verified"):
                        email = entry["email"]
                        break

    return {
        "provider_user_id": str(user_data["id"]),
        "email": email or "",
        "name": user_data.get("name") or user_data.get("login"),
        "avatar_url": user_data.get("avatar_url"),
        # Persisted so repo-aware features can call the GitHub API on the
        # user's behalf (the connect flow grants the `repo` scope).
        "access_token": access_token,
    }
