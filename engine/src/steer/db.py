"""Database setup shared by every engine.

SQLite (aiosqlite) in development; switch STEER_DATABASE_URL to postgresql+asyncpg://... later.
Every engine defines its tables on `Base` and lists its models module in MODEL_MODULES.
"""

from __future__ import annotations

import importlib
import uuid
from collections.abc import AsyncIterator
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

# Modules that define tables. Missing modules are skipped, so engines can land independently.
MODEL_MODULES = [
    # Codex
    "steer.auth.models",
    # Claude
    "steer.agent.models",
    "steer.llm.prefs",
    "steer.tools.tasks",
    "steer.tools.messaging",
    "steer.outbound.models",
    "steer.content.models",
    "steer.templates.models",
    "steer.files.models",
    # Antigravity
    "steer.memory.models",
    "steer.scheduler.models",
    "steer.notifications.models",
    "steer.briefing.models",
    "steer.watchers.models",
    "steer.finance.models",
    "steer.study.models",
    "steer.documents.models",
    "steer.contacts.models",
    "steer.calendar.models",
    "steer.habits.models",
    "steer.email.models",
    "steer.voice.models",
    "steer.ocr.models",
    "steer.travel.models",
    "steer.telegram.models",
    "steer.sync.models",
    "steer.education.models",
    "steer.shop.models",
    "steer.nightshift.models",
    "steer.autonomy.models",
    "steer.onboarding.models",
    "steer.questions.models",
    "steer.people.models",
    "steer.spaces.models",
    "steer.inbound.models",
    "steer.opportunities.models",
    "steer.support.models",
    "steer.support_channels.models",
    "steer.usage.models",
    "steer.search.userkeys",
    "steer.search.web",
    "steer.admin.models",
    "steer.imagegen.service",
    "steer.skills.models",
    "steer.webcode.models",
]


class Base(DeclarativeBase):
    pass


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return uuid.uuid4().hex


MODEL_IMPORT_ERRORS: dict[str, str] = {}


def import_all_models() -> list[str]:
    """Import every engine's models. An engine that is missing or half-written (another agent may be mid-build) is
    skipped and recorded in MODEL_IMPORT_ERRORS instead of stopping the whole app. A missing third-party library
    (outside the steer package) is still raised, because that is a real installation problem."""
    loaded = []
    for name in MODEL_MODULES:
        package = name.rsplit(".", 1)[0]  # e.g. steer.shop
        try:
            importlib.import_module(name)
            loaded.append(name)
            MODEL_IMPORT_ERRORS.pop(name, None)
        except ModuleNotFoundError as exc:
            missing = str(exc.name or "")
            if missing == name or name.startswith(missing + ".") or missing.startswith(package + ".") or missing == package:
                if missing != name and not name.startswith(missing + "."):
                    MODEL_IMPORT_ERRORS[name] = f"ModuleNotFoundError: {exc}"
                continue
            raise
        except Exception as exc:  # noqa: BLE001 - a broken engine must not stop the others
            MODEL_IMPORT_ERRORS[name] = f"{type(exc).__name__}: {exc}"
    return loaded


class Database:
    def __init__(self, url: str) -> None:
        self.url = url
        self.engine: AsyncEngine = create_async_engine(url, future=True)
        self.session_factory: async_sessionmaker[AsyncSession] = async_sessionmaker(
            self.engine, expire_on_commit=False
        )

    async def create_all(self) -> None:
        """Create missing tables, then upgrade existing ones (steer/migrations.py)."""
        from .migrations import upgrade

        import_all_models()
        async with self.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await upgrade(conn, Base.metadata)

    async def session(self) -> AsyncIterator[AsyncSession]:
        async with self.session_factory() as s:
            yield s

    async def dispose(self) -> None:
        await self.engine.dispose()
