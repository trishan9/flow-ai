from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.platform import AdminAuditLog


async def record_admin_audit(
    db: AsyncSession,
    *,
    actor,
    action: str,
    target_type: str,
    summary: str,
    target_id: uuid.UUID | None = None,
    meta: dict | None = None,
) -> None:
    """Append one entry to the platform admin audit trail. Committed with the
    request's session, so the entry lands atomically with the action itself."""
    db.add(AdminAuditLog(
        actor_id=getattr(actor, "id", None),
        actor_email=getattr(actor, "email", None),
        action=action,
        target_type=target_type,
        target_id=target_id,
        summary=summary,
        meta=meta or {},
    ))
    await db.flush()
