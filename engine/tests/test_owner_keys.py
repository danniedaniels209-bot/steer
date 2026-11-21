"""Server .env keys belong to the owner only; everyone else must bring their own keys."""

import base64
import io
import json

import httpx
import pytest
import respx
from PIL import Image

from steer.llm import LLMGateway, keys_policy, load_gateway_config
from steer.llm.types import AllProvidersFailed

NIM = "https://integrate.api.nvidia.com/v1"


def body(text="ok"):
    return {"choices": [{"message": {"role": "assistant", "content": text}, "finish_reason": "stop"}], "usage": {}}


@pytest.mark.asyncio
@respx.mock
async def test_ai_keys_only_for_the_owner():
    route = respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=body("hi owner")))
    gw = LLMGateway(load_gateway_config(env={"NIM_API_KEYS": "nvapi-owner"}))
    keys_policy.configure("owner", {"owner-1"})
    r = await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="owner-1")
    assert r.content == "hi owner"
    with pytest.raises(AllProvidersFailed) as exc:
        await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="stranger")
    assert exc.value.code == "no_keys" and "your own" in exc.value.user_message
    assert route.call_count == 1  # the stranger never touched the owner's key
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_images_and_voice_need_own_keys(client, monkeypatch):
    monkeypatch.setenv("NIM_API_KEYS", "nvapi-owner")
    monkeypatch.setenv("GROQ_API_KEYS", "gsk-owner")
    keys_policy.configure("owner", {"someone-else"})  # the test user u1 is NOT the owner
    img = await client.post("/v1/images/generate", json={"prompt": "a leaf"})
    assert img.status_code == 400 and img.json()["detail"]["code"] == "no_keys"
    voice = await client.post("/v1/agent/voice", files={"file": ("v.m4a", b"audio", "audio/mp4")})
    assert voice.status_code == 503 and voice.json()["detail"]["code"] == "voice_unavailable"


@pytest.mark.asyncio
@respx.mock
async def test_owner_tavily_keys_rotate_and_are_private(app, monkeypatch):
    monkeypatch.setenv("TAVILY_API_KEYS", "tvly-a,tvly-b")
    used = []

    def handler(request):
        used.append(json.loads(request.content)["api_key"])
        return httpx.Response(200, json={"results": [{"title": "T", "url": "https://e.x/a", "content": "c"}]})

    respx.post("https://api.tavily.com/search").mock(side_effect=handler)
    svc = app.engines["search"]
    svc.providers = []
    keys_policy.configure("owner", {"owner-1"})
    await svc.search_detailed("q1", user_id="owner-1")
    await svc.search_detailed("q2", user_id="owner-1")
    assert used == ["tvly-a", "tvly-b"]  # rotates between the owner's keys
    out = await svc.search_detailed("q3", user_id="stranger")
    assert used == ["tvly-a", "tvly-b"] and out["results"] == []  # a stranger never uses them


@pytest.mark.asyncio
async def test_key_guides(client):
    from steer.llm.userkeys import KNOWN_PROVIDERS

    g = (await client.get("/v1/ai/key-guides")).json()
    have = {x["provider"] for x in g["guides"]}
    # Every key type a user can add in My AI keys has a guide, plus web search and email app passwords.
    assert set(KNOWN_PROVIDERS) | {"custom", "tavily", "gmail", "outlook"} <= have
    assert set(g["start_with"]) == {"nim", "openrouter", "groq", "tavily"}
    for x in g["guides"]:
        assert x["steps"] and x["where"] and x["needed_for"] and x["cost"], x["provider"]
        assert x["kind"] in {"ai_key", "search_key", "email_password"}
    assert g["uses_owner_keys"] is True  # tests run in "everyone" mode
    one = (await client.get("/v1/ai/key-guides", params={"provider": "Groq"})).json()
    assert one["guide"]["provider"] == "groq" and one["guide"]["key_starts_with"] == "gsk_"
    assert (await client.get("/v1/ai/key-guides", params={"provider": "nope"})).status_code == 404
