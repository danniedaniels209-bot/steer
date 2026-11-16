"""TravelEngine: wires scheduled leave-now travel alerts combining calendar and routing."""

from __future__ import annotations

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from . import service


class TravelEngine:
    """Manages trip planning, routing, and calendar + travel-time departure checks."""

    def __init__(self, app: Any) -> None:
        self.app = app


def build(app: Any) -> TravelEngine:
    engine = TravelEngine(app)
    app.engines["travel"] = engine

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _leave_now_job(session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            raw_payload = job.payload() if callable(getattr(job, "payload", None)) else getattr(job, "payload", None)
            payload = raw_payload if isinstance(raw_payload, dict) else {}
            notif_engine = _app.engines.get("notifications") if _app is not None else None
            adapter = getattr(notif_engine, "adapter", None)
            connectors = _app.engines.get("connectors") if _app is not None else None
            alerts = await service.check_calendar_leave_now(
                session,
                job.user_id,
                default_origin=payload.get("origin"),
                buffer_minutes=int(payload.get("buffer_minutes", 10)),
                window_hours=int(payload.get("window_hours", 6)),
                profile=str(payload.get("profile") or "driving-car"),
                connectors=connectors,
                adapter=adapter,
            )
            return {"checked": len(alerts), "triggered": sum(1 for a in alerts if a["triggered_now"])}

        scheduler.register_job_kind("travel.leave_now", _leave_now_job)

    return engine
