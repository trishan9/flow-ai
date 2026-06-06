from __future__ import annotations

"""Preference-aware notification delivery.

Every notification is created through `notify()`, which first checks the
recipient's own notification preferences (Settings → Notifications, stored in
`user.preferences["notifications"]`). If the recipient has switched that
category off, no notification row is created. System notifications (role
changes, workspace joins) are always delivered - they're account events, not
opt-in noise.
"""

import uuid

from app.models.user import User
from app.repositories.notification import NotificationRepository

# notification.type → (preference key, default when unset). None = always send.
_PREF_FOR_TYPE: dict[str, tuple[str, bool] | None] = {
    "assignment": ("task_assigned", True),
    "mention": ("channel_mention", True),
    "dm": ("direct_message", True),
    "thread_reply": ("thread_reply", True),
    "reaction": ("reaction", True),
    "meeting_summary": ("meeting_summary", True),
    "automation_failure": ("automation_failures", True),
    "system": None,
}


def wants_notification(recipient: User | None, notif_type: str) -> bool:
    """Whether `recipient` wants an in-app notification of this type."""
    rule = _PREF_FOR_TYPE.get(notif_type)
    if rule is None:  # always-on (system) or unknown type
        return True
    key, default = rule
    prefs = (recipient.preferences or {}).get("notifications") if recipient else None
    if not isinstance(prefs, dict) or key not in prefs:
        return default
    return bool(prefs[key])


async def notify(
    db,
    *,
    workspace_id: uuid.UUID,
    recipient: User | None,
    recipient_id: uuid.UUID,
    actor_id: uuid.UUID | None,
    type: str,
    title: str,
    body: str | None = None,
) -> None:
    """Create a notification unless the recipient opted out of this category."""
    if not wants_notification(recipient, type):
        return
    await NotificationRepository(db).create(
        workspace_id=workspace_id,
        user_id=recipient_id,
        actor_id=actor_id,
        type=type,
        title=title,
        body=body,
    )
