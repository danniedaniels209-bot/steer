from __future__ import annotations

from .service import AutonomyPolicy


def build(app) -> AutonomyPolicy:
    policy = AutonomyPolicy(app)
    app.runtime.add_policy(policy)
    return policy
