"""Gateway tests: key rotation, rate limits, failover, config loading. No network (respx mocks)."""

import httpx
import pytest
import respx

from steer.llm import LLMGateway, Priority, load_gateway_config
from steer.llm.keys import KeyPool, KeyState
from steer.llm.types import AllProvidersFailed, NoKeyAvailable

NIM = "https://integrate.api.nvidia.com/v1"
OR = "https://openrouter.ai/api/v1"


def chat_body(text="hi"):
    return {"choices": [{"message": {"role": "assistant", "content": text}, "finish_reason": "stop"}], "usage": {"total_tokens": 5}}


def make_gateway(env, path=None):
    return LLMGateway(load_gateway_config(path, env=env))


def test_config_from_env_multiple_keys():
    cfg = load_gateway_config(env={"NIM_API_KEYS": "a,b,c", "OPENROUTER_API_KEYS": "x"})
    assert [k.key_id for k in cfg.providers["nim"].keys] == ["nim-env-1", "nim-env-2", "nim-env-3"]
    assert cfg.providers["nim"].keys[0].rpm == 40
    assert len(cfg.providers["openrouter"].keys) == 1
    assert cfg.routes["smart"][0].provider == "nim"


def test_config_file_merges_and_adds_provider(tmp_path):
    f = tmp_path / "providers.json"
    f.write_text(
        '{"providers":[{"name":"nim","keys":[{"id":"nim-file","env":"K2","rpm":10}]},'
        '{"name":"local","base_url":"http://x/v1","keys":[{"id":"l","key":"k"}]}],'
        '"routes":{"smart":[{"provider":"local","model":"m"}]}}'
    )
    cfg = load_gateway_config(f, env={"NIM_API_KEYS": "a", "K2": "b"})
    assert [k.key_id for k in cfg.providers["nim"].keys] == ["nim-env-1", "nim-file"]
    assert cfg.providers["local"].base_url == "http://x/v1"
    assert cfg.routes["smart"][0].provider == "local"


def test_config_skips_keys_with_missing_env(tmp_path):
    f = tmp_path / "p.json"
    f.write_text('{"providers":[{"name":"nim","keys":[{"env":"MISSING"}]}]}')
    cfg = load_gateway_config(f, env={})
    assert cfg.providers["nim"].keys == []


@pytest.mark.asyncio
async def test_pool_rotates_least_recently_used():
    t = [0.0]
    pool = KeyPool("p", [KeyState("k1", "s1", 60), KeyState("k2", "s2", 60)], clock=lambda: t[0])
    first = await pool.acquire()
    t[0] += 1
    second = await pool.acquire()
    t[0] += 1
    third = await pool.acquire()
    # Both keys get used before any key is reused.
    assert {first.key_id, second.key_id} == {"k1", "k2"}
    assert third.key_id == first.key_id


@pytest.mark.asyncio
async def test_pool_background_keeps_reserve_for_interactive():
    t = [0.0]
    pool = KeyPool("p", [KeyState("k1", "s1", 10)], interactive_reserve=0.5, clock=lambda: t[0])
    # Background may use tokens only above the reserve of 5: 10 -> 6 (5 calls), then it must wait.
    for _ in range(5):
        await pool.acquire(Priority.BACKGROUND, max_wait_s=0)
    with pytest.raises(NoKeyAvailable):
        await pool.acquire(Priority.BACKGROUND, max_wait_s=0)
    # Interactive still works.
    assert (await pool.acquire(Priority.INTERACTIVE, max_wait_s=0)).key_id == "k1"


@pytest.mark.asyncio
async def test_pool_raises_when_wait_exceeds_limit():
    t = [0.0]
    pool = KeyPool("p", [KeyState("k1", "s1", 1)], clock=lambda: t[0])
    await pool.acquire(max_wait_s=0)
    with pytest.raises(NoKeyAvailable):
        await pool.acquire(max_wait_s=1)  # next token in 60s


