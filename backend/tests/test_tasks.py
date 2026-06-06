from tests.conftest import API


async def test_task_lifecycle(client, workspace):
    ws = workspace["id"]

    # create
    r = await client.post(
        f"{API}/tasks",
        params={"workspace_id": ws},
        json={"name": "Pytest task", "priority": "High"},
    )
    assert r.status_code == 201, r.text
    task = r.json()
    assert task["status"] == "todo"
    assert task["priority"] == "High"

    # appears in listing
    r = await client.get(f"{API}/tasks", params={"workspace_id": ws})
    assert r.status_code == 200
    assert any(t["id"] == task["id"] for t in r.json())

    # status transition
    r = await client.patch(f"{API}/tasks/{task['id']}", json={"status": "completed"})
    assert r.status_code == 200
    assert r.json()["status"] == "completed"

    # comment
    r = await client.post(
        f"{API}/tasks/{task['id']}/comments", json={"text": "pytest was here"}
    )
    assert r.status_code == 200
    assert any(c.get("text") == "pytest was here" for c in r.json()["comments"])

    # delete → gone
    r = await client.delete(f"{API}/tasks/{task['id']}")
    assert r.status_code == 204
    r = await client.get(f"{API}/tasks/{task['id']}")
    assert r.status_code == 404


async def test_status_filter(client, workspace):
    ws = workspace["id"]
    r = await client.post(
        f"{API}/tasks", params={"workspace_id": ws}, json={"name": "Pytest open task"}
    )
    assert r.status_code == 201
    open_task = r.json()

    r = await client.get(f"{API}/tasks", params={"workspace_id": ws, "status": "completed"})
    assert r.status_code == 200
    assert all(t["status"] == "completed" for t in r.json())
    assert not any(t["id"] == open_task["id"] for t in r.json())

    r = await client.delete(f"{API}/tasks/{open_task['id']}")
    assert r.status_code == 204


async def test_outsider_cannot_touch_task(client, outsider_client, workspace):
    ws = workspace["id"]
    r = await client.post(
        f"{API}/tasks", params={"workspace_id": ws}, json={"name": "Pytest private task"}
    )
    assert r.status_code == 201
    task = r.json()
    try:
        r = await outsider_client.get(f"{API}/tasks/{task['id']}")
        assert r.status_code == 403
        r = await outsider_client.delete(f"{API}/tasks/{task['id']}")
        assert r.status_code == 403
    finally:
        r = await client.delete(f"{API}/tasks/{task['id']}")
        assert r.status_code == 204
