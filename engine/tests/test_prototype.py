"""The design prototype is served by the engine in development only, and its session is handed only to this computer."""

import pytest
from httpx import ASGITransport, AsyncClient


def _web(app, tmp_path, monkeypatch, mode):
    from steer.api.server import create_app

    (tmp_path / "app").mkdir()
    (tmp_path / "app" / "index.html").write_text("<!doctype html><title>STEER</title>", encoding="utf-8")
    monkeypatch.setenv("STEER_PROTOTYPE_DIR", str(tmp_path))
    monkeypatch.setenv("STEER_AUTH_MODE", mode)
    return create_app(app)


@pytest.mark.asyncio
async def test_dev_serves_the_prototype_and_hands_the_session_only_to_this_computer(app, tmp_path, monkeypatch):
    web = _web(app, tmp_path, monkeypatch, "dev")
    local = AsyncClient(transport=ASGITransport(app=web, client=("127.0.0.1", 5000)), base_url="http://127.0.0.1")
    remote = AsyncClient(transport=ASGITransport(app=web, client=("203.0.113.9", 5000)), base_url="http://127.0.0.1")
    async with local, remote:
        page = await local.get("/prototype/app/index.html")
        assert page.status_code == 200 and "STEER" in page.text
        assert page.headers["cache-control"] == "no-store"  # never a stale design file
        session = (await local.get("/prototype-session")).json()
        assert session == {"token": "test-token", "user": "owner"}
        assert (await remote.get("/prototype-session")).status_code == 404  # another machine gets nothing


@pytest.mark.asyncio
async def test_production_has_no_prototype(app, tmp_path, monkeypatch):
    web = _web(app, tmp_path, monkeypatch, "prod")
    async with AsyncClient(transport=ASGITransport(app=web, client=("127.0.0.1", 5000)), base_url="http://127.0.0.1") as c:
        assert (await c.get("/prototype/app/index.html")).status_code == 404
        assert (await c.get("/prototype-session")).status_code == 404
