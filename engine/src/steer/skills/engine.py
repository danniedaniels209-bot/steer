"""Gives the agent runtime the person's skill list for every run (names and descriptions only)."""

from __future__ import annotations

from typing import Any

from . import service


class SkillsEngine:
    def __init__(self, app: Any) -> None:
        self.app = app

    async def index_for(self, user_id: str) -> str:
        async with self.app.db.session_factory() as s:
            return service.index_text(await service.list_skills(s, user_id, enabled_only=True))


def build(app: Any) -> SkillsEngine:
    eng = SkillsEngine(app)
    runtime = getattr(app, "runtime", None)
    if runtime is not None:
        runtime.skill_index = eng.index_for
    return eng
