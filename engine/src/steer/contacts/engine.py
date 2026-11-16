"""ContactsEngine: registers optional periodic follow-up scheduler job."""

from __future__ import annotations

from typing import Any

from . import service


class ContactsEngine:
    def __init__(self, app: Any) -> None:
        self.app = app


def build(app: Any) -> ContactsEngine:
    engine = ContactsEngine(app)
    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _check_followups_job(session: Any, job: Any, _app: Any) -> dict[str, Any]:
            payload = job.payload() if hasattr(job, "payload") else {}
            stale = await service.find_stale_contacts(
                session,
                job.user_id,
                weeks=payload.get("weeks"),
                create_watchers=True,
            )
            return {"stale_contacts": len(stale)}

        scheduler.register_job_kind("contacts.check_followups", _check_followups_job)

    return engine
