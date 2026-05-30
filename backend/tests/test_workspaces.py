from tests.conftest import API


async def test_create_returns_owner_role_and_invite_code(workspace):
    assert workspace["role"] == "owner"
    assert workspace["plan"] in ("free", "pro", "business")
    assert workspace["invite_code"]


async def test_workspace_appears_in_listing(client, workspace):
    r = await client.get(f"{API}/workspaces")
    assert r.status_code == 200
    assert any(w["id"] == workspace["id"] for w in r.json())


async def test_members_lists_owner(client, owner, workspace):
    r = await client.get(f"{API}/workspaces/{workspace['id']}/members")
    assert r.status_code == 200
    members = r.json()
    assert len(members) == 1
    assert members[0]["user_id"] == owner["id"]
    assert members[0]["role"] == "owner"


async def test_non_member_gets_403(outsider_client, workspace):
    r = await outsider_client.get(f"{API}/workspaces/{workspace['id']}/members")
    assert r.status_code == 403


async def test_project_crud(client, workspace):
    r = await client.post(
        f"{API}/workspaces/{workspace['id']}/projects",
        json={"name": "Pytest Project", "color": "#2563eb"},
    )
    assert r.status_code == 201, r.text
    project = r.json()

    r = await client.get(f"{API}/workspaces/{workspace['id']}/projects")
    assert r.status_code == 200
    assert any(p["id"] == project["id"] for p in r.json())

    r = await client.patch(
        f"{API}/projects/{project['id']}", json={"name": "Pytest Project v2"}
    )
    assert r.status_code == 200
    assert r.json()["name"] == "Pytest Project v2"

    r = await client.delete(f"{API}/projects/{project['id']}")
    assert r.status_code == 204


async def test_invite_code_endpoint(client, workspace):
    r = await client.get(f"{API}/workspaces/{workspace['id']}/invites")
    assert r.status_code == 200
    assert r.json()["invite_code"] == workspace["invite_code"]
