from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import UnauthorizedError

DbDep = Annotated[AsyncSession, Depends(get_db)]


async def get_current_user(request: Request, db: AsyncSession = Depends(get_db)):
    from app.models.user import User  # local import to avoid circular deps
    from app.services.auth.tokens import decode_token

    token = request.cookies.get("flowai_access")
    if not token:
        raise UnauthorizedError("Not authenticated")
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise ValueError("wrong token type")
        user_id = uuid.UUID(payload["sub"])
    except Exception:
        raise UnauthorizedError("Invalid or expired token")

    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("User not found or inactive")
    return user


CurrentUser = Annotated[object, Depends(get_current_user)]


async def get_current_superadmin(user: CurrentUser):
    """The signed-in user, required to be a platform superadmin (admin panel)."""
    from app.core.exceptions import ForbiddenError

    if not getattr(user, "is_superadmin", False):
        raise ForbiddenError("Superadmin access required")
    return user


SuperAdmin = Annotated[object, Depends(get_current_superadmin)]
