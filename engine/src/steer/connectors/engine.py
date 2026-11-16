from __future__ import annotations

from .service import Connectors


def build(app) -> Connectors:
    svc = Connectors()
    svc.stop = svc.aclose  # type: ignore[attr-defined]
    return svc