@pytest.mark.asyncio
@respx.mock
async def test_chat_rate_limit_rotates_to_second_key():
    seen = []

    def handler(request):
        seen.append(request.headers["authorization"])
        if request.headers["authorization"] == "Bearer k1":
            return httpx.Response(429, json={"error": "slow down"}, headers={"retry-after": "5"})
        return httpx.Response(200, json=chat_body("from k2"))

    respx.post(f"{NIM}/chat/completions").mock(side_effect=handler)
    gw = make_gateway({"NIM_API_KEYS": "k1,k2"})
    r = await gw.chat([{"role": "user", "content": "x"}], model="smart")
    assert r.content == "from k2" and r.key_id == "nim-env-2"
    assert gw.pools["nim"].status()[0]["cooling_down_s"] > 0
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_chat_fails_over_to_openrouter_when_nim_down():
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(503, text="down"))
    respx.post(f"{OR}/chat/completions").mock(return_value=httpx.Response(200, json=chat_body("or")))
    gw = make_gateway({"NIM_API_KEYS": "k1", "OPENROUTER_API_KEYS": "o1"})
    r = await gw.chat([{"role": "user", "content": "x"}], model="smart")
    assert r.provider == "openrouter" and r.content == "or"
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_invalid_key_is_disabled():
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(401, text="bad key"))
    gw = make_gateway({"NIM_API_KEYS": "k1"})
    with pytest.raises(AllProvidersFailed) as exc:
        await gw.chat([{"role": "user", "content": "x"}], model="smart")
    assert "key rejected" in str(exc.value)
    assert gw.pools["nim"].status()[0]["disabled"]
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_tool_calls_are_parsed():
    body = {
        "choices": [{"message": {"role": "assistant", "content": None, "tool_calls": [
            {"id": "c1", "type": "function", "function": {"name": "tasks_add", "arguments": '{"title": "Pay rent"}'}}
        ]}, "finish_reason": "tool_calls"}],
        "usage": {},
    }
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=body))
    gw = make_gateway({"NIM_API_KEYS": "k1"})
    r = await gw.chat([{"role": "user", "content": "x"}], tools=[{"type": "function", "function": {"name": "tasks_add"}}])
    assert r.tool_calls[0].name == "tasks_add" and r.tool_calls[0].arguments == {"title": "Pay rent"}
    assert r.assistant_message()["tool_calls"][0]["id"] == "c1"
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_embed_sends_input_type_for_nim():
    route = respx.post(f"{NIM}/embeddings").mock(
        return_value=httpx.Response(200, json={"data": [{"index": 1, "embedding": [2.0]}, {"index": 0, "embedding": [1.0]}]})
    )
    gw = make_gateway({"NIM_API_KEYS": "k1"})
    r = await gw.embed(["a", "b"], input_type="query")
    assert r.vectors == [[1.0], [2.0]]
    import json

    sent = json.loads(route.calls[0].request.content)
    assert sent["input_type"] == "query" and sent["truncate"] == "END"
    await gw.aclose()


def test_resolve_explicit_provider_model():
    gw = make_gateway({"NIM_API_KEYS": "k1"})
    t = gw.resolve("nim:some/model")
    assert t[0].model == "some/model"
    with pytest.raises(ValueError):
        gw.resolve("nope")


# ---- per-user provider keys ----

