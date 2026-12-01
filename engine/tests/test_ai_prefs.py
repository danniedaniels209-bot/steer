"""Choose any model by ID, key priority, own-keys-only, and listing a provider's models. No real network."""

import json

import httpx
import pytest
import respx

from steer.llm import LLMGateway, UserKey, load_gateway_config
from steer.llm.prefs import set_prefs, validate_model
from steer.llm.types import AllProvidersFailed

NIM = "https://integrate.api.nvidia.com/v1"
OR = "https://openrouter.ai/api/v1"


def body(text="ok"):
    return {"choices": [{"message": {"role": "assistant", "content": text}, "finish_reason": "stop"}], "usage": {}}


async def _ret(v):
    return v


def test_model_id_validation():
    assert validate_model("openrouter:anthropic/claude-sonnet-4") == "openrouter:anthropic/claude-sonnet-4"
    assert validate_model("nim:meta/llama-3.3-70b-instruct") == "nim:meta/llama-3.3-70b-instruct"
    assert validate_model("gemini:gemini-2.5-pro") == "gemini:gemini-2.5-pro"
    assert validate_model("") is None
    for bad in ("claude", "openrouter:", ":model", "Open Router:x", "openrouter:has space"):
        with pytest.raises(ValueError):
            validate_model(bad)


@pytest.mark.asyncio
@respx.mock
async def test_preferred_model_goes_first_on_shared_key(app):
    seen = []
    respx.post(f"{OR}/chat/completions").mock(side_effect=lambda r: (seen.append(json.loads(r.content)["model"]), httpx.Response(200, json=body("or")))[1])
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=body("nim")))
    gw = LLMGateway(load_gateway_config(env={"NIM_API_KEYS": "n1", "OPENROUTER_API_KEYS": "o1"}))
    gw.set_prefs_source(app.db.session_factory)
    async with app.db.session_factory() as s:
        await set_prefs(s, "u1", {"fast": "openrouter:anthropic/claude-sonnet-4"})
        await s.commit()
    r = await gw.chat([{"role": "user", "content": "x"}], model="fast", user_id="u1")
    assert r.provider == "openrouter" and seen == ["anthropic/claude-sonnet-4"]
    r2 = await gw.chat([{"role": "user", "content": "x"}], model="fast", user_id="someone-else")
    assert r2.provider == "nim"  # no preference -> normal route
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_preferred_model_on_users_own_key_and_priority(app):
    seen = []
    respx.post("https://api.groq.com/openai/v1/chat/completions").mock(side_effect=lambda r: (seen.append(("groq", r.headers["authorization"])), httpx.Response(200, json=body("g")))[1])
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=body("nim")))
    gw = LLMGateway(load_gateway_config(env={"NIM_API_KEYS": "n1"}))
    gw.set_prefs_source(app.db.session_factory)
    keys = [UserKey(provider="groq", secret="g-second", priority=20), UserKey(provider="groq", secret="g-first", priority=5)]
    gw.set_key_provider(lambda uid: _ret(keys if uid == "u1" else []))
    async with app.db.session_factory() as s:
        await set_prefs(s, "u1", {"smart": "groq:moonshotai/kimi-k2-instruct"})
        await s.commit()
    r = await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="u1")
    assert r.provider == "groq" and seen[0] == ("groq", "Bearer g-first")  # lower priority number leads
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_own_keys_only_never_uses_shared(app):
    respx.post("https://api.groq.com/openai/v1/chat/completions").mock(return_value=httpx.Response(401, text="bad"))
    shared = respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=body("nim")))
    gw = LLMGateway(load_gateway_config(env={"NIM_API_KEYS": "n1"}))
    gw.set_prefs_source(app.db.session_factory)
    gw.set_key_provider(lambda uid: _ret([UserKey(provider="groq", secret="g")]))
    async with app.db.session_factory() as s:
        await set_prefs(s, "u1", {"smart": "groq:llama-3.3-70b-versatile", "own_keys_only": True})
        await s.commit()
    with pytest.raises(AllProvidersFailed):
        await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="u1")
    assert not shared.called
    await gw.aclose()


