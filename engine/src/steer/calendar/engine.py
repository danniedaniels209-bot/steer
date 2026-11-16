"""Calendar engine lifecycle, external adapter registry, and leave-now scheduler job."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession

from steer.calendar.adapters import (
    ExternalCalendarAdapter,
    GoogleCalendarAdapter,
    MicrosoftGraphCalendarAdapter,
)
from steer.calendar.service import check_leave_now_alerts

if TYPE_CHECKING:
    from steer.app_context import AppContext


class CalendarEngine:
    """Manages calendar adapters and scheduled leave-now notifications."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app
        self.adapters: dict[str, ExternalCalendarAdapter] = {
            "google": GoogleCalendarAdapter(),
            "microsoft": MicrosoftGraphCalendarAdapter(),
        }

    def get_adapter(self, provider: str) -> ExternalCalendarAdapter:
        key = provider.strip().lower()
        if key not in self.adapters:
            raise ValueError(f"No calendar adapter registered for provider '{provider}'")
        return self.adapters[key]

    def set_adapter(self, provider: str, adapter: ExternalCalendarAdapter) -> None:
        self.adapters[provider.strip().lower()] = adapter

    def _notif_adapter(self):
        notif_engine = self.app.engines.get("notifications")
        return getattr(notif_engine, "adapter", None)

    async def check_leave_now(
        self,
        session: AsyncSession,
        *,
        user_id: str | None = None,
        now: datetime | None = None,
    ) -> list[dict[str, Any]]:
        return await check_leave_now_alerts(
            session,
            user_id=user_id,
            adapter=self._notif_adapter(),
            now=now,
        )


def build(app: "AppContext") -> CalendarEngine:
    """Build CalendarEngine, attach to app.engines, and register scheduler leave-now handler."""
    engine = CalendarEngine(app)
    app.engines["calendar"] = engine

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _handle_leave_now(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            target_user = None
            if isinstance(getattr(job, "payload", None), dict) and job.payload.get("user_only"):
                target_user = job.user_id
            alerts = await engine.check_leave_now(session, user_id=target_user)
            return {"alert_count": len(alerts), "alerts": alerts}

        scheduler.register_job_kind("calendar.leave_now", _handle_leave_now)

    return engine
