from __future__ import annotations

import contextvars
import json
from collections.abc import AsyncIterator

from app.core.config import settings
from app.services.ai.client import get_ai_client

# Per-request accumulator of Gemini tokens used (prompt + completion). Reset at
# the start of each AI endpoint (in ai._meter); each generate call adds to it.
ai_tokens_used: contextvars.ContextVar[int] = contextvars.ContextVar("ai_tokens_used", default=0)


def _add_tokens(resp: object) -> None:
    meta = getattr(resp, "usage_metadata", None)
    total = getattr(meta, "total_token_count", None) if meta is not None else None
    if isinstance(total, int) and total > 0:
        ai_tokens_used.set(ai_tokens_used.get() + total)


def humanize_ai_error(exc: object) -> str:
    """Turn a raw provider exception into one short, user-facing sentence.

    Gemini/OpenAI SDK errors stringify to huge JSON blobs (quota metrics, help
    links, retry info). Never surface that to a user - classify by signature and
    return a friendly line instead."""
    raw = str(exc).lower()
    if any(s in raw for s in ("resource_exhausted", "quota", "rate limit", "ratelimit", "429", "insufficient_quota")):
        return "FlowAI is over its usage limit right now. Please try again in a minute."
    if any(s in raw for s in ("api key", "api_key", "unauthenticated", "permission", "401", "403")):
        return "FlowAI's AI features aren't available right now. Please try again shortly. If it keeps happening, contact your workspace admin."
    if any(s in raw for s in ("timeout", "timed out", "deadline")):
        return "FlowAI took too long to respond. Please try again."
    if any(s in raw for s in ("connection", "network", "unavailable", "503")):
        return "FlowAI is temporarily unavailable. Please try again shortly."
    return "FlowAI ran into a problem and couldn't complete that. Please try again."

# Default fast model - configurable via GEMINI_MODEL so a key with quota on a
# different model can be used without a code change.
FLASH = settings.gemini_model

# Models a workspace may select in Settings → AI. Anything else falls back to
# the env-configured default so an unknown value can never break generation.
SELECTABLE_MODELS = ("gemini-2.5-flash", "gemini-2.5-flash-lite")


def resolve_model(ws_settings: dict | None) -> str:
    """The effective Gemini model for a workspace (Settings → AI → Default model)."""
    chosen = ((ws_settings or {}).get("ai") or {}).get("model")
    return chosen if chosen in SELECTABLE_MODELS else FLASH


def ai_enabled() -> bool:
    return bool(settings.openai_api_key or settings.gemini_api_key)


def openai_active() -> bool:
    """OpenAI is the preferred provider whenever its key is configured."""
    return bool(settings.openai_api_key)


def active_model_label() -> str:
    """Human-readable name of the model actually serving requests."""
    return settings.openai_model if openai_active() else FLASH


_openai_client = None


def _get_openai():
    global _openai_client
    if _openai_client is None:
        from openai import AsyncOpenAI
        _openai_client = AsyncOpenAI(api_key=settings.openai_api_key)
    return _openai_client


async def generate_text(prompt: str, *, model: str = FLASH) -> str:
    """Single-shot generation. Routes to OpenAI when OPENAI_API_KEY is set
    (the `model` arg then refers to Gemini and is ignored in favour of
    OPENAI_MODEL). Raises on failure so callers can fall back."""
    if openai_active():
        resp = await _get_openai().chat.completions.create(
            model=settings.openai_model,
            messages=[{"role": "user", "content": prompt}],
        )
        usage = getattr(resp, "usage", None)
        if usage and getattr(usage, "total_tokens", 0):
            ai_tokens_used.set(ai_tokens_used.get() + usage.total_tokens)
        return (resp.choices[0].message.content or "").strip()
    client = get_ai_client()
    resp = await client.aio.models.generate_content(model=model, contents=prompt)
    _add_tokens(resp)
    return (resp.text or "").strip()


async def stream_text(prompt: str, *, model: str = FLASH) -> AsyncIterator[str]:
    """Yield text deltas. OpenAI when configured, else Gemini.

    Raises on failure (missing key, quota, provider/network error). Streaming
    callers must catch and emit a distinct SSE ``error`` frame - never let the
    message leak into the output as if it were generated content."""
    if not ai_enabled():
        raise RuntimeError("AI is not configured (no API key set).")
    if openai_active():
        stream = await _get_openai().chat.completions.create(
            model=settings.openai_model,
            messages=[{"role": "user", "content": prompt}],
            stream=True,
            stream_options={"include_usage": True},
        )
        async for chunk in stream:
            usage = getattr(chunk, "usage", None)
            if usage and getattr(usage, "total_tokens", 0):
                ai_tokens_used.set(ai_tokens_used.get() + usage.total_tokens)
            if chunk.choices and chunk.choices[0].delta and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
        return
    client = get_ai_client()
    stream = await client.aio.models.generate_content_stream(model=model, contents=prompt)
    async for chunk in stream:
        _add_tokens(chunk)  # the final chunk carries usage_metadata
        text = getattr(chunk, "text", None)
        if text:
            yield text


def parse_json(text: str) -> dict:
    """Best-effort extraction of a JSON object from a model response."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:]
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


async def generate_json(prompt: str, *, model: str = FLASH) -> dict:
    text = await generate_text(prompt, model=model)
    return parse_json(text)


IMAGE_MODEL = "imagen-3.0-generate-002"


async def generate_images(prompt: str, *, n: int = 4, model: str = IMAGE_MODEL) -> list[str]:
    """Generate images with Imagen and return them as base64 data: URLs.

    Raises on any failure (no key, model/quota unavailable) so callers can fall
    back to placeholders.
    """
    import base64

    from google.genai import types

    client = get_ai_client()
    resp = await client.aio.models.generate_images(
        model=model,
        prompt=prompt,
        config=types.GenerateImagesConfig(number_of_images=n),
    )
    urls: list[str] = []
    for gi in getattr(resp, "generated_images", None) or []:
        data = getattr(getattr(gi, "image", None), "image_bytes", None)
        if data:
            urls.append("data:image/png;base64," + base64.b64encode(data).decode())
    if not urls:
        raise RuntimeError("no images returned")
    return urls


def sse(data: dict) -> str:
    return f"data: {json.dumps(data)}\n\n"


SSE_DONE = "data: [DONE]\n\n"
