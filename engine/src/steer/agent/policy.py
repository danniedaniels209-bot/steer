"""Action policy hook: one place that decides whether the agent may run a tool call right now.

The autonomy engine (or any engine) registers a policy with `app.runtime.add_policy(policy)`.
Before every tool call the runtime asks each policy in order; the strictest answer wins:

    deny               -> the tool does not run; the model is told why
    require_approval   -> the call goes to the approval queue even if the tool is AUTO
    allow              -> no change (APPROVAL tools still need approval: policies can only tighten)

A policy never loosens a tool's own permission. A policy that raises is treated as "require_approval"
for safety, so a broken policy cannot silently let actions through.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum
from typing import Any, Protocol


class Verdict(IntEnum):
    ALLOW = 0
    REQUIRE_APPROVAL = 1
    DENY = 2


@dataclass
class Decision:
    verdict: Verdict
    reason: str = ""

    @classmethod
    def allow(cls) -> "Decision":
        return cls(Verdict.ALLOW)

    @classmethod
    def approval(cls, reason: str) -> "Decision":
        return cls(Verdict.REQUIRE_APPROVAL, reason)

    @classmethod
    def deny(cls, reason: str) -> "Decision":
        return cls(Verdict.DENY, reason)


@dataclass
class PolicyRequest:
    user_id: str
    tool_name: str
    engine: str  # the tool's engine, e.g. "tools", "finance", "shop" (map engines to autonomy areas in the policy)
    permission: str  # "auto" | "approval"
    arguments: dict[str, Any]
    mode: str  # "interactive" | "background"
    run_id: str | None


class ActionPolicy(Protocol):
    async def check(self, request: PolicyRequest) -> Decision: ...


async def evaluate(policies: list[ActionPolicy], request: PolicyRequest) -> Decision:
    worst = Decision.allow()
    for p in policies:
        try:
            d = await p.check(request)
        except Exception as exc:  # noqa: BLE001 - fail safe, never fail open
            d = Decision.approval(f"policy error ({type(exc).__name__}); asking the user to be safe")
        if d.verdict > worst.verdict:
            worst = d
        if worst.verdict == Verdict.DENY:
            break
    return worst
