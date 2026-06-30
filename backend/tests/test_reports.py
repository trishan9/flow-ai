"""Admin CSV report exports."""
from tests.conftest import API


async def test_users_report_csv(admin_client, owner):
    r = await admin_client.get(f"{API}/admin/reports/users.csv")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert 'attachment; filename="flowai-users-' in r.headers["content-disposition"]
    lines = r.text.strip().splitlines()
    assert lines[0] == "id,email,name,is_active,is_verified,is_superadmin,workspaces,created_at"
    assert any(owner["email"] in line for line in lines[1:])


async def test_workspaces_report_csv(admin_client, workspace):
    r = await admin_client.get(f"{API}/admin/reports/workspaces.csv")
    assert r.status_code == 200
    assert any("Pytest Workspace" in line for line in r.text.splitlines())


async def test_usage_report_csv_with_range(admin_client):
    r = await admin_client.get(f"{API}/admin/reports/usage.csv", params={"days": 7})
    assert r.status_code == 200
    assert r.text.splitlines()[0] == "date,workspace,feature,credits,requests,tokens"


async def test_reports_require_superadmin(client, owner):
    r = await client.get(f"{API}/admin/reports/users.csv")
    assert r.status_code == 403


async def test_exports_are_audited(admin_client):
    r = await admin_client.get(f"{API}/admin/reports/payments.csv")
    assert r.status_code == 200
    r = await admin_client.get(
        f"{API}/admin/audit/platform", params={"q": "report.exported", "per_page": 5}
    )
    assert r.status_code == 200
    items = r.json()["items"]
    assert any("payments report" in e["summary"] for e in items)
