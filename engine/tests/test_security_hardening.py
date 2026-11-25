"""Security hardening: dev shortcuts never run on a real server, the update lock is enforced by the server,
and every response carries browser security headers."""

from __future__ import annotations

import pytest

from steer.admin import version_gate
from steer.auth.config import AuthSettings
from steer.auth.engine import AuthEngine


def test_dev_sign_in_is_refused_on_a_hosted_server(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    with pytest.raises(ValueError, match="refused on a hosted server"):
        AuthEngine(AuthSettings(auth_mode="dev"))


def test_dev_sign_in_still_works_on_a_developer_machine(monkeypatch):
    for k in ("RENDER", "RENDER_SERVICE_ID", "FLY_APP_NAME", "K_SERVICE", "DYNO", "RAILWAY_ENVIRONMENT", "STEER_ENV"):
        monkeypatch.delenv(k, raising=False)
    AuthEngine(AuthSettings(auth_mode="dev"))


@pytest.mark.asyncio
async def test_every_response_has_security_headers(client):
    r = await client.get("/v1/health")
    for h in ("X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Strict-Transport-Security"):
        assert h in r.headers, h


async def _set_minimum(client, minimum: str):
    from steer.config import Settings  # noqa: F401  (owner = the test user, made admin below)

    import steer.admin.service as svc
    app = client._transport.app  # type: ignore[attr-defined]
    async with app.state.ctx.db.session_factory() as s:
        await svc.set_policy(s, "owner", {"platform": "android", "min_supported_version": minimum, "latest_version": minimum,
                                          "store_url": "https://example.com/steer.apk"})
        await s.commit()
    version_gate.forget_cached_policy()


@pytest.mark.asyncio
async def test_retired_app_versions_get_no_data_even_if_the_phone_hides_the_lock(client, monkeypatch):
    await _set_minimum(client, "2.0.0")
    old = {"X-Steer-Platform": "android", "X-Steer-App-Version": "1.4.0"}
    r = await client.get("/v1/tasks", headers=old)
    assert r.status_code == 426 and r.json()["detail"] == "update_required"
    assert r.json()["store_url"] == "https://example.com/steer.apk"
    # the phone can still learn about the update and download it
    assert (await client.get("/v1/app/version-check?platform=android&version=1.4.0", headers=old)).status_code == 200
    assert (await client.get("/v1/health", headers=old)).status_code == 200
    # a current app works
    assert (await client.get("/v1/tasks", headers={"X-Steer-Platform": "android", "X-Steer-App-Version": "2.0.0"})).status_code == 200


@pytest.mark.asyncio
async def test_missing_version_counts_as_too_old_once_required(client, monkeypatch):
    await _set_minimum(client, "2.0.0")
    assert (await client.get("/v1/tasks")).status_code == 200  # before every phone sends a version: allowed
    monkeypatch.setenv("STEER_REQUIRE_APP_VERSION", "true")
    assert (await client.get("/v1/tasks")).status_code == 426  # afterwards: an app that hides its version is refused
    assert (await client.get("/v1/tasks", headers={"X-Steer-Platform": "android", "X-Steer-App-Version": "2.1.0"})).status_code == 200


@pytest.mark.asyncio
async def test_pretending_to_be_the_web_app_does_not_skip_the_lock(client, monkeypatch):
    await _set_minimum(client, "2.0.0")
    monkeypatch.setenv("STEER_REQUIRE_APP_VERSION", "true")
    fake = {"X-Steer-Platform": "web", "Origin": "https://attacker.example"}
    assert (await client.get("/v1/tasks", headers=fake)).status_code == 426


def test_password_guessing_from_many_addresses_still_hits_a_limit():
    from steer.auth.engine import LoginLimiter

    lim = LoginLimiter(attempts=5, window=900)
    allowed = sum(lim.allow("owner@example.com", f"10.0.0.{i}") for i in range(100))
    assert allowed == 20  # 5 per address, but never more than 20 per account in the window
    assert not lim.allow("owner@example.com", "10.9.9.9")
    assert lim.allow("someone-else@example.com", "10.0.0.1")


@pytest.mark.asyncio
async def test_an_account_cannot_schedule_a_job_that_sweeps_every_user(app, client):
    # an attacker asks for everyone's notifications to be flushed and everyone's shop watchers to run
    r = await client.post("/v1/scheduler/jobs", json={"kind": "notifications.flush", "payload": {"all_users": True, "user_id": "victim"}})
    assert r.status_code < 300, r.text
    from sqlalchemy import select

    from steer.scheduler.models import QueuedJob
    async with app.db.session_factory() as s:
        job = (await s.scalars(select(QueuedJob).where(QueuedJob.kind == "notifications.flush"))).first()
    assert job.payload == {"user_only": True}  # narrowed to the attacker's own account


@pytest.mark.asyncio
async def test_a_sneaked_in_everyone_sweep_is_never_run(app):
    from sqlalchemy import select

    from steer.scheduler.models import QueuedJob
    from steer.scheduler.service import SYSTEM_KINDS, enqueue_job, sweeps_everyone

    assert all(sweeps_everyone(k, {}) for k in SYSTEM_KINDS)
    assert not sweeps_everyone("notifications.flush", {"user_only": True})
    assert sweeps_everyone("shop.watchers", {"user_only": True, "all_users": True})
    async with app.db.session_factory() as s:  # simulate a row created before the fix
        job = await enqueue_job(s, "attacker", "notifications.flush", payload={"user_only": True}, system=True)
        job.payload = {}
        await s.commit()
        jid = job.id
    sched = app.engines["scheduler"]
    while await sched.process_one():
        pass
    async with app.db.session_factory() as s:
        row = (await s.scalars(select(QueuedJob).where(QueuedJob.id == jid))).one()
    assert row.status != "succeeded" and "server job" in (row.last_error or "")


@pytest.mark.asyncio
async def test_care_escalation_cannot_target_a_strangers_telegram(app, client):
    from steer.telegram.models import TelegramLink

    async with app.db.session_factory() as s:  # a victim linked their own Telegram to STEER
        s.add(TelegramLink(user_id="victim", chat_id="555000111", active=True))
        await s.commit()
    ws = (await client.post("/v1/support/workspaces", json={"name": "Attacker shop"})).json()
    bad = await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {"channel": "telegram", "target": "555000111"}})
    assert bad.status_code == 422
    group = await client.patch(f"/v1/support/workspaces/{ws['id']}", json={"escalation": {"channel": "telegram", "target": "-100123456"}})
    assert group.status_code == 422


