from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.ratelimit import rate_limit
from app.models.user import User
from app.repositories.session import SessionRepository
from app.repositories.user import UserRepository
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    ChangePasswordRequest,
    ResetPasswordRequest,
    SignupRequest,
    TokenResponse,
    VerifyEmailRequest,
    VerifyResetOtpRequest,
)
from app.schemas.common import MessageResponse
from app.schemas.user import (
    ProfileUpdate,
    SessionResponse,
    UserPreferencesResponse,
    UserPreferencesUpdate,
    UserResponse,
)
from app.services.auth.email import send_reset_password_email, send_welcome_email
from app.services.auth.password import hash_password, verify_password
from app.services.auth.tokens import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_opaque_token,
    generate_otp,
    hash_token,
)

router = APIRouter(tags=["auth"])

_ACCESS_COOKIE = "flowai_access"
_REFRESH_COOKIE = "flowai_refresh"
_ACCESS_MAX_AGE = 15 * 60  # 15 minutes
_REFRESH_MAX_AGE = 7 * 24 * 3600  # 7 days


def _is_secure() -> bool:
    return settings.environment == "production"


def _device_label(user_agent: str | None) -> str | None:
    if not user_agent:
        return None
    ua = user_agent.lower()
    browser = next(
        (b for k, b in [("edg", "Edge"), ("chrome", "Chrome"), ("firefox", "Firefox"), ("safari", "Safari")] if k in ua),
        "Browser",
    )
    os_name = next(
        (o for k, o in [("windows", "Windows"), ("mac os", "macOS"), ("iphone", "iPhone"), ("android", "Android"), ("linux", "Linux")] if k in ua),
        "device",
    )
    return f"{browser} on {os_name}"


def _client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


async def _start_session(db, user: User, request: Request) -> str:
    """Create a login-session row and return its id (embedded in the tokens)."""
    ua = request.headers.get("user-agent")
    row = await SessionRepository(db).create(
        user_id=user.id, device=_device_label(ua), user_agent=ua, ip=_client_ip(request)
    )
    return str(row.id)


def _set_auth_cookies(response: Response, user: User, sid: str | None = None) -> None:
    access_token = create_access_token(str(user.id), user.email, sid)
    refresh_token = create_refresh_token(str(user.id), sid)
    secure = _is_secure()

    response.set_cookie(
        key=_ACCESS_COOKIE,
        value=access_token,
        httponly=True,
        samesite="lax",
        path="/",
        max_age=_ACCESS_MAX_AGE,
        secure=secure,
    )
    response.set_cookie(
        key=_REFRESH_COOKIE,
        value=refresh_token,
        httponly=True,
        samesite="lax",
        path="/api/v1/auth/refresh",
        max_age=_REFRESH_MAX_AGE,
        secure=secure,
    )


def _clear_auth_cookies(response: Response) -> None:
    response.set_cookie(
        key=_ACCESS_COOKIE,
        value="",
        httponly=True,
        samesite="lax",
        path="/",
        max_age=0,
        secure=_is_secure(),
    )
    response.set_cookie(
        key=_REFRESH_COOKIE,
        value="",
        httponly=True,
        samesite="lax",
        path="/api/v1/auth/refresh",
        max_age=0,
        secure=_is_secure(),
    )


@router.post(
    "/signup", response_model=AuthResponse, status_code=201,
    dependencies=[Depends(rate_limit("signup", times=30, seconds=300))],
)
async def signup(body: SignupRequest, request: Request, response: Response, db: DbDep) -> AuthResponse:
    from app.services.platform import get_platform_setting

    if not await get_platform_setting(db, "signups_enabled"):
        raise ForbiddenError("New signups are temporarily disabled. Please try again later.")

    repo = UserRepository(db)

    existing = await repo.get_by_email(body.email)
    if existing:
        raise AppError("An account with that email already exists.")

    pw_hash = hash_password(body.password)
    user = await repo.create_user(
        email=body.email,
        name=body.name,
        password_hash=pw_hash,
        is_verified=False,
    )

    # Generate email verification token (expires 24 h)
    raw_token, token_hash = generate_opaque_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
    await repo.update_user(
        user,
        verification_token=token_hash,
        verification_expires_at=expires_at,
    )

    verify_url = f"{settings.frontend_url}/verify-email?token={raw_token}"
    send_welcome_email(to=user.email, name=user.name or "", verify_url=verify_url)

    sid = await _start_session(db, user, request)
    _set_auth_cookies(response, user, sid)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        message="Account created. Please check your email to verify your address.",
    )


