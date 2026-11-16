"""Notifications engine wiring, pluggable delivery adapters, and scheduler flush job."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession

from steer.notifications.service import (
    LogDeliveryAdapter,
    NotificationDeliveryAdapter,
    flush_held_notifications,
)

if TYPE_CHECKING:
    from steer.app_context import AppContext


class NotificationsEngine:
    """Manages outbound delivery adapters and scheduled quiet-hour flushes."""

    def __init__(
        self,
        app: "AppContext",
        *,
        adapter: NotificationDeliveryAdapter | None = None,
    ) -> None:
        self.app = app
        self.adapter: NotificationDeliveryAdapter = adapter or LogDeliveryAdapter()

    def set_adapter(self, adapter: NotificationDeliveryAdapter) -> None:
        """Swap the active outbound notification delivery adapter."""
        self.adapter = adapter

    async def flush_due(
        self,
        session: AsyncSession,
        *,
        user_id: str | None = None,
        now: datetime | None = None,
    ):
        return await flush_held_notifications(
            session,
            user_id=user_id,
            adapter=self.adapter,
            now=now,
        )


def build(app: "AppContext") -> NotificationsEngine:
    """Build NotificationsEngine, attach to app.engines, and wire scheduler flush handler."""
    engine = NotificationsEngine(app)
    app.engines["notifications"] = engine

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _handle_flush(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            target_user = None
            if isinstance(getattr(job, "payload", None), dict) and job.payload.get("user_only"):
                target_user = job.user_id
            delivered = await engine.flush_due(session, user_id=target_user)
            return {"delivered_count": len(delivered), "notification_ids": [d.id for d in delivered]}

        scheduler.register_job_kind("notifications.flush", _handle_flush)

    return engine
