from __future__ import annotations

"""LiveKit access-token minting for real-time video meetings.

The browser connects to LiveKit Cloud (or a self-hosted server) using a
short-lived JWT we sign here with the API key/secret - the secret never leaves
the backend. Configure LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET.
"""

from datetime import timedelta

from app.core.config import settings


def configured() -> bool:
    return bool(settings.livekit_url and settings.livekit_api_key and settings.livekit_api_secret)


def access_token(*, room: str, identity: str, name: str) -> str:
    from livekit import api

    grant = api.VideoGrants(room_join=True, room=room, can_publish=True, can_subscribe=True)
    token = (
        api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(identity)
        .with_name(name)
        .with_ttl(timedelta(hours=3))
        .with_grants(grant)
    )
    return token.to_jwt()
