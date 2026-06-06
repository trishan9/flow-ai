from tests.conftest import API


async def test_channel_and_messages(client, workspace):
    ws = workspace["id"]

    r = await client.post(
        f"{API}/chat/channels",
        params={"workspace_id": ws},
        json={"name": "pytest-channel", "description": "test channel"},
    )
    assert r.status_code == 201, r.text
    channel = r.json()
    assert channel["kind"] == "channel"

    r = await client.get(f"{API}/chat/channels", params={"workspace_id": ws})
    assert r.status_code == 200
    assert any(c["id"] == channel["id"] for c in r.json())

    r = await client.post(
        f"{API}/chat/channels/{channel['id']}/messages",
        json={"content": "hello from pytest"},
    )
    assert r.status_code == 201, r.text
    message = r.json()
    assert message["content"] == "hello from pytest"

    r = await client.get(f"{API}/chat/channels/{channel['id']}/messages")
    assert r.status_code == 200
    assert any(m["id"] == message["id"] for m in r.json())


async def test_empty_message_rejected(client, workspace):
    ws = workspace["id"]
    r = await client.get(f"{API}/chat/channels", params={"workspace_id": ws})
    channel_id = r.json()[0]["id"]

    r = await client.post(
        f"{API}/chat/channels/{channel_id}/messages", json={"content": "   "}
    )
    assert r.status_code == 422


async def test_outsider_cannot_read_channel(client, outsider_client, workspace):
    ws = workspace["id"]
    r = await outsider_client.get(f"{API}/chat/channels", params={"workspace_id": ws})
    assert r.status_code == 403

    r = await client.get(f"{API}/chat/channels", params={"workspace_id": ws})
    channel_id = r.json()[0]["id"]
    r = await outsider_client.get(f"{API}/chat/channels/{channel_id}/messages")
    assert r.status_code == 403
