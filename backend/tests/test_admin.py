import httpx

from tests.conftest import API, BASE, signup


async def test_admin_requires_superadmin(client, owner):
    r = await client.get(f"{API}/admin/stats")
    assert r.status_code == 403


async def test_stats_shape(admin_client, owner, workspace):
    r = await admin_client.get(f"{API}/admin/stats")
    assert r.status_code == 200
    body = r.json()
    # the three pytest accounts exist, so totals are at least that big
    assert body["users_total"] >= 3
    assert body["workspaces_total"] >= 1
    for key in (
        "plan_distribution", "signups_daily", "ai_daily", "revenue",
        "tasks_total", "sessions_active_24h",
    ):
        assert key in body


async def test_users_search_finds_exact_account(admin_client, owner):
    r = await admin_client.get(f"{API}/admin/users", params={"q": owner["email"]})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 1
    assert body["items"][0]["email"] == owner["email"]
    assert body["items"][0]["is_superadmin"] is False


async def test_admin_cannot_demote_or_deactivate_self(admin_client):
    me = (await admin_client.get(f"{API}/auth/me")).json()
    r = await admin_client.patch(
        f"{API}/admin/users/{me['id']}", json={"is_superadmin": False}
    )
    assert r.status_code == 400
    r = await admin_client.patch(
        f"{API}/admin/users/{me['id']}", json={"is_active": False}
    )
    assert r.status_code == 400


async def test_suspended_user_cannot_authenticate(admin_client, transport):
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as victim:
        v = await signup(victim, "Pytest Victim")

        r = await admin_client.patch(
            f"{API}/admin/users/{v['id']}", json={"is_active": False}
        )
        assert r.status_code == 200 and r.json()["is_active"] is False

        r = await victim.get(f"{API}/auth/me")
        assert r.status_code == 401

        # reactivate → access restored
        r = await admin_client.patch(
            f"{API}/admin/users/{v['id']}", json={"is_active": True}
        )
        assert r.status_code == 200
        r = await victim.get(f"{API}/auth/me")
        assert r.status_code == 200


async def test_admin_delete_user(admin_client, transport):
    async with httpx.AsyncClient(transport=transport, base_url=BASE) as victim:
        v = await signup(victim, "Pytest Deletee")

        r = await admin_client.delete(f"{API}/admin/users/{v['id']}")
        assert r.status_code == 204

        r = await victim.get(f"{API}/auth/me")
        assert r.status_code == 401


async def test_workspace_detail_and_plan_change(admin_client, workspace, owner):
    ws_id = workspace["id"]

    r = await admin_client.get(f"{API}/admin/workspaces/{ws_id}")
    assert r.status_code == 200
    detail = r.json()
    assert detail["owner_email"] == owner["email"]
    assert any(m["email"] == owner["email"] and m["role"] == "owner" for m in detail["members"])

    r = await admin_client.patch(f"{API}/admin/workspaces/{ws_id}", json={"plan": "business"})
    assert r.status_code == 200 and r.json()["plan"] == "business"

    r = await admin_client.patch(f"{API}/admin/workspaces/{ws_id}", json={"plan": "platinum"})
    assert r.status_code == 400

    r = await admin_client.patch(f"{API}/admin/workspaces/{ws_id}", json={"plan": "free"})
    assert r.status_code == 200 and r.json()["plan"] == "free"


async def test_owner_role_is_protected(admin_client, workspace, owner):
    r = await admin_client.patch(
        f"{API}/admin/workspaces/{workspace['id']}/members/{owner['id']}",
        json={"role": "member"},
    )
    assert r.status_code == 400
    r = await admin_client.delete(
        f"{API}/admin/workspaces/{workspace['id']}/members/{owner['id']}"
    )
    assert r.status_code == 400


async def test_audit_and_billing_endpoints(admin_client):
    r = await admin_client.get(f"{API}/admin/audit", params={"per_page": 5})
    assert r.status_code == 200
    assert isinstance(r.json()["items"], list)

    r = await admin_client.get(f"{API}/admin/billing", params={"per_page": 5})
    assert r.status_code == 200
    plans = {p["id"] for p in r.json()["plans"]}
    assert plans == {"free", "pro", "business"}


async def test_ai_config(admin_client):
    r = await admin_client.get(f"{API}/admin/ai-config")
    assert r.status_code == 200
    body = r.json()
    assert body["plan_credits"]["free"] > 0
    assert isinstance(body["usage_30d"], list)
