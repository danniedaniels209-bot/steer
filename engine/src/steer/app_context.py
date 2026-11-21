"""AppContext: the one object every engine gets. Holds settings, db, gateway, registry, runtime and engines."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .agent.approvals import ApprovalService
from .agent.runtime import AgentRuntime
from .agent.tools import ToolRegistry
from .config import Settings, get_settings
from .db import Database
from .llm import LLMGateway, load_gateway_config


@dataclass
class AppContext:
    settings: Settings
    db: Database
    gateway: Any  # LLMGateway or a fake in tests
    registry: ToolRegistry
    runtime: AgentRuntime
    approvals: ApprovalService
    engines: dict[str, Any] = field(default_factory=dict)
    engine_errors: dict[str, str] = field(default_factory=dict)
    context_providers: list[Any] = field(default_factory=list)
    routers: list[Any] = field(default_factory=list)

    @classmethod
    def build(cls, settings: Settings | None = None, gateway: Any | None = None) -> "AppContext":
        settings = settings or get_settings()
        db = Database(settings.database_url)
        gateway = gateway or LLMGateway(load_gateway_config(settings.providers_file))
        registry = ToolRegistry()
        context_providers: list[Any] = []
        runtime = AgentRuntime(
            gateway,
            registry,
            db.session_factory,
            default_model=settings.default_model,
            max_steps=settings.max_agent_steps,
            tool_timeout_s=settings.tool_timeout_s,
            context_providers=context_providers,
        )
        app = cls(
            settings=settings,
            db=db,
            gateway=gateway,
            registry=registry,
            runtime=runtime,
            approvals=ApprovalService(runtime),
            context_providers=context_providers,
        )
        runtime.app = app
        from .llm import keys_policy

        keys_policy.configure(getattr(settings, "shared_keys", "owner"),
                              {i.strip() for i in (getattr(settings, "admin_user_ids", "") or "").split(",") if i.strip()})
        if hasattr(gateway, "set_prefs_source"):
            gateway.set_prefs_source(db.session_factory)
        return app

    async def start(self) -> None:
        from . import storage
        from .plugins import load_engines

        await self.db.create_all()
        await storage.self_check()
        load_engines(self)
        for engine in self.engines.values():
            start = getattr(engine, "start", None)
            if start:
                await start()
        try:  # approvals interrupted by the last shutdown become "unknown", never silently lost or re-run
            await self.approvals.recover_interrupted()
        except Exception:  # noqa: BLE001 - recovery must never stop the server starting
            pass

    async def stop(self) -> None:
        for engine in reversed(list(self.engines.values())):
            stop = getattr(engine, "stop", None)
            if stop:
                await stop()
        aclose = getattr(self.gateway, "aclose", None)
        if aclose:
            await aclose()
        await self.db.dispose()
