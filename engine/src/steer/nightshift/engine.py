"""NightshiftEngine: registers overnight scheduler job, briefing provider, and restart checkpoint recovery."""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from . import service
from .models import NightshiftTask

if TYPE_CHECKING:
    from steer.app_context import AppContext

logger = logging.getLogger(__name__)


class NightshiftEngine:
    """Overnight background orchestrator: quiet-hour gating, budgets, fair multi-user round-robin & reporting."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app
        self.pacer = service.RpmPacer(max_rpm=30)

    async def start(self) -> None:
        """Recover any interrupted 'running' nightshift tasks left behind by a prior crash/restart."""
        try:
            async with self.app.db.session_factory() as s:
                stuck = list(
                    (await s.scalars(select(NightshiftTask).where(NightshiftTask.status == "running"))).all()
                )
                for task in stuck:
                    if task.attempts < task.max_attempts:
                        task.status = "pending"
                        task.checkpoint_note = "Recovered interrupted task on startup."
                    else:
                        task.status = "failed"
                        task.last_error = "Interrupted after max retry attempts."
                if stuck:
                    await s.commit()
                    logger.info("Nightshift recovered %d interrupted task(s) on startup.", len(stuck))
        except Exception as exc:  # noqa: BLE001
            logger.warning("Nightshift startup recovery skipped: %s", exc)

    async def run_tick(
        self,
        *,
        force: bool = False,
        user_ids: list[str] | None = None,
        max_slices: int = 24,
        max_rpm: int = 30,
        now=None,
    ) -> dict[str, Any]:
        return await service.run_round_robin_tick(
            self.app.db.session_factory,
            self.app.runtime,
            force=force,
            user_ids=user_ids,
            max_slices=max_slices,
            max_rpm=max_rpm,
            pacer=self.pacer,
            now=now,
        )


def build(app: "AppContext") -> NightshiftEngine:
    engine = NightshiftEngine(app)
    app.engines["nightshift"] = engine

    try:
        from steer.briefing import service as briefing_service

        briefing_service.register_section_provider("nightshift", service.nightshift_briefing_section_provider)
    except Exception:  # noqa: BLE001
        pass

    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _handle_nightshift_tick(_session: AsyncSession, job: Any, _app: Any) -> dict[str, Any]:
            payload = dict(getattr(job, "payload", None) or {})
            force = bool(payload.get("force", False))
            user_only = bool(payload.get("user_only", False))
            target_users = [job.user_id] if (user_only and getattr(job, "user_id", None)) else None
            max_slices = int(payload.get("max_slices") or 24)
            return await engine.run_tick(force=force, user_ids=target_users, max_slices=max_slices)

        scheduler.register_job_kind("nightshift.tick", _handle_nightshift_tick)

    return engine
