"""Memory engine lifecycle and agent runtime context provider."""

from __future__ import annotations

from typing import TYPE_CHECKING

from steer.memory.service import build_memory_context

if TYPE_CHECKING:
    from steer.app_context import AppContext


class MemoryContextProvider:
    """Injects relevant and pinned user memories into AgentRuntime prompts."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app

    async def context_for(self, user_id: str, query: str) -> str | None:
        async with self.app.db.session_factory() as session:
            return await build_memory_context(
                session,
                user_id,
                query,
                gateway=self.app.gateway,
            )


class MemoryEngine:
    """Handle stored at app.engines['memory']."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app
        self.provider = MemoryContextProvider(app)


def build(app: "AppContext") -> MemoryEngine:
    """Register the memory context provider on AppContext."""
    engine = MemoryEngine(app)
    app.context_providers.append(engine.provider)
    return engine
