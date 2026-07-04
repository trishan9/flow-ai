from __future__ import annotations

import uuid

from app.repositories.notification import ActivityRepository


async def record_audit(
    db,
    *,
    workspace_id: uuid.UUID,
    actor,
    verb: str,
    summary: str,
    object_type: str = "workspace",
    object_id: uuid.UUID | None = None,
    meta: dict | None = None,
) -> None:
    """Append a human-readable entry to the workspace audit log (Activity feed)."""
    actor_name = None
    if actor is not None:
        actor_name = getattr(actor, "name", None) or getattr(actor, "email", None)
    await ActivityRepository(db).record(
        workspace_id=workspace_id,
        actor_id=getattr(actor, "id", None),
        verb=verb,
        object_type=object_type,
        object_id=object_id,
        summary=summary,
        meta={**(meta or {}), "actor_name": actor_name},
    )
