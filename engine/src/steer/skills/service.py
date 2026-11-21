"""Skill rules and storage."""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import AgentSkill

NAME_RE = re.compile(r"^[a-z][a-z0-9-]{1,39}$")
# Built-in slash commands a skill may not take over.
RESERVED = {"help", "model", "models", "skill", "skills", "skill-creator", "tools", "new", "voice", "clear", "plan", "stop", "code"}
MAX_SKILLS = 50
MAX_INSTRUCTIONS = 8000
INDEX_LIMIT = 30  # how many skill names/descriptions STEER sees per run


class SkillError(ValueError):
    pass


def clean(data: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    out: dict[str, Any] = {}
    if "name" in data or not partial:
        name = str(data.get("name") or "").strip().lower().lstrip("/")
        if not NAME_RE.match(name):
            raise SkillError("name: 2-40 characters, lowercase letters, digits and hyphens, starting with a letter")
        if name in RESERVED:
            raise SkillError(f"/{name} is a built-in command; choose another name")
        out["name"] = name
    for key, limit, required in (("title", 80, False), ("description", 300, True), ("instructions", MAX_INSTRUCTIONS, True)):
        if key in data or (not partial and required):
            val = str(data.get(key) or "").strip()
            if required and not val:
                raise SkillError(f"{key} is required")
            if len(val) > limit:
                raise SkillError(f"{key} is longer than {limit} characters")
            out[key] = val
    if not partial and not out.get("title"):
        out["title"] = out["name"].replace("-", " ").capitalize()
    if "tools" in data:
        tools = data.get("tools") or []
        if not isinstance(tools, list) or len(tools) > 40 or not all(isinstance(t, str) and len(t) <= 64 for t in tools):
            raise SkillError("tools must be a list of up to 40 tool names")
        out["tools"] = tools
    if "enabled" in data:
        out["enabled"] = bool(data["enabled"])
    return out


async def create(s: AsyncSession, user_id: str, data: dict[str, Any], *, created_by: str = "user") -> AgentSkill:
    fields = clean(data)
    count = await s.scalar(select(func.count()).select_from(AgentSkill).where(AgentSkill.user_id == user_id))
    if (count or 0) >= MAX_SKILLS:
        raise SkillError(f"You can keep up to {MAX_SKILLS} skills. Delete one first.")
    if await get_by_name(s, user_id, fields["name"]):
        raise SkillError(f"You already have a skill called /{fields['name']}")
    row = AgentSkill(user_id=user_id, created_by=created_by, **fields)
    s.add(row)
    await s.flush()
    return row


async def get(s: AsyncSession, user_id: str, skill_id: str) -> AgentSkill:
    row = await s.get(AgentSkill, skill_id)
    if row is None or row.user_id != user_id:
        raise LookupError("skill not found")
    return row


async def get_by_name(s: AsyncSession, user_id: str, name: str) -> AgentSkill | None:
    name = (name or "").strip().lower().lstrip("/")
    return await s.scalar(select(AgentSkill).where(AgentSkill.user_id == user_id, AgentSkill.name == name))


async def update(s: AsyncSession, user_id: str, skill_id: str, data: dict[str, Any]) -> AgentSkill:
    row = await get(s, user_id, skill_id)
    fields = clean(data, partial=True)
    if "name" in fields and fields["name"] != row.name and await get_by_name(s, user_id, fields["name"]):
        raise SkillError(f"You already have a skill called /{fields['name']}")
    for k, v in fields.items():
        setattr(row, k, v)
    await s.flush()
    return row


async def delete(s: AsyncSession, user_id: str, skill_id: str) -> None:
    await s.delete(await get(s, user_id, skill_id))
    await s.flush()


async def list_skills(s: AsyncSession, user_id: str, *, enabled_only: bool = False) -> list[AgentSkill]:
    q = select(AgentSkill).where(AgentSkill.user_id == user_id)
    if enabled_only:
        q = q.where(AgentSkill.enabled.is_(True))
    return list((await s.scalars(q.order_by(AgentSkill.uses.desc(), AgentSkill.name))).all())


async def mark_used(s: AsyncSession, row: AgentSkill) -> None:
    row.uses = (row.uses or 0) + 1
    await s.flush()


def index_text(rows: list[AgentSkill]) -> str:
    """The short list STEER sees in every run (names and descriptions only)."""
    if not rows:
        return ""
    lines = [f"- {r.name}: {r.description}" for r in rows[:INDEX_LIMIT]]
    return ("The person's saved skills. When one fits the request, call skill_use with its name first and follow "
            "its instructions:\n" + "\n".join(lines))


SKILL_CREATOR = """You are running the skill creator. Help the person turn a repeated job into a reusable STEER skill.
1. If their aim is unclear, use ask_user (with options where sensible) to learn: what the job is, when it should be
   used, the steps, the output they want (message, PDF, list...), and anything to always or never do. Ask one
   question at a time, at most four questions in total.
2. Write the skill: a short lowercase name with hyphens (it becomes the /command), a title, a one-line description
   saying WHEN to use it, and clear numbered instructions. Mention which STEER tools it needs, if any.
3. Show the draft in your reply, then call skill_create. Creating a skill always waits for the person's approval.
4. After it is approved, tell them they can use it with /<name> or just by asking."""
