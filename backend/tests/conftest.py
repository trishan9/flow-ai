"""Shared fixtures for the FlowAI API test suite.

Tests run in-process against the FastAPI app (httpx ASGITransport) but hit the
real dev database, so every account they create uses the `pytest-` email prefix
and is deleted (with all cascaded content) at the end of the session.

Run with: uv run python -m pytest
"""
from __future__ import annotations

import uuid

import httpx
import pytest
from httpx import ASGITransport

from app.main import app

BASE = "http://testserver"
API = "/api/v1"
PASSWORD = "Pytest-12345!"
EMAIL_PREFIX = "pytest-"


def unique_email() -> str:
    return f"{EMAIL_PREFIX}{uuid.uuid4().hex[:10]}@example.com"


async def signup(client: httpx.AsyncClient, name: str) -> dict:
    """Create a throwaway account; auth cookies land on `client`."""
    email = unique_email()
    r = await client.post(
        f"{API}/auth/signup",
        json={"email": email, "password": PASSWORD, "name": name},
    )
    assert r.status_code == 201, r.text
    return r.json()["user"]


@pytest.fixture(scope="session")
def transport() -> ASGITransport:
    return ASGITransport(app=app)


@pytest.fixture(scope="session")
async def client(transport):
    """Primary authenticated client - the workspace owner."""
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as c:
        yield c


@pytest.fixture(scope="session")
async def owner(client) -> dict:
    return await signup(client, "Pytest Owner")


@pytest.fixture(scope="session")
async def outsider_client(transport):
    """A signed-in user who is NOT a member of the test workspace."""
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as c:
        await signup(c, "Pytest Outsider")
        yield c


@pytest.fixture(scope="session")
async def admin_client(transport):
    """A signed-in platform superadmin (flag flipped directly in the DB - the
    guard reads it fresh on every request, so the existing cookie keeps working)."""
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as c:
        user = await signup(c, "Pytest Admin")
        from sqlalchemy import update

        from app.core.database import AsyncSessionLocal
        from app.models.user import User

        async with AsyncSessionLocal() as db:
            await db.execute(
                update(User)
                .where(User.id == uuid.UUID(user["id"]))
                .values(is_superadmin=True)
            )
            await db.commit()
        yield c


@pytest.fixture(scope="session")
async def workspace(client, owner) -> dict:
    """One shared workspace owned by `owner`; cascades away with the user."""
    r = await client.post(f"{API}/workspaces", json={"name": "Pytest Workspace"})
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture(scope="session", autouse=True)
async def _cleanup():
    yield
    # Remove every pytest-created account; owned workspaces (and all their
    # content) cascade with the user rows. Admin-audit rows only SET NULL their
    # actor on user delete, so purge them by the denormalized actor email.
    from sqlalchemy import delete

    from app.core.database import AsyncSessionLocal, engine
    from app.models.platform import AdminAuditLog
    from app.models.user import User

    async with AsyncSessionLocal() as db:
        await db.execute(
            delete(AdminAuditLog).where(AdminAuditLog.actor_email.like(f"{EMAIL_PREFIX}%"))
        )
        await db.execute(delete(User).where(User.email.like(f"{EMAIL_PREFIX}%")))
        await db.commit()
    await engine.dispose()
