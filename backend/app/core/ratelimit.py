from __future__ import annotations

import time
from collections import deque

from fastapi import Request

from app.core.exceptions import AppError

# Sliding-window rate limiting for abuse-sensitive endpoints (login, signup,
# password reset, OTP verification). In-process by design: the API currently
# runs as a single uvicorn process. If it ever runs multi-process/multi-host,
# swap `_buckets` for a Redis-backed store - the dependency contract stays.

_buckets: dict[str, deque[float]] = {}
_last_sweep = 0.0
_SWEEP_EVERY = 300.0   # seconds between opportunistic cleanups
_IDLE_DROP = 3600.0    # drop buckets untouched for an hour


class RateLimitError(AppError):
    def __init__(self, retry_after: int):
        super().__init__("Too many attempts. Please try again shortly.", 429)
        self.headers = {"Retry-After": str(max(1, retry_after))}


def _client_ip(request: Request) -> str:
    # Trust the proxy chain's first hop (the Next.js rewrite forwards it).
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _sweep(now: float) -> None:
    global _last_sweep
    if now - _last_sweep < _SWEEP_EVERY:
        return
    _last_sweep = now
    stale = [key for key, bucket in _buckets.items() if not bucket or now - bucket[-1] > _IDLE_DROP]
    for key in stale:
        _buckets.pop(key, None)


def rate_limit(scope: str, times: int, seconds: float):
    """Dependency factory: allow at most `times` requests per `seconds` per
    client IP for this scope; excess requests get 429 + Retry-After."""

    async def dependency(request: Request) -> None:
        now = time.monotonic()
        key = f"{scope}:{_client_ip(request)}"
        bucket = _buckets.setdefault(key, deque())
        cutoff = now - seconds
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= times:
            raise RateLimitError(retry_after=int(bucket[0] - cutoff) + 1)
        bucket.append(now)
        _sweep(now)

    return dependency


def reset_buckets() -> None:
    """Test hook: forget all rate-limit state."""
    _buckets.clear()
