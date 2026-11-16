"""Every feature has its own button endpoint that works with no AI involved."""

import pytest

from steer.api.feature_routes import FEATURES


@pytest.mark.asyncio
async def test_every_feature_endpoint_points_at_a_real_tool(app):
    missing = [t for _, t, _ in FEATURES if app.registry.get(t) is None]
    assert missing == []
    paths = [p for p, _, _ in FEATURES]
    assert len(paths) == len(set(paths))


@pytest.mark.asyncio
async def test_calculators_work_from_a_button(client):
    r = await client.post("/v1/money/loan", json={"principal": 120000, "annual_rate_pct": 0, "months": 12})
    assert r.status_code == 200 and r.json()["ok"] is True
    assert "10000" in str(r.json()["result"]).replace(",", "")

    r = await client.post("/v1/calc/split-bill", json={"total": 12000, "people": ["Dan", "Kemi", "Tunde"]})
    assert r.status_code == 200 and "4000" in str(r.json()["result"]).replace(",", "")

    r = await client.post("/v1/time/convert", json={"datetime": "2026-11-14T09:00", "from_timezone": "Africa/Lagos", "to_timezone": "Asia/Tokyo"})
    assert r.status_code == 200 and "17:00" in str(r.json()["result"])


@pytest.mark.asyncio
async def test_bad_inputs_and_confirmation(client):
    assert (await client.post("/v1/money/loan", json={"principal": 1})).status_code == 422  # missing inputs
    assert (await client.post("/v1/money/loan", json={"principal": 1, "annual_rate_pct": 1, "months": 1, "x": 1})).status_code == 422

    need = await client.post("/v1/messages/send", json={"draft_id": "nope"})
    assert need.status_code == 428 and need.json()["detail"]["needs_confirmation"] is True
    confirmed = await client.post("/v1/messages/send?confirm=true", json={"draft_id": "nope"})
    assert confirmed.status_code == 200 and confirmed.json()["ok"] is False  # ran, and reported "draft not found"


@pytest.mark.asyncio
async def test_feature_endpoints_need_sign_in(app):
    import httpx

    from steer.api.server import create_app

    web = create_app(app)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web), base_url="http://t") as anon:
        assert (await anon.post("/v1/money/loan", json={})).status_code == 401


@pytest.mark.asyncio
async def test_send_fails_closed_without_a_delivery_engine(client, app):
    app.engines.pop("outbound", None)
    r = await client.post("/v1/messages/send?confirm=true", json={"draft_id": "anything"})
    assert r.status_code == 200 and r.json()["ok"] is False
    assert "nothing was sent" in str(r.json()["result"])
