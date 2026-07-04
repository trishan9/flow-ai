"""Platform settings must actually change behaviour, not just persist."""
import httpx

from tests.conftest import API, BASE, PASSWORD, unique_email


async def test_public_status_shape(client):
    r = await client.get(f"{API}/platform/status")
    assert r.status_code == 200
    body = r.json()
    assert isinstance(body["signups_enabled"], bool)
    assert isinstance(body["maintenance_message"], str)


async def test_signup_gate_blocks_registration(admin_client, transport):
    try:
        r = await admin_client.put(
            f"{API}/admin/settings", json={"signups_enabled": False}
        )
        assert r.status_code == 200 and r.json()["signups_enabled"] is False

        async with httpx.AsyncClient(transport=transport, base_url=BASE) as anon:
            r = await anon.post(
                f"{API}/auth/signup",
                json={"email": unique_email(), "password": PASSWORD, "name": "Gated"},
            )
        assert r.status_code == 403
        assert "disabled" in r.json()["detail"]
    finally:
        r = await admin_client.put(
            f"{API}/admin/settings", json={"signups_enabled": True}
        )
        assert r.status_code == 200 and r.json()["signups_enabled"] is True


async def test_default_plan_applies_to_new_workspaces(admin_client, client, owner):
    ws_id = None
    try:
        r = await admin_client.put(f"{API}/admin/settings", json={"default_plan": "pro"})
        assert r.status_code == 200 and r.json()["default_plan"] == "pro"

        r = await client.post(f"{API}/workspaces", json={"name": "Pytest Promo WS"})
        assert r.status_code == 201, r.text
        ws = r.json()
        ws_id = ws["id"]
        assert ws["plan"] == "pro"
    finally:
        r = await admin_client.put(f"{API}/admin/settings", json={"default_plan": "free"})
        assert r.status_code == 200
        if ws_id:
            r = await client.delete(f"{API}/workspaces/{ws_id}")
            assert r.status_code == 204


async def test_unknown_default_plan_rejected(admin_client):
    r = await admin_client.put(f"{API}/admin/settings", json={"default_plan": "platinum"})
    assert r.status_code == 400


async def test_settings_cache_is_write_consistent(admin_client, client):
    """Reads are cached in-process, but a write must be visible immediately."""
    try:
        r = await admin_client.put(
            f"{API}/admin/settings", json={"maintenance_message": "cache probe"}
        )
        assert r.status_code == 200
        # public status flows through the same cached read path
        r = await client.get(f"{API}/platform/status")
        assert r.json()["maintenance_message"] == "cache probe"
    finally:
        r = await admin_client.put(f"{API}/admin/settings", json={"maintenance_message": ""})
        assert r.status_code == 200
    r = await client.get(f"{API}/platform/status")
    assert r.json()["maintenance_message"] == ""