@router.post("/login", dependencies=[Depends(rate_limit("login", times=30, seconds=300))])
async def login(body: LoginRequest, request: Request, response: Response, db: DbDep):
    repo = UserRepository(db)
    user = await repo.get_by_email(body.email)

    if not user or not user.password_hash:
        raise UnauthorizedError("Invalid email or password.")
    if not user.is_active:
        raise UnauthorizedError("Account is inactive.")
    if not verify_password(body.password, user.password_hash):
        raise UnauthorizedError("Invalid email or password.")

    sid = await _start_session(db, user, request)
    _set_auth_cookies(response, user, sid)
    return {"user": UserResponse.model_validate(user)}


@router.post("/logout", response_model=MessageResponse)
async def logout(request: Request, response: Response, db: DbDep) -> MessageResponse:
    # Best-effort: revoke the session tied to the current access token.
    token = request.cookies.get(_ACCESS_COOKIE)
    if token:
        try:
            sid = decode_token(token).get("sid")
            if sid:
                repo = SessionRepository(db)
                row = await repo.get(uuid.UUID(sid))
                if row is not None:
                    await repo.revoke(row)
        except Exception:
            pass
    _clear_auth_cookies(response)
    return MessageResponse(message="Logged out successfully.")


@router.post("/refresh")
async def refresh(request: Request, response: Response, db: DbDep):
    token = request.cookies.get(_REFRESH_COOKIE)
    if not token:
        raise UnauthorizedError("Missing refresh token.")

    try:
        payload = decode_token(token)
        if payload.get("type") != "refresh":
            raise ValueError("wrong token type")
        user_id = uuid.UUID(payload["sub"])
    except Exception:
        raise UnauthorizedError("Invalid or expired refresh token.")

    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("User not found or inactive.")

    # A revoked session can no longer mint access tokens (real logout-everywhere).
    sid = payload.get("sid")
    if sid:
        sessions = SessionRepository(db)
        try:
            sid_uuid = uuid.UUID(sid)
        except ValueError:
            raise UnauthorizedError("Invalid session.")
        if not await sessions.is_active(sid_uuid):
            raise UnauthorizedError("This session has been signed out.")
        await sessions.touch(sid_uuid)

    # Rotate access token only (keeping the same session id)
    access_token = create_access_token(str(user.id), user.email, sid)
    response.set_cookie(
        key=_ACCESS_COOKIE,
        value=access_token,
        httponly=True,
        samesite="lax",
        path="/",
        max_age=_ACCESS_MAX_AGE,
        secure=_is_secure(),
    )
    return {"user": UserResponse.model_validate(user)}


@router.get("/me", response_model=UserResponse)
async def me(request: Request, db: DbDep) -> UserResponse:
    token = request.cookies.get(_ACCESS_COOKIE)
    if not token:
        raise UnauthorizedError("Not authenticated.")

    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise ValueError("wrong token type")
        user_id = uuid.UUID(payload["sub"])
    except Exception:
        raise UnauthorizedError("Invalid or expired token.")

    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("User not found or inactive.")

    return UserResponse.model_validate(user)


@router.patch("/me", response_model=UserResponse)
async def update_me(body: ProfileUpdate, current_user: CurrentUser, db: DbDep) -> UserResponse:
    """Edit the signed-in user's profile. name/avatar are columns; timezone,
    locale and region are merged into the preferences JSON."""
    user: User = current_user  # type: ignore[assignment]
    repo = UserRepository(db)

    column_updates: dict = {}
    if body.name is not None:
        column_updates["name"] = body.name.strip() or None
    # Distinguish "field omitted" from "explicitly set to null" - otherwise
    # "Remove photo" (which sends avatar_url: null) is silently ignored.
    # Nullable text columns: an explicitly-sent null must clear the value, so
    # check model_fields_set rather than `is not None`.
    for field in ("avatar_url", "cover_url", "job_title", "bio", "location"):
        if field in body.model_fields_set:
            value = getattr(body, field)
            column_updates[field] = (value.strip() if isinstance(value, str) else value) or None

    pref_updates = {
        k: v for k, v in (
            ("timezone", body.timezone), ("locale", body.locale), ("region", body.region)
        ) if v is not None
    }
    if pref_updates:
        column_updates["preferences"] = {**(user.preferences or {}), **pref_updates}

    if column_updates:
        user = await repo.update_user(user, **column_updates)
    return UserResponse.model_validate(user)


