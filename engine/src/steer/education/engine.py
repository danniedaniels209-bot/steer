"""EducationEngine: registers education, quiz builder, and sharing capabilities on AppContext."""

from __future__ import annotations

from typing import Any


class EducationEngine:
    """Student, teacher and learner workflows, the multi-type quiz builder and the sharing layer."""

    def __init__(self, app: Any) -> None:
        self.app = app


def build(app: Any) -> EducationEngine:
    engine = EducationEngine(app)
    app.engines["education"] = engine
    return engine
