"""Autonomy levels, areas, tool classification and the runtime policy.

Levels (least to most freedom):
  off       STEER stays out of this area completely, even when asked in chat.
  suggest   On its own, STEER may only look and suggest. It does not change anything.
  draft     On its own, STEER prepares changes, but every change waits in Approvals.
  approve   On its own, STEER does routine work; consequential actions still wait in Approvals. (default for most)
  act       Same as approve for now. Consequential actions (send, pay, publish, delete) ALWAYS need approval:
            a policy can only tighten permissions, never loosen them.

Interactive vs background:
  The dial governs what STEER does unprompted (overnight, triggers, schedules). When the user is chatting and asks for
  something, their request is the instruction, so only "off" blocks it. Tools that only read are always allowed
  unless the area is "off".
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.agent.policy import Decision, PolicyRequest
from steer.db import utcnow

from .models import AutonomySetting

LEVELS = ["off", "suggest", "draft", "approve", "act"]

AREAS: dict[str, str] = {
    "email": "Reading, summarising and drafting email replies",
    "messages": "Drafting and sending messages (SMS, Telegram, email drafts)",
    "money": "Expenses, budgets, bills and payments",
    "shop": "Sales, stock, customers, suppliers and orders",
    "calendar": "Events, scheduling and reminders on your calendar",
    "tasks": "Your task list and reminders",
    "content": "Writing posts, captions and listings",
    "study": "Study decks, quizzes, exam plans and classroom",
    "documents": "Files, scans, templates and generated documents",
    "travel": "Trips, routes and packing",
    "contacts": "People and the history of your conversations",
    "habits": "Habits and check-ins",
    "spaces": "Shared family and team spaces",
}

DEFAULTS: dict[str, str] = {
    "email": "draft",
    "messages": "draft",
    "money": "draft",
    "shop": "approve",
    "calendar": "draft",
    "tasks": "approve",
    "content": "draft",
    "study": "approve",
    "documents": "approve",
    "travel": "approve",
    "contacts": "approve",
    "habits": "approve",
    "spaces": "draft",
}

# Engine -> area. Engines not listed (search, connectors, coderun, timeutil, decide, memory, briefing, notifications,
# watchers, scheduler, autonomy, onboarding, opportunities, questions) are STEER's own thinking and housekeeping:
# never limited by the dial.
ENGINE_AREA: dict[str, str] = {
    "email": "email",
    "finance": "money",
    "shop": "shop",
    "calendar": "calendar",
    "content": "content",
    "study": "study",
    "education": "study",
    "documents": "documents",
    "ocr": "documents",
    "templates": "documents",
    "voice": "documents",
    "travel": "travel",
    "contacts": "contacts",
    "habits": "habits",
    "telegram": "messages",
    "spaces": "spaces",
    "inbound": "email",
}

# Built-in "tools" engine: area by tool-name prefix.
TOOL_PREFIX_AREA: dict[str, str] = {
    "message_": "messages",
    "tasks_": "tasks",
}

READ_VERBS = (
    "list", "get", "search", "recall", "read", "summary", "summarize", "summarise", "report", "stats",
    "find", "check", "status", "latest", "history", "upcoming", "conflicts", "free", "lookup", "route",
    "limits", "voice_get", "profile_get", "preview", "show", "view", "explain", "count", "balance", "debtors",
)


def area_for(engine: str, tool_name: str) -> str | None:
    if engine == "tools":
        for prefix, area in TOOL_PREFIX_AREA.items():
            if tool_name.startswith(prefix):
                return area
        return None  # calculators are pure maths
    return ENGINE_AREA.get(engine)


def is_read_only(tool_name: str) -> bool:
    parts = tool_name.lower().split("_")
    tail = "_".join(parts[1:]) if len(parts) > 1 else tool_name.lower()
    return any(tail == v or tail.startswith(v + "_") or tail.endswith("_" + v) for v in READ_VERBS)


@dataclass
class AreaLevel:
    area: str
    level: str
    description: str
    is_default: bool

    def to_dict(self) -> dict:
        return {"area": self.area, "level": self.level, "description": self.description, "default": self.is_default}


async def get_levels(s: AsyncSession, user_id: str) -> dict[str, AreaLevel]:
    rows = {r.area: r.level for r in (await s.scalars(select(AutonomySetting).where(AutonomySetting.user_id == user_id))).all()}
    return {a: AreaLevel(a, rows.get(a, DEFAULTS[a]), AREAS[a], a not in rows) for a in AREAS}


async def set_levels(s: AsyncSession, user_id: str, levels: dict[str, str]) -> dict[str, AreaLevel]:
    bad_area = [a for a in levels if a not in AREAS]
    if bad_area:
        raise ValueError(f"unknown area(s): {', '.join(bad_area)}. Areas: {', '.join(AREAS)}")
    bad_level = [f"{a}={lv}" for a, lv in levels.items() if lv not in LEVELS]
    if bad_level:
        raise ValueError(f"unknown level(s): {', '.join(bad_level)}. Levels: {', '.join(LEVELS)}")
    existing = {r.area: r for r in (await s.scalars(select(AutonomySetting).where(AutonomySetting.user_id == user_id))).all()}
    for area, level in levels.items():
        row = existing.get(area)
        if row is None:
            s.add(AutonomySetting(user_id=user_id, area=area, level=level))
        else:
            row.level, row.updated_at = level, utcnow()
    await s.flush()
    return await get_levels(s, user_id)


async def reset(s: AsyncSession, user_id: str) -> dict[str, AreaLevel]:
    for row in (await s.scalars(select(AutonomySetting).where(AutonomySetting.user_id == user_id))).all():
        await s.delete(row)
    await s.flush()
    return await get_levels(s, user_id)


def decide(level: str, request: PolicyRequest, area: str) -> Decision:
    read = is_read_only(request.tool_name)
    label = area.replace("_", " ")
    if level == "off":
        return Decision.deny(f"{label} is switched off in your autonomy settings")
    if request.mode != "background":
        return Decision.allow()  # the user asked directly
    if read:
        return Decision.allow()
    if level == "suggest":
        return Decision.deny(f"{label} is set to 'suggest only': describe what you would do instead of doing it")
    if level == "draft":
        if "draft" in request.tool_name.lower():
            return Decision.allow()  # preparing a draft is exactly what this level permits
        return Decision.approval(f"{label} is set to 'prepare, then ask me'")
    return Decision.allow()  # approve / act: the tool's own permission still applies


class AutonomyPolicy:
    """Runtime action policy (see steer.agent.policy). Registered by this engine's build()."""

    def __init__(self, app) -> None:
        self.app = app

    async def check(self, request: PolicyRequest) -> Decision:
        area = area_for(request.engine, request.tool_name)
        if area is None:
            return Decision.allow()
        async with self.app.db.session_factory() as s:
            row = await s.scalar(select(AutonomySetting).where(AutonomySetting.user_id == request.user_id, AutonomySetting.area == area))
        level = row.level if row else DEFAULTS.get(area, "approve")
        return decide(level, request, area)
