"""Watchers engine lifecycle and scheduler integration."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession

from steer.watchers.service import check_due_watches

if TYPE_CHECKING:
    from steer.app_context import AppContext


class WatchersEngine:
    """Evaluates proactive watch rules on schedule and routes alerts through notifications."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app

    def _adapter(self):
        notif_engine = self.app.engines.get("notifications")
        return getattr(notif_engine, "adapter", None)

    async def check_due(
        self,
        session: AsyncSession,
        *,
        user_id: str | None = None,
        now: datetime | None = None,
    ):
        return await check_due_watches(
            session,
            user_id=user_id,
            adapter=self._adapter(),
            now=now,
        )


def build(app: "AppContext") -> WatchersEngine:
    """Build WatchersEngine, attach to app.engines, and register scheduler job kind."""
    engine = WatchersEngine(app)
    app.engines["watchers"] = engine

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _handle_check(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            target_user = None
            if isinstance(getattr(job, "payload", None), dict) and job.payload.get("user_only"):
                target_user = job.user_id
            triggered = await engine.check_due(session, user_id=target_user)
            return {
                "triggered_count": len(triggered),
                "watch_ids": [item.watch.id for item in triggered],
                "notification_ids": [item.notification.id for item in triggered],
            }

        scheduler.register_job_kind("watchers.check", _handle_check)

    return engine
