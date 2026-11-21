"""Browser access is off unless the owner lists web addresses in STEER_CORS_ORIGINS."""
import pytest
from httpx import ASGITransport, AsyncClient

from steer.api.server import create_app

PREFLIGHT = {"Origin": "http://localhost:8082", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"}


async def _preflight(app):
    async with AsyncClient(transport=ASGITransport(app=create_app(app)), base_url="http://test") as c:
        return await c.options("/v1/auth/login", headers=PREFLIGHT)


@pytest.mark.asyncio
async def test_no_browser_access_by_default(app):
    r = await _preflight(app)
    assert "access-control-allow-origin" not in r.headers


@pytest.mark.asyncio
async def test_listed_origin_is_allowed_and_others_are_not(app):
    app.settings.cors_origins = "http://localhost:8082/, http://localhost:8081"
    r = await _preflight(app)
    assert r.headers.get("access-control-allow-origin") == "http://localhost:8082"
    assert r.headers.get("access-control-allow-credentials") is None
    async with AsyncClient(transport=ASGITransport(app=create_app(app)), base_url="http://test") as c:
        bad = await c.options("/v1/auth/login", headers={**PREFLIGHT, "Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in bad.headers
