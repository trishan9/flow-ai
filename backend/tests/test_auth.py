import httpx

from tests.conftest import API, BASE, PASSWORD


async def test_me_returns_profile(client, owner):
    r = await client.get(f"{API}/auth/me")
    assert r.status_code == 200
    body = r.json()
    assert body["email"] == owner["email"]
    assert body["is_superadmin"] is False


async def test_me_unauthenticated_is_401(transport):
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as anon:
        r = await anon.get(f"{API}/auth/me")
    assert r.status_code == 401


async def test_login_wrong_password_is_401(transport, owner):
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as anon:
        r = await anon.post(
            f"{API}/auth/login",
            json={"email": owner["email"], "password": "definitely-wrong-1!"},
        )
    assert r.status_code == 401


async def test_duplicate_signup_rejected(client, owner):
    r = await client.post(
        f"{API}/auth/signup",
        json={"email": owner["email"], "password": PASSWORD, "name": "Dup"},
    )
    assert r.status_code == 400
    assert "already exists" in r.json()["detail"]


async def test_refresh_issues_new_access_cookie(client, owner):
    r = await client.post(f"{API}/auth/refresh")
    assert r.status_code == 200
    assert r.json()["user"]["email"] == owner["email"]


async def test_profile_update_persists(client, owner):
    r = await client.patch(f"{API}/auth/me", json={"name": "Pytest Owner Renamed"})
    assert r.status_code == 200
    assert r.json()["name"] == "Pytest Owner Renamed"
    # restore so later assertions against the fixture name can't be surprised
    r = await client.patch(f"{API}/auth/me", json={"name": owner["name"]})
    assert r.status_code == 200