@pytest.mark.asyncio
async def test_preferences_api(client):
    assert (await client.get("/v1/ai/preferences")).json()["own_keys_only"] is False
    bad = await client.put("/v1/ai/preferences", json={"smart": "not a model"})
    assert bad.status_code == 422
    ok = await client.put("/v1/ai/preferences", json={"smart": "openrouter:anthropic/claude-sonnet-4", "own_keys_only": True})
    assert ok.status_code == 200 and ok.json() == {"smart": "openrouter:anthropic/claude-sonnet-4", "fast": None, "embed": None,
                                                   "own_keys_only": True, "natural_voice": False,
                                                   "image": {"provider": None, "models": {}, "keys": {}, "fallback": True}}
    cleared = await client.put("/v1/ai/preferences", json={"smart": None})
    assert cleared.json()["smart"] is None


@pytest.mark.asyncio
@respx.mock
async def test_list_models_uses_users_key():
    route = respx.get("https://api.groq.com/openai/v1/models").mock(return_value=httpx.Response(200, json={"data": [{"id": "llama-3.3-70b-versatile"}, {"id": "gemma2-9b-it"}]}))
    gw = LLMGateway(load_gateway_config(env={}))
    gw.set_key_provider(lambda uid: _ret([UserKey(provider="groq", secret="g")]))
    ids = await gw.list_models("groq", "u1")
    assert ids == ["gemma2-9b-it", "llama-3.3-70b-versatile"] and route.calls[0].request.headers["authorization"] == "Bearer g"
    with pytest.raises(ValueError):
        await gw.list_models("mistral", "u1")
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_own_keys_only_also_applies_to_explicit_model_ids(app):
    shared = respx.post(f"{OR}/chat/completions").mock(return_value=httpx.Response(200, json=body("shared")))
    gw = LLMGateway(load_gateway_config(env={"OPENROUTER_API_KEYS": "o1"}))
    gw.set_prefs_source(app.db.session_factory)
    async with app.db.session_factory() as s:
        await set_prefs(s, "u1", {"own_keys_only": True})
        await s.commit()
    with pytest.raises(AllProvidersFailed):
        await gw.chat([{"role": "user", "content": "x"}], model="openrouter:anthropic/claude-sonnet-4", user_id="u1")
    assert not shared.called
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_prefs_failure_fails_closed():
    from steer.llm.prefs import PrefsUnavailable

    shared = respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=body("shared")))
    gw = LLMGateway(load_gateway_config(env={"NIM_API_KEYS": "n1"}))

    async def broken(user_id):
        raise PrefsUnavailable("db down")

    gw.prefs.get = broken
    with pytest.raises(AllProvidersFailed):
        await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="u1")
    assert not shared.called
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_personal_keys_come_before_shared_preferred_model(app):
    seen = []
    respx.post("https://api.groq.com/openai/v1/chat/completions").mock(side_effect=lambda r: (seen.append("groq-own"), httpx.Response(200, json=body("own")))[1])
    respx.post(f"{OR}/chat/completions").mock(side_effect=lambda r: (seen.append("openrouter-shared"), httpx.Response(200, json=body("shared")))[1])
    gw = LLMGateway(load_gateway_config(env={"OPENROUTER_API_KEYS": "o1"}))
    gw.set_prefs_source(app.db.session_factory)
    gw.set_key_provider(lambda uid: _ret([UserKey(provider="groq", secret="g", models={"smart": "llama-3.3-70b-versatile"})]))
    async with app.db.session_factory() as s:
        await set_prefs(s, "u1", {"smart": "openrouter:anthropic/claude-sonnet-4"})  # preferred model is only on a shared key
        await s.commit()
    r = await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="u1")
    assert seen == ["groq-own"] and r.provider == "groq"  # the user's own key wins over the shared preferred model
    await gw.aclose()
