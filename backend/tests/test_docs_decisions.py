from tests.conftest import API


async def test_document_lifecycle(client, workspace):
    ws = workspace["id"]

    r = await client.post(
        f"{API}/docs",
        params={"workspace_id": ws},
        json={"title": "Pytest doc", "content": {"blocks": [{"type": "p", "text": "hi"}]}},
    )
    assert r.status_code == 201, r.text
    doc = r.json()
    assert doc["title"] == "Pytest doc"

    r = await client.patch(f"{API}/docs/{doc['id']}", json={"title": "Pytest doc v2"})
    assert r.status_code == 200
    assert r.json()["title"] == "Pytest doc v2"

    r = await client.get(f"{API}/docs", params={"workspace_id": ws})
    assert r.status_code == 200
    assert any(d["id"] == doc["id"] for d in r.json())

    r = await client.delete(f"{API}/docs/{doc['id']}")
    assert r.status_code == 204
    r = await client.get(f"{API}/docs/{doc['id']}")
    assert r.status_code == 404


async def test_decision_lifecycle(client, workspace):
    ws = workspace["id"]

    r = await client.post(
        f"{API}/decisions",
        params={"workspace_id": ws},
        json={"title": "Pytest decision", "category": "Engineering"},
    )
    assert r.status_code == 201, r.text
    decision = r.json()
    assert decision["status"] == "proposed"
    # manual creations get a default source label
    assert decision["source"].get("kind") == "manual"

    r = await client.patch(
        f"{API}/decisions/{decision['id']}", json={"status": "accepted"}
    )
    assert r.status_code == 200
    assert r.json()["status"] == "accepted"

    r = await client.get(
        f"{API}/decisions", params={"workspace_id": ws, "status": "accepted"}
    )
    assert r.status_code == 200
    assert any(d["id"] == decision["id"] for d in r.json())

    r = await client.delete(f"{API}/decisions/{decision['id']}")
    assert r.status_code == 204
