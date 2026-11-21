"""Web code studio engine (stateless; storage is in service.py)."""

from __future__ import annotations

from typing import Any

from . import service


class WebCodeEngine:
    CODER = service.CODER

    def __init__(self, app: Any) -> None:
        self.app = app


def build(app: Any) -> WebCodeEngine:
    return WebCodeEngine(app)
