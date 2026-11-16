"""HabitsEngine: registers briefing stats section provider and scheduled check-in job."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from steer.briefing import service as briefing_service

from . import service


class HabitsEngine:
    """Manages daily/weekly habit check-in reminders and briefing summary contributions."""

    def __init__(self, app: Any) -> None:
        self.app = app


async def _habits_briefing_provider(
    session: AsyncSession,
    user_id: str,
    now: datetime,
) -> dict[str, Any]:
    stats = await service.get_habit_stats(session, user_id, now=now)
    if not stats.get("total_active"):
        return {}
    return stats


def build(app: Any) -> HabitsEngine:
    engine = HabitsEngine(app)
    app.engines["habits"] = engine
    briefing_service.register_section_provider("habit_stats", _habits_briefing_provider)

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _checkin_job(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            raw_payload = job.payload() if callable(getattr(job, "payload", None)) else getattr(job, "payload", None)
            payload = raw_payload if isinstance(raw_payload, dict) else {}
            notif_engine = _app.engines.get("notifications") if _app is not None else None
            adapter = getattr(notif_engine, "adapter", None)
            sent = await service.send_habit_checkins(
                session,
                job.user_id,
                adapter=adapter,
                respect_hour=bool(payload.get("respect_hour", True)),
            )
            return {"sent": len(sent)}

        scheduler.register_job_kind("habits.checkin", _checkin_job)

    return engine
