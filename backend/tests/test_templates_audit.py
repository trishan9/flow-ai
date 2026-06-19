"""Automation template catalogue + platform admin audit trail."""
from tests.conftest import API


async def test_seeded_templates_visible_to_workspace(client, workspace):
    r = await client.get(
        f"{API}/automations/templates", params={"workspace_id": workspace["id"]}
    )
    assert r.status_code == 200
    templates = r.json()
    assert len(templates) >= 4  # migration seeds the starter catalogue
    incident = next(t for t in templates if t["name"] == "Incident triage")
    assert len(incident["nodes"]) == 5
    assert len(incident["edges"]) == 4


async def test_templates_require_membership(outsider_client, workspace):
    r = await outsider_client.get(
        f"{API}/automations/templates", params={"workspace_id": workspace["id"]}
    )
    assert r.status_code == 403


async def test_template_crud_and_publishing(admin_client, client, workspace):
    # create (unpublished changes should not reach workspaces)
    r = await admin_client.post(
        f"{API}/admin/automation-templates",
        json={
            "name": "Pytest template", "description": "created by tests",
            "category": "Testing",
            "nodes": [{"id": "n1", "type": "webhook", "x": 0, "y": 0, "sub": "t", "data": {}}],
            "edges": [],
        },
    )
    assert r.status_code == 201, r.text
    template = r.json()
    assert template["is_active"] is True

    try:
        # visible in the workspace picker while published
        r = await client.get(
            f"{API}/automations/templates", params={"workspace_id": workspace["id"]}
        )
        assert any(t["id"] == template["id"] for t in r.json())

        # unpublish → hidden from workspaces, still listed for admins
        r = await admin_client.patch(
            f"{API}/admin/automation-templates/{template['id']}", json={"is_active": False}
        )
        assert r.status_code == 200 and r.json()["is_active"] is False

        r = await client.get(
            f"{API}/automations/templates", params={"workspace_id": workspace["id"]}
        )
        assert not any(t["id"] == template["id"] for t in r.json())

        r = await admin_client.get(f"{API}/admin/automation-templates")
        assert any(t["id"] == template["id"] for t in r.json())
    finally:
        r = await admin_client.delete(f"{API}/admin/automation-templates/{template['id']}")
        assert r.status_code == 204


async def test_template_endpoints_require_superadmin(client):
    r = await client.get(f"{API}/admin/automation-templates")
    assert r.status_code == 403


async def test_admin_actions_are_audited(admin_client, workspace):
    # a plan change must land in the platform audit trail
    r = await admin_client.patch(
        f"{API}/admin/workspaces/{workspace['id']}", json={"plan": "pro"}
    )
    assert r.status_code == 200
    r = await admin_client.patch(
        f"{API}/admin/workspaces/{workspace['id']}", json={"plan": "free"}
    )
    assert r.status_code == 200

    r = await admin_client.get(f"{API}/admin/audit/platform", params={"per_page": 20})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] >= 1
    entry = next(
        e for e in body["items"]
        if e["action"] == "workspace.updated" and e["target_id"] == workspace["id"]
    )
    assert entry["actor_email"] is not None
    assert "Pytest Workspace" in entry["summary"]

    # searchable
    r = await admin_client.get(
        f"{API}/admin/audit/platform", params={"q": "workspace.updated"}
    )
    assert r.status_code == 200
    assert all("workspace.updated" == e["action"] for e in r.json()["items"])


async def test_platform_audit_requires_superadmin(client):
    r = await client.get(f"{API}/admin/audit/platform")
    assert r.status_code == 403