@pytest.mark.asyncio
async def test_nobody_joins_a_business_without_accepting(app, client):
    ws = (await client.post("/v1/support/workspaces", json={"name": "Some business"})).json()
    added = await client.put(f"/v1/support/workspaces/{ws['id']}/members/stranger", json={"role": "agent"})
    assert added.status_code == 200 and added.json()["role"] == "invited:agent"
    owner = client.headers["X-User-Id"]
    client.headers["X-User-Id"] = "stranger"
    try:
        assert (await client.get(f"/v1/support/workspaces/{ws['id']}")).status_code == 403  # no access before accepting
        ok = await client.post(f"/v1/support/workspaces/{ws['id']}/invite/accept")
        assert ok.status_code == 200 and ok.json()["role"] == "agent"
        assert (await client.get(f"/v1/support/workspaces/{ws['id']}")).status_code == 200
    finally:
        client.headers["X-User-Id"] = owner


def test_ai_in_a_group_chat_only_gets_public_tools(app):
    from steer.chatbridge.engine import group_safe_tools

    safe = set(group_safe_tools(app.registry))
    assert "web_search" in safe
    for private in ("email_search", "calendar_list", "memory_search", "finance_report", "documents_search", "contacts_list", "message_send"):
        assert private not in safe
    assert all(app.registry.get(n).engine in ("search", "tools", "decide", "timeutil") for n in safe)


def test_custom_ai_address_public_ok_private_refused(monkeypatch):
    import socket
    from types import SimpleNamespace

    from fastapi import HTTPException

    from steer.auth.provider_keys import validate_endpoint

    table = {"api.example.com": "203.0.113.10", "sneaky.example.com": "10.0.0.5"}  # 203.0.113.x stands in for public
    monkeypatch.setattr("steer.search.safe_net.is_private_ip", lambda ip: ip.startswith("10."))
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, *a, **k: [(0, 0, 0, "", (table[host], 443))] if host in table else (_ for _ in ()).throw(OSError("no such host")))
    prod = SimpleNamespace(auth_mode="prod", provider_base_url_allowlist="")
    assert validate_endpoint("custom", "https://api.example.com/v1", prod) == "https://api.example.com/v1"
    for bad in ("https://sneaky.example.com/v1", "https://does-not-exist.example.com/v1", "http://api.example.com/v1"):
        with pytest.raises(HTTPException):
            validate_endpoint("custom", bad, prod)


def test_hosted_server_ai_requests_use_the_private_address_guard(monkeypatch):
    from steer.llm.gateway import GatewayConfig, LLMGateway
    from steer.search.safe_net import SafeBackend

    monkeypatch.setenv("RENDER", "true")
    gw = LLMGateway(GatewayConfig(providers={}, routes={}))
    assert isinstance(gw._client._transport._pool._network_backend, SafeBackend)


@pytest.mark.asyncio
async def test_guarded_connections_fall_back_from_ipv6_to_ipv4(monkeypatch):
    import httpcore

    import steer.search.safe_net as sn

    async def fake_getaddrinfo(host, port, **kw):
        return [(0, 0, 0, "", ("2001:db8::1", port)), (0, 0, 0, "", ("203.0.113.7", port))]

    tried = []

    class Inner:
        async def connect_tcp(self, ip, port, **kw):
            tried.append(ip)
            if ":" in ip:
                raise httpcore.ConnectError("network unreachable")
            return "stream"

    monkeypatch.setattr(sn.anyio, "getaddrinfo", fake_getaddrinfo)
    monkeypatch.setattr(sn, "is_private_ip", lambda ip: False)
    assert await sn.SafeBackend(Inner()).connect_tcp("integrate.api.nvidia.com", 443) == "stream"
    assert tried[0] == "203.0.113.7"  # IPv4 first, so an IPv6-less host never stalls


@pytest.mark.asyncio
async def test_guard_still_refuses_internal_addresses(monkeypatch):
    import httpcore

    import steer.search.safe_net as sn

    async def fake_getaddrinfo(host, port, **kw):
        return [(0, 0, 0, "", ("203.0.113.7", port)), (0, 0, 0, "", ("10.0.0.5", port))]

    monkeypatch.setattr(sn.anyio, "getaddrinfo", fake_getaddrinfo)
    with pytest.raises(httpcore.ConnectError, match="private or local"):
        await sn.SafeBackend().connect_tcp("sneaky.example.com", 443)


def test_key_test_failures_are_explained_without_secrets():
    from steer.auth.provider_api import explain_test_failure
    from steer.llm.types import AllProvidersFailed, Attempt

    def fail(code, detail=""):
        return AllProvidersFailed([Attempt("nim", "meta/x", "k1", "http_error", code, detail)])
    assert "not valid" in explain_test_failure(fail(401))
    assert "not available" in explain_test_failure(fail(404, "model not found"))
    assert "limit" in explain_test_failure(fail(429))
    assert "nvapi" not in explain_test_failure(fail(400, "bad key nvapi-SECRET123"))