@router.get("/me/preferences", response_model=UserPreferencesResponse)
async def get_my_preferences(current_user: CurrentUser) -> UserPreferencesResponse:
    user: User = current_user  # type: ignore[assignment]
    return UserPreferencesResponse(preferences=user.preferences or {})


@router.patch("/me/preferences", response_model=UserPreferencesResponse)
async def update_my_preferences(
    body: UserPreferencesUpdate,
    current_user: CurrentUser,
    db: DbDep,
) -> UserPreferencesResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = UserRepository(db)
    # Shallow-merge; reassign a new dict so SQLAlchemy detects the JSONB change.
    merged = {**(user.preferences or {}), **body.preferences}
    user = await repo.update_user(user, preferences=merged)
    return UserPreferencesResponse(preferences=user.preferences or {})


def _current_sid(request: Request) -> uuid.UUID | None:
    token = request.cookies.get(_ACCESS_COOKIE)
    if not token:
        return None
    try:
        sid = decode_token(token).get("sid")
        return uuid.UUID(sid) if sid else None
    except Exception:
        return None


@router.get("/sessions", response_model=list[SessionResponse])
async def list_sessions(request: Request, current_user: CurrentUser, db: DbDep) -> list[SessionResponse]:
    user: User = current_user  # type: ignore[assignment]
    current = _current_sid(request)
    rows = await SessionRepository(db).list_for_user(user.id)
    return [
        SessionResponse(
            id=r.id, device=r.device, ip=r.ip,
            last_seen_at=r.last_seen_at, created_at=r.created_at,
            current=(r.id == current),
        )
        for r in rows
    ]


