"""EmailEngine: adapter registry, periodic sync & follow-up scheduler integration."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select

from . import service
from .adapters import MailInboxAdapter
from .models import EmailAccount


class EmailEngine:
    def __init__(self, app: Any) -> None:
        self.app = app
        # Optional injected adapters keyed by account_id or user_id for testing/custom sources
        self._adapters: dict[str, MailInboxAdapter] = {}

    def register_adapter(self, key: str, adapter: MailInboxAdapter) -> None:
        self._adapters[key] = adapter

    def get_adapter(self, key: str) -> MailInboxAdapter | None:
        return self._adapters.get(key)

    async def sync_user(
        self,
        session: Any,
        user_id: str,
        *,
        account_id: str | None = None,
        limit: int = 20,
        folder: str = "INBOX",
        store_body: bool | None = None,
        summarize: bool = True,
    ) -> dict[str, Any]:
        adapter = None
        if account_id and account_id in self._adapters:
            adapter = self._adapters[account_id]
        elif user_id in self._adapters and account_id is None:
            adapter = self._adapters[user_id]
        elif "default" in self._adapters and account_id is None:
            # Check if a DB account exists before falling back to custom "default"
            acc = (
                await session.scalars(
                    select(EmailAccount).where(EmailAccount.user_id == user_id, EmailAccount.enabled.is_(True))
                )
            ).first()
            if acc is None:
                adapter = self._adapters["default"]
            elif acc.id in self._adapters:
                adapter = self._adapters[acc.id]

        return await service.sync_inbox(
            session,
            user_id,
            account_id=account_id,
            adapter=adapter,
            limit=limit,
            folder=folder,
            store_body=store_body,
            gateway=getattr(self.app, "gateway", None),
            summarize=summarize,
            secret_key=(None if getattr(self.app, "settings", None) is None else (getattr(self.app.settings, "secret_key", "") or "")),
        )


def build(app: Any) -> EmailEngine:
    engine = EmailEngine(app)
    scheduler = app.engines.get("scheduler")
    if scheduler is not None and hasattr(scheduler, "register_job_kind"):

        async def _sync_job(session: Any, job: Any, _app: Any) -> dict[str, Any]:
            payload = job.payload() if hasattr(job, "payload") else {}
            return await engine.sync_user(
                session,
                job.user_id,
                account_id=payload.get("account_id"),
                limit=int(payload.get("limit", 20)),
                folder=payload.get("folder", "INBOX"),
                store_body=payload.get("store_body"),
                summarize=bool(payload.get("summarize", True)),
            )

        async def _followup_job(session: Any, job: Any, _app: Any) -> dict[str, Any]:
            payload = job.payload() if hasattr(job, "payload") else {}
            items = await service.detect_unanswered_followups(
                session,
                job.user_id,
                days=int(payload.get("days", 3)),
                create_watchers=True,
            )
            return {"followups": len(items)}

        scheduler.register_job_kind("email.sync", _sync_job)
        scheduler.register_job_kind("email.followups", _followup_job)

    return engine
