"""QuestionsEngine: registers morning-questions briefing provider on AppContext."""

from __future__ import annotations

from typing import TYPE_CHECKING

from . import service

if TYPE_CHECKING:
    from steer.app_context import AppContext


class QuestionsEngine:
    """Queue of overnight/background clarifying questions waiting for morning user answers."""

    def __init__(self, app: "AppContext") -> None:
        self.app = app


def build(app: "AppContext") -> QuestionsEngine:
    engine = QuestionsEngine(app)
    app.engines["questions"] = engine

    try:
        from steer.briefing import service as briefing_service

        briefing_service.register_section_provider("pending_questions", service.questions_briefing_section_provider)
    except Exception:  # noqa: BLE001
        pass

    return engine
