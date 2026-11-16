"""SyncEngine: registers mobile incremental sync capabilities on AppContext."""

from __future__ import annotations

from typing import Any


class SyncEngine:
    """Manages mobile client delta pull/push synchronization across user data tables."""

    def __init__(self, app: Any) -> None:
        self.app = app


def build(app: Any) -> SyncEngine:
    engine = SyncEngine(app)
    app.engines["sync"] = engine
    return engine
