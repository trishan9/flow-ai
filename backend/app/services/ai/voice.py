from __future__ import annotations

import httpx

from app.core.config import settings

# ElevenLabs text-to-speech. Optional: when no API key is set, voice_enabled()
# is False and the AI Content Studio shows a "not configured" state instead.

_API = "https://api.elevenlabs.io/v1"

# Shown before the account's real voice list loads, and as a fallback. These are
# ElevenLabs' stable premade voice IDs.
CURATED_VOICES = [
    {"voice_id": "21m00Tcm4TlvDq8ikWAM", "name": "Rachel", "category": "premade", "labels": {"accent": "American", "gender": "female"}},
    {"voice_id": "AZnzlk1XvdvUeBnXmlld", "name": "Domi", "category": "premade", "labels": {"accent": "American", "gender": "female"}},
    {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Sarah", "category": "premade", "labels": {"accent": "American", "gender": "female"}},
    {"voice_id": "onwK4e9ZLuTAKqWW03F9", "name": "Daniel", "category": "premade", "labels": {"accent": "British", "gender": "male"}},
    {"voice_id": "TxGEqnHWrfWFTfGW9XjX", "name": "Josh", "category": "premade", "labels": {"accent": "American", "gender": "male"}},
    {"voice_id": "pNInz6obpgDQGcFmaJgB", "name": "Adam", "category": "premade", "labels": {"accent": "American", "gender": "male"}},
]


def voice_enabled() -> bool:
    return bool(settings.elevenlabs_api_key)


def _headers() -> dict:
    return {"xi-api-key": settings.elevenlabs_api_key}


async def list_voices() -> list[dict]:
    """The account's available voices. Falls back to the curated set if the API
    call fails but a key is configured."""
    if not voice_enabled():
        return []
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{_API}/voices", headers=_headers())
            resp.raise_for_status()
            data = resp.json()
        return [
            {
                "voice_id": v.get("voice_id"),
                "name": v.get("name"),
                "category": v.get("category", "premade"),
                "preview_url": v.get("preview_url"),
                "labels": v.get("labels") or {},
            }
            for v in data.get("voices", [])
            if v.get("voice_id")
        ] or CURATED_VOICES
    except Exception:
        return CURATED_VOICES


_DEFAULT_SETTINGS = {"stability": 0.5, "similarity_boost": 0.75, "style": 0.0, "use_speaker_boost": True, "speed": 1.0}


async def synthesize(
    text: str,
    voice_id: str,
    *,
    settings: dict | None = None,
    model_id: str | None = None,
) -> bytes:
    """Text → MP3 audio bytes. `settings` overrides the ElevenLabs voice_settings
    (stability / similarity_boost / style / use_speaker_boost / speed). Raises on
    failure so the caller can 502."""
    from app.core.config import settings as cfg  # local alias to avoid shadowing

    voice_settings = {**_DEFAULT_SETTINGS, **(settings or {})}
    payload = {
        "text": text,
        "model_id": model_id or cfg.elevenlabs_model,
        "voice_settings": voice_settings,
    }
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            f"{_API}/text-to-speech/{voice_id}",
            headers={**_headers(), "accept": "audio/mpeg", "content-type": "application/json"},
            json=payload,
        )
        resp.raise_for_status()
        return resp.content
