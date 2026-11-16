from __future__ import annotations

from .service import CodeRunner


def build(app) -> CodeRunner:
    return CodeRunner()
