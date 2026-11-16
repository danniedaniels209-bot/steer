from __future__ import annotations

from typing import Any

from steer.llm.context import user_scope

from .service import check_user


class OpportunitiesEngine:
    def __init__(self, app) -> None:
        self.app = app

    async def check(self, session, user_id: str, notify: bool = True) -> dict[str, Any]:
        with user_scope(user_id):
            return await check_user(self.app, session, user_id, notify=notify)


def build(app) -> OpportunitiesEngine:
    eng = OpportunitiesEngine(app)
    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _job(session, job, _app) -> dict[str, Any]:
            res = await eng.check(session, job.user_id, notify=bool((job.payload or {}).get("notify", True)))
            return {"watches": res["watches"], "new": len(res["new"]), "errors": res["errors"][:5]}

        scheduler.register_job_kind("opportunities.check", _job)
    return eng