@pytest.mark.asyncio
@respx.mock
async def test_user_key_is_tried_before_shared_keys():
    from steer.llm import UserKey

    seen = []

    def handler(request):
        seen.append((str(request.url.host), request.headers["authorization"]))
        return httpx.Response(200, json=chat_body("ok"))

    respx.post("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions").mock(side_effect=handler)
    respx.post(f"{NIM}/chat/completions").mock(side_effect=handler)
    gw = make_gateway({"NIM_API_KEYS": "shared"})

    async def keys(user_id):
        return [UserKey(provider="gemini", secret="user-gemini")] if user_id == "u1" else []

    gw.set_key_provider(keys)
    r = await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="u1")
    assert r.provider == "gemini" and r.model == "gemini-2.5-pro" and r.key_id.startswith("user-gemini")
    assert seen[0][1] == "Bearer user-gemini"
    # another user without keys falls through to the shared NIM key
    r2 = await gw.chat([{"role": "user", "content": "x"}], model="smart", user_id="u2")
    assert r2.provider == "nim" and seen[-1][1] == "Bearer shared"
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_user_key_failure_falls_back_to_shared():
    from steer.llm import UserKey

    respx.post("https://api.openai.com/v1/chat/completions").mock(return_value=httpx.Response(401, text="bad"))
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=chat_body("shared ok")))
    gw = make_gateway({"NIM_API_KEYS": "shared"})
    gw.set_key_provider(lambda uid: _aret([UserKey(provider="openai", secret="k", models={"fast": "gpt-x"})]))
    r = await gw.chat([{"role": "user", "content": "x"}], model="fast", user_id="u1")
    assert r.provider == "nim" and r.content == "shared ok"
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_explicit_provider_model_with_only_user_key():
    from steer.llm import UserKey

    respx.post("https://api.groq.com/openai/v1/chat/completions").mock(return_value=httpx.Response(200, json=chat_body("groq")))
    gw = make_gateway({"NIM_API_KEYS": "shared"})
    gw.set_key_provider(lambda uid: _aret([UserKey(provider="groq", secret="g")]))
    r = await gw.chat([{"role": "user", "content": "x"}], model="groq:llama-3.3-70b-versatile", user_id="u1")
    assert r.provider == "groq" and r.content == "groq"
    # no user: provider unknown -> all targets fail
    with pytest.raises(AllProvidersFailed):
        await gw.chat([{"role": "user", "content": "x"}], model="groq:llama-3.3-70b-versatile")
    await gw.aclose()


async def _aret(v):
    return v


@pytest.mark.asyncio
@respx.mock
async def test_test_user_key_uses_only_that_key():
    from steer.llm import UserKey

    seen = []
    respx.post("https://api.openai.com/v1/chat/completions").mock(side_effect=lambda r: (seen.append(r.headers["authorization"]), httpx.Response(200, json=chat_body("ok")))[1])
    nim = respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=chat_body("no")))
    gw = make_gateway({"NIM_API_KEYS": "shared"})
    r = await gw.test_user_key(UserKey(provider="openai", secret="sk-test"))
    assert r.content == "ok" and seen == ["Bearer sk-test"] and not nim.called
    respx.post("https://api.openai.com/v1/chat/completions").mock(return_value=httpx.Response(401, text="bad"))
    with pytest.raises(AllProvidersFailed):
        await gw.test_user_key(UserKey(provider="openai", secret="sk-bad"))
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_secret_redacted_in_200_error_body():
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json={"error": {"message": "bad key nvapi-SECRET123 rejected"}}))
    gw = make_gateway({"NIM_API_KEYS": "nvapi-SECRET123"})
    with pytest.raises(AllProvidersFailed) as exc:
        await gw.chat([{"role": "user", "content": "x"}])
    assert "nvapi-SECRET123" not in str(exc.value) and "[redacted]" in str(exc.value)
    await gw.aclose()


@pytest.mark.asyncio
@respx.mock
async def test_implicit_user_scope_uses_byok_for_direct_calls():
    from steer.llm import UserKey
    from steer.llm.context import current_user_id, user_scope

    respx.post("https://api.groq.com/openai/v1/chat/completions").mock(return_value=httpx.Response(200, json=chat_body("groq")))
    respx.post(f"{NIM}/chat/completions").mock(return_value=httpx.Response(200, json=chat_body("shared")))
    gw = make_gateway({"NIM_API_KEYS": "shared"})
    gw.set_key_provider(lambda uid: _aret([UserKey(provider="groq", secret="g", models={"fast": "llama"})] if uid == "u1" else []))
    assert current_user_id() is None
    with user_scope("u1"):
        r = await gw.chat([{"role": "user", "content": "x"}], model="fast")  # no user_id passed
    assert r.provider == "groq"
    assert current_user_id() is None  # scope restored
    r2 = await gw.chat([{"role": "user", "content": "x"}], model="fast")
    assert r2.provider == "nim"
    with user_scope("u1"):
        r3 = await gw.chat([{"role": "user", "content": "x"}], model="fast", user_id="u2")  # explicit wins
    assert r3.provider == "nim"
    await gw.aclose()
