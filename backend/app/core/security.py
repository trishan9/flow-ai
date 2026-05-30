from __future__ import annotations

from fastapi import Request

from app.services.auth.tokens import decode_token  # re-export for convenience


def get_token_from_cookies(request: Request) -> str | None:
    """Return the raw access token string from the request cookies, or None."""
    return request.cookies.get("flowai_access")
