from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import settings


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def create_access_token(user_id: str, email: str, sid: str | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
    }
    if sid:
        payload["sid"] = sid
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_refresh_token(user_id: str, sid: str | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "type": "refresh",
        "iat": now,
        "exp": now + timedelta(days=settings.refresh_token_expire_days),
    }
    if sid:
        payload["sid"] = sid
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])


def create_oauth_state(purpose: str, user_id: str, next_url: str = "/") -> str:
    """Signed, short-lived state for OAuth flows that need to carry the initiating
    user (e.g. linking a GitHub account to the already-authenticated user)."""
    now = datetime.now(timezone.utc)
    payload = {
        "type": "oauth_state",
        "purpose": purpose,
        "uid": user_id,
        "next": next_url,
        "iat": now,
        "exp": now + timedelta(minutes=15),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def generate_opaque_token() -> tuple[str, str]:
    """Returns (raw_token, hash). Store the hash; send the raw token to the client."""
    raw = secrets.token_urlsafe(32)
    return raw, _hash(raw)


def hash_token(raw: str) -> str:
    return _hash(raw)


def generate_otp() -> tuple[str, str]:
    """Returns (otp_string, hash). Store the hash; send the OTP to the user."""
    otp = str(secrets.randbelow(900000) + 100000)  # 6-digit, 100000-999999
    return otp, _hash(otp)
