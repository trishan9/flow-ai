from __future__ import annotations

import uuid

from fastapi import APIRouter, Query

from app.api.v1.guards import ensure_member
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import NotFoundError
from app.models.user import User
from app.repositories.notification import NotificationRepository
from app.schemas.common import MessageResponse
from app.schemas.notification import NotificationResponse

router = APIRouter(tags=["notifications"])


@router.get("", response_model=list[NotificationResponse])
async def list_notifications(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: uuid.UUID = Query(...),
    type: str | None = None,
    unread: bool | None = None,
) -> list[NotificationResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await NotificationRepository(db).list(
        workspace_id, user.id, type=type, unread=unread
    )
    return [NotificationResponse.model_validate(n) for n in items]


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_read(
    notification_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> NotificationResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = NotificationRepository(db)
    notification = await repo.get(notification_id)
    if notification is None or notification.user_id != user.id:
        raise NotFoundError("Notification")
    notification = await repo.mark_read(notification)
    return NotificationResponse.model_validate(notification)


@router.post("/read-all", response_model=MessageResponse)
async def mark_all_read(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> MessageResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    await NotificationRepository(db).mark_all_read(workspace_id, user.id)
    return MessageResponse(message="All notifications marked as read.")
