"""Every tool can be used directly by the user, without the AI agent."""

import pytest

from steer.tools.messaging import Draft

from .conftest import USER


@pytest.mark.asyncio
async def test_catalogue_lists_tools_without_agent_only(client, app):
    r = await client.get("/v1/tools")
    body = r.json()
    names = {t["name"] for t in body["tools"]}
    assert "calc_quotation" in names and "time_now" in names and "agent_delegate" not in names
    from steer.api.direct_tools import AGENT_ONLY
    assert body["count"] == len(set(app.registry.names()) - AGENT_ONLY)
    assert not names & AGENT_ONLY
    send = next(t for t in body["tools"] if t["name"] == "message_send")
    assert send["needs_confirmation"] is True and send["inputs"]["required"] == ["draft_id"]
    shop_only = (await client.get("/v1/tools", params={"engine": "tools"})).json()
    assert all(t["engine"] == "tools" for t in shop_only["tools"])


@pytest.mark.asyncio
async def test_run_a_tool_directly_no_ai(client, fake_gateway):
    n = len(fake_gateway.calls)
    r = await client.post("/v1/tools/calc_quotation/run", json={"arguments": {"items": [{"description": "Banner", "quantity": 2, "unit_price": 22500}], "tax_percent": 7.5}})
    assert r.status_code == 200 and r.json()["ok"] is True and r.json()["result"]["total"] == 48375.0
    assert len(fake_gateway.calls) == n  # no AI involved
    r = await client.post("/v1/tools/tasks_add/run", json={"arguments": {"title": "Call Kola"}})
    assert r.json()["result"]["task"]["title"] == "Call Kola"
    acts = (await client.get("/v1/activity")).json()
    assert any(a["kind"] == "tool_executed" for a in acts)


@pytest.mark.asyncio
async def test_validation_and_unknown_tool(client):
    assert (await client.post("/v1/tools/calc_quotation/run", json={"arguments": {"items": [], "bogus": 1}})).status_code == 422
    assert (await client.post("/v1/tools/tasks_add/run", json={"arguments": {}})).status_code == 422
    assert (await client.post("/v1/tools/nope/run", json={"arguments": {}})).status_code == 404
    assert (await client.post("/v1/tools/agent_delegate/run", json={"arguments": {"tasks": []}})).status_code == 404
    bad = await client.post("/v1/tools/calc_quotation/run", json={"arguments": {"items": []}})
    assert bad.status_code == 200 and bad.json()["ok"] is False and "error" in bad.json()["result"]


@pytest.mark.asyncio
async def test_consequential_tool_needs_explicit_confirm(client, app, fake_outbound):
    async with app.db.session_factory() as s:
        d = Draft(user_id=USER, body="hello")
        s.add(d)
        await s.commit()
        draft_id = d.id
    r = await client.post("/v1/tools/message_send/run", json={"arguments": {"draft_id": draft_id}})
    assert r.status_code == 428 and r.json()["detail"]["needs_confirmation"] is True
    async with app.db.session_factory() as s:
        assert (await s.get(Draft, draft_id)).status == "draft"
    r = await client.post("/v1/tools/message_send/run", json={"arguments": {"draft_id": draft_id}, "confirm": True})
    assert r.status_code == 200 and r.json()["ok"] is True
    async with app.db.session_factory() as s:
        assert (await s.get(Draft, draft_id)).status == "sent"
    assert (await app.approvals.list(USER, "pending")) == []  # the user's own action creates no approval
