"""Each user brings their own Tavily key; it is used first, falls back to free search, and is explained in plain words."""

import httpx
import pytest
import respx
from cryptography.fernet import Fernet

from steer.search.providers import Result

TAVILY = "https://api.tavily.com/search"
KEY = "tvly-dev-abcdefghijklmnop1234"


def tavily_ok(seen=None):
    def handler(request):
        if seen is not None:
            seen.append(request.content)
        return httpx.Response(200, json={"results": [{"title": "T", "url": "https://example.com/a", "content": "from tavily"}]})
    return handler


@pytest.fixture
def keyed(app):
    app.engines["search"].keys.set_secret(Fernet.generate_key().decode())
    return app


class FreeOnly:
    name = "duckduckgo"

    def __init__(self):
        self.calls = 0

    async def search(self, query, max_results, client):
        self.calls += 1
        return [Result(title="F", url="https://example.com/free", snippet="free", source="duckduckgo")]


@pytest.mark.asyncio
async def test_guide_and_validation(client, keyed):
    g = (await client.get("/v1/search/keys/guide")).json()
    assert g["signup_url"] == "https://app.tavily.com" and len(g["steps"]) == 6 and "1,000" in g["free_plan"]
    assert (await client.get("/v1/search/keys")).json() == {"tavily": None, "storage_available": True, "using": "free"}
    bad = await client.put("/v1/search/keys/tavily", json={"api_key": "sk-not-tavily-key-123"})
    assert bad.status_code == 422 and "tvly-" in bad.json()["detail"]
    assert (await client.put("/v1/search/keys/tavily", json={"api_key": ""})).status_code == 422


@pytest.mark.asyncio
@respx.mock
async def test_save_test_and_use_own_key_first(client, keyed):
    seen = []
    respx.post(TAVILY).mock(side_effect=tavily_ok(seen))
    free = FreeOnly()
    keyed.engines["search"].providers = [free]

    r = await client.put("/v1/search/keys/tavily", json={"api_key": KEY})
    assert r.status_code == 200
    assert r.json()["test"] == {"ok": True, "code": None, "message": "Working"}
    status = (await client.get("/v1/search/keys")).json()
    assert status["using"] == "your_key" and status["tavily"]["key_hint"] == "tvly-…1234" and KEY not in str(status)

    out = (await client.get("/v1/search", params={"q": "lagos printing"})).json()
    assert out["used"] == "your_key" and out["results"][0]["source"] == "tavily" and out["notice"] is None
    assert free.calls == 0 and KEY.encode() in seen[-1]

    # Turned off: free search, with a tip.
    assert (await client.patch("/v1/search/keys/tavily", json={"enabled": False})).json()["enabled"] is False
    out = (await client.get("/v1/search", params={"q": "lagos printing"})).json()
    assert out["used"] == "free" and "Tavily key" in out["notice"]

    assert (await client.delete("/v1/search/keys/tavily")).status_code == 204
    assert (await client.get("/v1/search/keys")).json()["tavily"] is None


@pytest.mark.asyncio
@respx.mock
async def test_used_up_key_falls_back_with_plain_message(client, keyed):
    respx.post(TAVILY).mock(return_value=httpx.Response(432, json={"detail": "limit"}))
    keyed.engines["search"].providers = [FreeOnly()]
    r = await client.put("/v1/search/keys/tavily", json={"api_key": KEY})
    assert r.json()["test"]["ok"] is False and r.json()["test"]["code"] == "usage_limit"
    out = (await client.get("/v1/search", params={"q": "x"})).json()
    assert out["used"] == "free" and out["own_key_error"] == "usage_limit" and "reset on the 1st" in out["notice"]
    assert out["results"][0]["source"] == "duckduckgo"


@pytest.mark.asyncio
@respx.mock
async def test_keys_are_per_user_and_agent_tool_uses_callers_key(client, keyed):
    seen = []
    respx.post(TAVILY).mock(side_effect=tavily_ok(seen))
    free = FreeOnly()
    keyed.engines["search"].providers = [free]
    await client.put("/v1/search/keys/tavily", json={"api_key": KEY, "test": False})

    from steer.llm.context import user_scope

    svc = keyed.engines["search"]
    with user_scope("someone-else"):
        other = await svc.search_detailed("unique query 1")
    assert other["used"] == "free" and free.calls == 1 and not seen  # another user never uses this key

    from .conftest import USER

    with user_scope(USER):  # how agent tools run: inside the caller's user scope
        mine = await svc.search_detailed("unique query 2")
    assert mine["used"] == "your_key" and len(seen) == 1


@pytest.mark.asyncio
async def test_no_server_secret_means_clear_503(client, app):
    app.engines["search"].keys.set_secret("")
    r = await client.put("/v1/search/keys/tavily", json={"api_key": KEY})
    assert r.status_code == 503 and "STEER_SECRET_KEY" in r.json()["detail"]
    out = await app.engines["search"].keys.active_secret("u1")
    assert out is None
