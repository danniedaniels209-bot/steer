"""Briefing engine lifecycle and scheduler integration."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession

from steer.briefing.service import generate_briefing

if TYPE_CHECKING:
    from steer.app_context import AppContext


class BriefingEngine:
    """Generates scheduled morning briefings and evening wrap-ups."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app

    def _adapter(self):
        notif_engine = self.app.engines.get("notifications")
        return getattr(notif_engine, "adapter", None)

    async def generate(
        self,
        session: AsyncSession,
        user_id: str,
        *,
        kind: str = "morning",
        notify: bool = True,
        now: datetime | None = None,
    ):
        return await generate_briefing(
            session,
            user_id,
            kind=kind,
            gateway=self.app.gateway,
            adapter=self._adapter(),
            notify=notify,
            now=now,
        )


def build(app: "AppContext") -> BriefingEngine:
    """Build BriefingEngine, attach to app.engines, and register scheduler job kind."""
    engine = BriefingEngine(app)
    app.engines["briefing"] = engine

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _handle_briefing(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            payload = job.payload or {}
            kind = str(payload.get("kind") or "morning")
            notify = bool(payload.get("notify", True))
            briefing = await engine.generate(session, job.user_id, kind=kind, notify=notify)
            return {
                "briefing_id": briefing.id,
                "kind": briefing.kind,
                "notification_id": briefing.notification_id,
            }

        scheduler.register_job_kind("briefing.generate", _handle_briefing)

    return engine