@router.get("/connected-accounts")
async def connected_accounts(current_user: CurrentUser, db: DbDep) -> list[dict]:
    """Linked OAuth providers for the signed-in user. Returns only safe display
    fields - never access/refresh tokens."""
    from sqlalchemy import select

    from app.models.user import OAuthAccount

    user: User = current_user  # type: ignore[assignment]
    rows = (await db.execute(
        select(OAuthAccount).where(OAuthAccount.user_id == user.id).order_by(OAuthAccount.created_at)
    )).scalars().all()
    return [
        {
            "id": str(r.id),
            "provider": r.provider,               # google | github | gdrive
            "account_label": r.account_label,
            "connected_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.delete("/sessions/{session_id}", status_code=204)
async def revoke_session(session_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = SessionRepository(db)
    row = await repo.get(session_id)
    if row is None or row.user_id != user.id:
        raise NotFoundError("Session")
    await repo.revoke(row)


@router.post("/sessions/revoke-others", response_model=MessageResponse)
async def revoke_other_sessions(request: Request, current_user: CurrentUser, db: DbDep) -> MessageResponse:
    user: User = current_user  # type: ignore[assignment]
    await SessionRepository(db).revoke_all_except(user.id, _current_sid(request))
    return MessageResponse(message="All other sessions have been signed out.")


@router.get("/ws-token")
async def ws_token(request: Request, db: DbDep) -> dict:
    """Return a short-lived access token the browser can put in the WebSocket
    query string (the auth cookie is httpOnly and unreadable from JS)."""
    token = request.cookies.get(_ACCESS_COOKIE)
    if not token:
        raise UnauthorizedError("Not authenticated.")
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise ValueError("wrong token type")
        user_id = uuid.UUID(payload["sub"])
    except Exception:
        raise UnauthorizedError("Invalid or expired token.")

    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("User not found or inactive.")
    return {"token": create_access_token(str(user.id), user.email)}


@router.post("/verify-email", response_model=MessageResponse)
async def verify_email(body: VerifyEmailRequest, db: DbDep) -> MessageResponse:
    token_hash = hash_token(body.token)
    repo = UserRepository(db)
    user = await repo.get_by_verification_token(token_hash)

    if not user:
        raise AppError("Invalid or expired verification token.")

    if user.verification_expires_at and user.verification_expires_at < datetime.now(timezone.utc):
        raise AppError("Verification token has expired. Please request a new one.")

    await repo.update_user(
        user,
        is_verified=True,
        verification_token=None,
        verification_expires_at=None,
    )
    return MessageResponse(message="Email verified successfully.")


@router.post(
    "/forgot-password", response_model=MessageResponse,
    dependencies=[Depends(rate_limit("forgot_password", times=10, seconds=900))],
)
async def forgot_password(body: ForgotPasswordRequest, db: DbDep) -> MessageResponse:
    repo = UserRepository(db)
    user = await repo.get_by_email(body.email)

    # Always return the same message to avoid revealing whether the email exists
    generic_msg = MessageResponse(message="If that email exists, a reset link has been sent.")

    if not user or not user.is_active:
        return generic_msg

    # Invalidate any existing tokens first
    await repo.invalidate_user_reset_tokens(user.id)

    raw_token, token_hash = generate_opaque_token()
    otp, otp_hash = generate_otp()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=1)

    await repo.create_reset_token(
        user_id=user.id,
        token_hash=token_hash,
        otp_hash=otp_hash,
        expires_at=expires_at,
    )

    reset_url = f"{settings.frontend_url}/reset-password?token={raw_token}"
    send_reset_password_email(to=user.email, name=user.name or "", otp=otp, reset_url=reset_url)

    return generic_msg


@router.post(
    "/verify-reset-otp", response_model=TokenResponse,
    # The OTP is 6 digits - tight limit or it's brute-forceable.
    dependencies=[Depends(rate_limit("verify_otp", times=10, seconds=900))],
)
async def verify_reset_otp(body: VerifyResetOtpRequest, db: DbDep) -> TokenResponse:
    repo = UserRepository(db)
    otp_hash = hash_token(body.otp)

    token_record = await repo.get_valid_reset_token_by_email_and_otp(
        email=body.email, otp_hash=otp_hash
    )
    if not token_record:
        raise AppError("Invalid or expired OTP.")

    # Generate a fresh short-lived token (5 min) and replace the record's token
    new_raw_token, new_token_hash = generate_opaque_token()
    new_expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)

    token_record.token_hash = new_token_hash
    token_record.expires_at = new_expires_at
    token_record.otp_verified = True
    await db.flush()

    return TokenResponse(reset_token=new_raw_token)


@router.post(
    "/change-password", response_model=MessageResponse,
    dependencies=[Depends(rate_limit("change_password", times=10, seconds=900))],
)
async def change_password(
    body: ChangePasswordRequest, current_user: CurrentUser, db: DbDep
) -> MessageResponse:
    """Change the signed-in user's password, verifying the current one first."""
    user: User = current_user  # type: ignore[assignment]
    if not user.password_hash:
        raise AppError("This account signs in with a social provider - set a password via reset instead.", 400)
    if not verify_password(body.current_password, user.password_hash):
        raise AppError("Your current password is incorrect.", 400)
    if body.current_password == body.new_password:
        raise AppError("The new password must be different from the current one.", 422)

    await UserRepository(db).update_user(user, password_hash=hash_password(body.new_password))
    return MessageResponse(message="Password changed successfully.")


@router.post(
    "/reset-password", response_model=MessageResponse,
    dependencies=[Depends(rate_limit("reset_password", times=10, seconds=900))],
)
async def reset_password(body: ResetPasswordRequest, db: DbDep) -> MessageResponse:
    repo = UserRepository(db)
    token_hash = hash_token(body.token)

    token_record = await repo.get_valid_reset_token(token_hash)
    if not token_record:
        raise AppError("Invalid or expired reset token.")

    user = await repo.get_by_id(token_record.user_id)
    if not user or not user.is_active:
        raise AppError("User not found or inactive.")

    new_pw_hash = hash_password(body.new_password)
    await repo.update_user(user, password_hash=new_pw_hash)
    await repo.mark_reset_token_used(token_record)

    return MessageResponse(message="Password reset successfully.")
