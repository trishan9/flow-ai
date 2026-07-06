"""Auth endpoints are rate limited per client IP (in-process sliding window)."""
import pytest

from app.core.ratelimit import reset_buckets
from tests.conftest import API

FORGOT_LIMIT = 10  # matches the dependency on /auth/forgot-password


@pytest.fixture(autouse=True)
def _fresh_buckets():
    """Isolate this module's hammering from the rest of the suite."""
    reset_buckets()
    yield
    reset_buckets()


async def test_forgot_password_throttles_after_limit(client):
    payload = {"email": "rate-limit-probe@example.com"}
    for i in range(FORGOT_LIMIT):
        r = await client.post(f"{API}/auth/forgot-password", json=payload)
        assert r.status_code == 200, f"request {i + 1} should pass: {r.text}"

    r = await client.post(f"{API}/auth/forgot-password", json=payload)
    assert r.status_code == 429
    assert "too many" in r.json()["detail"].lower()
    assert int(r.headers["retry-after"]) >= 1

    # window state is per-scope: the login limiter is unaffected
    r = await client.post(
        f"{API}/auth/login", json={"email": payload["email"], "password": "wrong-1!"}
    )
    assert r.status_code == 401  # rejected for credentials, not rate limit


async def test_reset_clears_the_window(client):
    payload = {"email": "rate-limit-probe-2@example.com"}
    for _ in range(FORGOT_LIMIT):
        await client.post(f"{API}/auth/forgot-password", json=payload)
    r = await client.post(f"{API}/auth/forgot-password", json=payload)
    assert r.status_code == 429

    reset_buckets()
    r = await client.post(f"{API}/auth/forgot-password", json=payload)
    assert r.status_code == 200
