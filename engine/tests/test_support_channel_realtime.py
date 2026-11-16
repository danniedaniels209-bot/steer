import asyncio
import json
from contextlib import asynccontextmanager

from fastapi import WebSocket

from steer.support_channels.realtime import support_socket
from tests.test_support_channels import channel_env, channels


@asynccontextmanager
async def connection(app, public_key, token, origin="https://shop.example"):
    incoming, outgoing = asyncio.Queue(), asyncio.Queue()
    web = type("App", (), {"state": type("State", (), {"ctx": app})()})()
    socket = WebSocket({"type": "websocket", "path": f"/pub/support/{public_key}/ws", "query_string": b"",
        "headers": [(b"origin", origin.encode())], "client": ("127.0.0.1", 1234), "server": ("test", 80), "scheme": "ws", "app": web}, incoming.get, outgoing.put)
    await incoming.put({"type": "websocket.connect"})
    await incoming.put({"type": "websocket.receive", "text": json.dumps({"type": "auth", "visitor_token": token})})
    task = asyncio.create_task(support_socket(socket, public_key))
    assert (await asyncio.wait_for(outgoing.get(), 5))["type"] == "websocket.accept"
    try:
        yield outgoing
    finally:
        if not task.done():
            await incoming.put({"type": "websocket.disconnect", "code": 1000})
        await asyncio.wait_for(task, 5)


async def read(queue):
    frame = await asyncio.wait_for(queue.get(), 5)
    return json.loads(frame["text"]) if frame["type"] == "websocket.send" else frame


async def test_visitor_stream_is_scoped_and_never_includes_staff_notes(channels):
    app, client, _, ws, _, _ = channels
    await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"allowed_origins": ["https://shop.example"]})
    prefix = "/pub/support/" + ws["public_key"]
    token = (await client.post(prefix + "/start", json={})).json()["visitor_token"]
    result = await client.post(prefix + "/messages", json={"text": "Human please"}, headers={"X-Visitor-Token": token})
    assert result.status_code == 200
    tickets = (await client.get(f"/v1/support/workspaces/{ws['id']}/tickets")).json()
    assert (await client.post(f"/v1/support/workspaces/{ws['id']}/tickets/{tickets[0]['id']}/reply",
        json={"body": "PRIVATE STAFF NOTE", "internal": True})).status_code == 201
    async with connection(app, ws["public_key"], token) as queue:
        assert (await read(queue))["type"] == "auth.ok"
        history = await read(queue)
        assert history["type"] == "support.history" and history["messages"]
        assert "PRIVATE STAFF NOTE" not in json.dumps(history)
        assert all("staff_user_id" not in message and "meta" not in message for message in history["messages"])
    other = (await client.post("/v1/support/workspaces", json={"name": "Other business"})).json()
    async with connection(app, other["public_key"], token) as queue:
        assert (await read(queue))["type"] == "websocket.close"
    async with connection(app, ws["public_key"], token, origin="https://wrong.example") as queue:
        assert (await read(queue))["type"] == "websocket.close"


async def test_visitor_cors_only_allows_business_origins_and_headers(channels):
    _, client, _, ws, _, _ = channels
    await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"allowed_origins": ["https://shop.example"]})
    path = "/pub/support/" + ws["public_key"] + "/messages"
    response = await client.options(path, headers={"Origin": "https://shop.example",
        "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,x-visitor-token"})
    assert response.status_code == 204 and response.headers["access-control-allow-origin"] == "https://shop.example"
    assert "access-control-allow-credentials" not in response.headers
    wrong = await client.options(path, headers={"Origin": "https://wrong.example", "Access-Control-Request-Method": "POST"})
    assert wrong.status_code == 403 and "access-control-allow-origin" not in wrong.headers
    staff = await client.get(f"/v1/support/workspaces/{ws['id']}", headers={"Origin": "https://shop.example"})
    assert "access-control-allow-origin" not in staff.headers
