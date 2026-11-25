import json
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from cryptography.fernet import Fernet
from sqlalchemy import select

from steer.auth.provider_keys import ProviderKeyStore, validate_endpoint
from steer.auth.models import ProviderKey
from steer.llm import LLMGateway
from steer.llm.providers import GatewayConfig, KeyConfig, ProviderConfig, RouteTarget
from steer.llm.userkeys import UserKeyCache

SECRET = "sk-synthetic-private-provider-key-ABCD"
PASSWORD = "a sufficiently long test password"


@pytest.fixture(autouse=True)
def key_environment(monkeypatch, fake_gateway):
    monkeypatch.setenv("STEER_AUTH_MODE", "dev")
    monkeypatch.setenv("STEER_JWT_SECRET", "provider-tests-only-signing-key-at-least-32-bytes")
    monkeypatch.setenv("STEER_SECRET_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("STEER_PROVIDER_BASE_URL_ALLOWLIST", "")
    fake_gateway.user_keys = UserKeyCache()

    def register(provider):
        fake_gateway.user_keys = UserKeyCache(provider)

    fake_gateway.set_key_provider = register


async def account(client, email="owner@example.com"):
    response = await client.post("/v1/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201, response.text
    data = response.json()
    return data["user"]["id"], {"Authorization": "Bearer " + data["access_token"]}


async def add(client, headers, **overrides):
    return await client.post("/v1/providers/keys", headers=headers,
                             json={"provider": "openai", "secret": SECRET, "label": "Work", **overrides})


async def test_key_encryption_public_metadata_and_callback(app, client):
    user_id, headers = await account(client)
    response = await add(client, headers, rpm=12, models={"fast": "test-model"})
    assert response.status_code == 201, response.text
    assert response.headers["cache-control"] == "no-store"
    meta = response.json()
    assert meta["last4"] == "ABCD" and meta["enabled"] is True and meta["provider"] == "openai"
    assert not {"secret", "secret_ciphertext", "user_id"} & meta.keys()
    listing = await client.get("/v1/providers/keys", headers=headers)
    assert listing.json() == [meta]
    assert listing.headers["cache-control"] == "no-store"
    assert SECRET not in response.text + listing.text
    async with app.db.session_factory() as session:
        record = await session.scalar(select(ProviderKey))
        assert record.secret_ciphertext != SECRET and SECRET not in record.secret_ciphertext
        assert app.engines["auth"].provider_keys.decrypt(record).secret == SECRET
    keys = await app.gateway.user_keys.get(user_id)
    assert len(keys) == 1 and keys[0].secret == SECRET
    assert keys[0].models["fast"] == "test-model" and keys[0].rpm == 12
    assert SECRET not in repr(keys)
    assert SECRET.encode() not in Path(app.db.url.split("///", 1)[1]).read_bytes()


async def test_user_isolation_and_revocation_invalidate_cached_keys(app, client):
    owner, headers = await account(client)
    other, other_headers = await account(client, "other@example.com")
    response = await add(client, headers)
    key_id = response.json()["id"]
    assert await app.gateway.user_keys.get(owner)
    assert await app.gateway.user_keys.get(other) == []
    assert (await client.get("/v1/providers/keys", headers=other_headers)).json() == []
    for method, path in [("DELETE", f"/v1/providers/keys/{key_id}"), ("POST", f"/v1/providers/keys/{key_id}/test")]:
        assert (await client.request(method, path, headers=other_headers)).status_code == 404
    assert (await client.delete(f"/v1/providers/keys/{key_id}", headers=headers)).status_code == 204
    assert await app.gateway.user_keys.get(owner) == []
    assert (await client.delete(f"/v1/providers/keys/{key_id}", headers=headers)).status_code == 204
    assert (await client.post(f"/v1/providers/keys/{key_id}/test", headers=headers)).status_code == 409
    listed = (await client.get("/v1/providers/keys", headers=headers)).json()
    assert listed[0]["enabled"] is False and listed[0]["revoked_at"] is not None
    async with app.db.session_factory() as session:
        assert (await session.get(ProviderKey, key_id)).secret_ciphertext == ""


async def test_add_invalidates_empty_cache_and_disabled_keys_are_not_loaded(app, client):
    user, headers = await account(client)
    assert await app.gateway.user_keys.get(user) == []
    inactive = await add(client, headers, enabled=False)
    assert inactive.status_code == 201
    assert await app.gateway.user_keys.get(user) == []
    active = await add(client, headers)
    assert active.status_code == 201
    assert len(await app.gateway.user_keys.get(user)) == 1
    assert (await client.post(f"/v1/providers/keys/{inactive.json()['id']}/test", headers=headers)).status_code == 409


@pytest.mark.parametrize("override", [
    {"provider": "anthropic"}, {"provider": "unknown"}, {"secret": "tiny"}, {"secret": SECRET + " "},
    {"secret": SECRET * 130}, {"models": {"other": SECRET}}, {"rpm": 0}, {"rpm": -1},
    {"models": {"smart": ""}}, {"base_url": "https://user:password@example.com/v1"},
    {"provider": "custom"}, {"base_url": "https://example.com/v1?token=" + SECRET},
    {"unexpected": {"secret": SECRET}},
])
async def test_validation_never_reflects_secrets(client, override):
    _, headers = await account(client)
    response = await add(client, headers, **override)
    assert response.status_code == 422, response.text
    assert SECRET not in response.text
    assert '"input"' not in response.text
    if override.get("provider") == "anthropic":
        assert "not OpenAI-compatible" in response.text


async def test_missing_or_wrong_encryption_key_fails_closed(app, client):
    _, headers = await account(client)
    store = app.engines["auth"].provider_keys
    store._cipher = None
    assert (await add(client, headers)).status_code == 503
    store._cipher = Fernet(Fernet.generate_key())
    key_id = (await add(client, headers)).json()["id"]
    store._cipher = Fernet(Fernet.generate_key())
    response = await client.post(f"/v1/providers/keys/{key_id}/test", headers=headers)
    assert response.status_code == 503 and SECRET not in response.text
    # Operators can still list metadata and revoke a key if encryption is misconfigured.
    store._cipher = None
    assert (await client.get("/v1/providers/keys", headers=headers)).status_code == 200
    assert (await client.delete(f"/v1/providers/keys/{key_id}", headers=headers)).status_code == 204


async def test_ciphertext_cannot_be_swapped_between_accounts(app, client):
    _, h1 = await account(client)
    _, h2 = await account(client, "second@example.com")
    first = (await add(client, h1)).json()["id"]
    second = (await add(client, h2)).json()["id"]
    async with app.db.session_factory() as session:
        a, b = await session.get(ProviderKey, first), await session.get(ProviderKey, second)
        b.secret_ciphertext = a.secret_ciphertext
        await session.commit()
    response = await client.post(f"/v1/providers/keys/{second}/test", headers=h2)
    assert response.status_code == 503 and SECRET not in response.text


async def test_key_test_uses_only_selected_key_and_hides_upstream_failure(app, client, caplog):
    _, headers = await account(client)
    key_id = (await add(client, headers, models={"fast": "tiny-model"})).json()["id"]
    calls = []
    fail = [False]

    def handle(request):
        calls.append(request)
        assert request.headers["authorization"] == "Bearer " + SECRET
        body = json.loads(request.content)
        assert body["model"] == "tiny-model" and body["max_tokens"] == 5
        if fail[0]:
            return httpx.Response(401, json={"error": "invalid key: " + SECRET})
        return httpx.Response(200, json={"choices": [{"message": {"content": SECRET}}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as transport:
        gateway = LLMGateway(GatewayConfig(
            providers={"openai": ProviderConfig(name="openai", base_url="https://shared.invalid/v1",
                                                keys=[KeyConfig(key_id="shared", secret="shared-private-key", rpm=100)])},
            routes={"fast": [RouteTarget(provider="openai", model="shared-model")]},
        ), client=transport)
        app.gateway.test_user_key = gateway.test_user_key
        success = await client.post(f"/v1/providers/keys/{key_id}/test", headers=headers)
        assert success.status_code == 200 and success.json()["ok"] is True
        assert set(success.json()) == {"ok", "provider", "model", "latency_ms"}
        assert SECRET not in success.text
        fail[0] = True
        failure = await client.post(f"/v1/providers/keys/{key_id}/test", headers=headers)
        # a failed test is a plain answer with a reason (the app shows it), never the key or raw provider text
        assert failure.status_code == 200 and failure.json()["ok"] is False
        assert "not valid" in failure.json()["reason"]
        assert SECRET not in failure.text + caplog.text
    assert len(calls) == 2
    assert all(request.url.host == "api.openai.com" for request in calls)


async def test_authentication_required_for_provider_keys(client):
    for method, path in [("GET", "/v1/providers/keys"), ("POST", "/v1/providers/keys"),
                         ("DELETE", "/v1/providers/keys/missing"), ("POST", "/v1/providers/keys/missing/test")]:
        response = await client.request(method, path, headers={"Authorization": "Bearer invalid"},
                                        json={"provider": "openai", "secret": SECRET} if path.endswith("/keys") else None)
        assert response.status_code == 401, response.text
        assert SECRET not in response.text


def test_prod_endpoint_allowlist_and_dev_local_ollama():
    from fastapi import HTTPException

    prod = SimpleNamespace(auth_mode="prod", provider_base_url_allowlist="https://approved.example:8443")
    assert validate_endpoint("openai", None, prod) is None
    assert validate_endpoint("custom", "https://approved.example:8443/v1", prod) == "https://approved.example:8443/v1"
    for provider, url in [("ollama", None), ("custom", "http://approved.example:8443/v1"),
                          ("custom", "https://not-approved.example/v1"), ("custom", "https://127.0.0.1/v1"),
                          ("custom", "https://169.254.169.254/v1"), ("custom", "https://[::1]/v1"),
                          ("custom", "https://internal-service/v1"), ("openai", "https://untrusted.example/v1")]:
        with pytest.raises(HTTPException) as exc:
            validate_endpoint(provider, url, prod)
        assert exc.value.status_code == 422
    dev = SimpleNamespace(auth_mode="dev", provider_base_url_allowlist="")
    assert validate_endpoint("ollama", None, dev) is None
    assert validate_endpoint("custom", "http://localhost:1234/v1", dev) == "http://localhost:1234/v1"


def test_invalid_encryption_config_does_not_log_the_key(caplog):
    from fastapi import HTTPException

    store = ProviderKeyStore(SECRET, SimpleNamespace())
    with pytest.raises(HTTPException) as exc:
        store.cipher()
    assert exc.value.status_code == 503 and SECRET not in caplog.text


async def test_removed_allowlist_origin_is_rechecked_on_load(app, client):
    user, headers = await account(client)
    response = await add(client, headers, provider="custom", base_url="https://removed.example/v1", models={"fast": "x"})
    assert response.status_code == 201
    settings = app.engines["auth"].settings
    settings.auth_mode = "prod"
    app.gateway.user_keys.invalidate(user)
    assert await app.gateway.user_keys.get(user) == []


async def test_stored_key_drives_real_gateway_and_revocation_restores_shared_fallback(app, client):
    user, headers = await account(client)
    callback = app.gateway.user_keys.provider
    key_id = (await add(client, headers, models={"fast": "personal-model"})).json()["id"]
    calls = []

    def handle(request):
        calls.append((request.url.host, request.headers["authorization"]))
        return httpx.Response(200, json={"choices": [{"message": {"content": "ok"}}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as transport:
        gateway = LLMGateway(GatewayConfig(
            providers={"openai": ProviderConfig(name="openai", base_url="https://shared.invalid/v1",
                                                keys=[KeyConfig(key_id="shared", secret="shared-test-key", rpm=100)])},
            routes={"fast": [RouteTarget(provider="openai", model="shared-model")]},
        ), client=transport)
        gateway.set_key_provider(callback)
        app.gateway = gateway
        personal = await app.gateway.chat([{"role": "user", "content": "hello"}], model="fast", user_id=user, max_wait_s=0)
        assert personal.model == "personal-model"
        assert (await client.delete(f"/v1/providers/keys/{key_id}", headers=headers)).status_code == 204
        shared = await app.gateway.chat([{"role": "user", "content": "hello"}], model="fast", user_id=user, max_wait_s=0)
        assert shared.model == "shared-model"
    assert calls == [("api.openai.com", "Bearer " + SECRET), ("shared.invalid", "Bearer shared-test-key")]


async def test_priority_and_patch_refresh_cache_without_changing_secret(app, client):
    user, headers = await account(client)
    _, other = await account(client, "other-priority@example.com")
    first = (await add(client, headers, priority=50)).json()
    second = (await add(client, headers, priority=10)).json()
    keys = await app.gateway.user_keys.get(user)
    assert [key.priority for key in keys] == [10, 50]
    path = f"/v1/providers/keys/{first['id']}"
    assert (await client.patch(path, headers=other, json={"enabled": False})).status_code == 404
    changed = await client.patch(path, headers=headers, json={
        "priority": 0, "label": "Primary", "models": {"fast": "my-model"},
    })
    assert changed.status_code == 200 and changed.json()["priority"] == 0
    assert changed.headers["cache-control"] == "no-store" and SECRET not in changed.text
    keys = await app.gateway.user_keys.get(user)
    assert [(key.priority, key.label) for key in keys] == [(0, "Primary"), (10, "Work")]
    assert keys[0].models["fast"] == "my-model" and keys[0].secret == SECRET
    await client.patch(path, headers=headers, json={"enabled": False})
    assert [key.priority for key in await app.gateway.user_keys.get(user)] == [10]
    await client.patch(path, headers=headers, json={"enabled": True, "models": {}})
    assert len(await app.gateway.user_keys.get(user)) == 2
    await client.delete(path, headers=headers)
    assert (await client.patch(path, headers=headers, json={"enabled": True})).status_code == 409
    listing = (await client.get("/v1/providers/keys", headers=headers)).json()
    assert [key["id"] for key in listing] == [first["id"], second["id"]]


@pytest.mark.parametrize("body", [{"priority": 1.5}, {"priority": True}, {"priority": 2147483648},
    {"enabled": None}, {"models": None}, {"label": None}, {"priority": None},
    {"models": {"fast": ""}}, {"secret": SECRET}])
async def test_patch_validation_is_private(client, body):
    _, headers = await account(client)
    key_id = (await add(client, headers)).json()["id"]
    result = await client.patch(f"/v1/providers/keys/{key_id}", headers=headers, json=body)
    assert result.status_code == 422 and SECRET not in result.text and '"input"' not in result.text
