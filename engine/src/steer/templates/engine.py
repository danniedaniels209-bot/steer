from __future__ import annotations

from .service import ensure_built_in


class TemplatesEngine:
    def __init__(self, app) -> None:
        self.app = app

    async def start(self) -> None:
        async with self.app.db.session_factory() as s:
            await ensure_built_in(s)


def build(app) -> TemplatesEngine:
    return TemplatesEngine(app)
