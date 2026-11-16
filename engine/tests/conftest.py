"""Shared test fixtures. No real AI providers or network: use FakeGateway."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from steer.app_context import AppContext
from steer.config import Settings
from steer.llm.types import ChatResult, EmbedResult, Priority, ToolCall


def _shield_from_real_env() -> None:
    """Tests never see the owner's real .env: no real keys, secrets or settings (steer.config loads it on import)."""
    import os
    from pathlib import Path

    from dotenv import dotenv_values

    for name, value in dotenv_values(Path(__file__).resolve().parent.parent / ".env").items():
        if value is not None and os.environ.get(name) == value:
            os.environ.pop(name, None)
    Settings.model_config["env_file"] = None


_shield_from_real_env()

# steer.api.server builds a default app when first imported, which sets the owner-only key rule. Import it now, before
# any test, so that side effect can't land in the middle of whichever test happens to import it first.
import steer.api.server  # noqa: E402,F401

USER = "u1"


def tool_call(name: str, arguments: dict[str, Any], call_id: str = "call_1") -> ToolCall:
    return ToolCall(id=call_id, name=name, arguments=arguments, raw_arguments=json.dumps(arguments))


def reply(content: str | None = None, tool_calls: list[ToolCall] | None = None) -> ChatResult:
    return ChatResult(
        content=content,
        tool_calls=tool_calls or [],
        finish_reason="tool_calls" if tool_calls else "stop",
        usage={"total_tokens": 10},
        provider="fake",
        model="fake",
        key_id="fake-1",
        latency_ms=1,
    )


@dataclass
class FakeGateway:
    """Returns scripted replies in order. The last reply repeats if the script runs out."""

    script: list[ChatResult] = field(default_factory=list)
    calls: list[dict[str, Any]] = field(default_factory=list)
    embed_dim: int = 8

    async def chat(self, messages, model="smart", tools=None, priority=Priority.INTERACTIVE, max_wait_s=None, user_id=None, **params):
        self.calls.append({"messages": [dict(m) for m in messages], "model": model, "tools": tools, "priority": priority})
        if not self.script:
            return reply("ok")
        return self.script.pop(0) if len(self.script) > 1 else self.script[0]

    async def embed(self, texts, model="embed", input_type="passage", priority=Priority.BACKGROUND, max_wait_s=None, user_id=None):
        vectors = []
        for t in texts:
            v = [0.0] * self.embed_dim
            for i, ch in enumerate(t.encode()):
                v[i % self.embed_dim] += ch / 255.0
            vectors.append(v)
        return EmbedResult(vectors=vectors, provider="fake", model="fake", key_id="fake-1")

    def status(self):
        return {"providers": {"fake": {"keys": []}}}


@pytest.fixture
def fake_gateway() -> FakeGateway:
    return FakeGateway()


class FakeOutbound:
    """Stands in for the real delivery engine (steer.outbound) so approval tests can complete a send."""

    def __init__(self):
        self.sent: list[str] = []

    async def enqueue(self, session, user_id, draft_id):
        from steer.agent.tools import ToolInputError
        from steer.tools import messaging

        d = await messaging.mark_sent(session, user_id, draft_id)
        if d is None:
            raise ToolInputError("draft not found")
        self.sent.append(draft_id)
        return {"sent": True, "status": "queued", "draft": d.to_dict()}


@pytest.fixture(autouse=True)
def _reset_key_policy():
    from steer.llm import keys_policy

    keys_policy.reset()
    yield
    keys_policy.reset()


@pytest.fixture(autouse=True)
def _isolated_storage(tmp_path, monkeypatch):
    """Every test writes files into its own temporary store (local backend), never ./data."""
    from steer import storage

    monkeypatch.setenv("STEER_STORAGE_BACKEND", "local")
    monkeypatch.setenv("STEER_STORAGE_DIR", str(tmp_path / "store"))
    storage.set_backend(None)
    yield
    storage.set_backend(None)


@pytest.fixture
def fake_outbound(app, monkeypatch):
    """Use in tests about approvals (not delivery): a send then completes without any real email/Telegram account."""
    fo = FakeOutbound()
    monkeypatch.setitem(app.engines, "outbound", fo)
    return fo


@pytest_asyncio.fixture
async def app(tmp_path, fake_gateway):
    settings = Settings(database_url=f"sqlite+aiosqlite:///{tmp_path / 'test.db'}", providers_file="", api_token="test-token",
                        coderun_mode="trusted", shared_keys="everyone")  # owner-only key rules are tested explicitly
    ctx = AppContext.build(settings=settings, gateway=fake_gateway)
    await ctx.start()
    ctx.engines.setdefault("outbound", FakeOutbound())  # the real engine replaces this once Codex's package exists
    try:
        yield ctx
    finally:
        await ctx.stop()


@pytest_asyncio.fixture
async def client(app):
    from steer.api.server import create_app

    web = create_app(app)
    for r in app.routers:  # normally included in lifespan, which tests skip
        web.include_router(r)
    async with AsyncClient(transport=ASGITransport(app=web), base_url="http://test") as c:
        c.headers.update({"Authorization": "Bearer test-token", "X-User-Id": USER})
        yield c
