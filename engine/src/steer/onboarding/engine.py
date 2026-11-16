from __future__ import annotations

import logging

from .service import learn_from_decision

log = logging.getLogger("steer.onboarding")


class OnboardingEngine:
    def __init__(self, app) -> None:
        self.app = app

    async def on_decision(self, user_id: str, approval, decision: str) -> None:
        try:
            await learn_from_decision(self.app, user_id, approval, decision)
        except Exception as exc:  # noqa: BLE001 - learning is best-effort
            log.warning("learning from approval failed: %s", exc)


def build(app) -> OnboardingEngine:
    eng = OnboardingEngine(app)
    add = getattr(app.approvals, "add_listener", None)
    if add:
        add(eng.on_decision)
    return eng
