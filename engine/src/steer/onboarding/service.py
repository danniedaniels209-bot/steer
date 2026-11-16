"""Onboarding interview and learning from approvals.

The interview is deterministic: fixed questions, validated answers, then finish() writes them where the rest of
STEER reads them: memory, document profile, writing voice, notification quiet hours and time zone, the morning
briefing schedule and the autonomy dial. Every write is listed in state.applied so the user can see what was saved.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow

from .models import OnboardingState

ROLES = ["student", "employee", "business owner", "market trader", "freelancer", "teacher", "health worker", "tradesperson", "creator", "job seeker", "parent", "other"]
GOALS = ["money", "study", "shop", "clients and email", "schedule", "writing content", "habits and routines", "travel", "documents and forms"]
GOAL_AREAS = {
    "money": "money", "study": "study", "shop": "shop", "clients and email": "email", "schedule": "calendar",
    "writing content": "content", "habits and routines": "habits", "travel": "travel", "documents and forms": "documents",
}


@dataclass
class Question:
    id: str
    prompt: str
    kind: str  # text | choice | multi | timezone | currency | hours | time | autonomy | voice
    help: str = ""
    options: list[str] = field(default_factory=list)
    optional: bool = False

    def to_dict(self) -> dict:
        return {"id": self.id, "prompt": self.prompt, "kind": self.kind, "help": self.help, "options": self.options, "optional": self.optional}


QUESTIONS: list[Question] = [
    Question("name", "What should STEER call you?", "text", "Your first name or nickname."),
    Question("role", "What do you mostly do?", "choice", "Pick the closest. You can add details next.", ROLES),
    Question("work", "Tell me a little about your work or studies.", "text", "For example: 'I run a print shop in Ikeja' or 'final-year nursing student'.", optional=True),
    Question("goals", "What do you want help with most?", "multi", "Pick any.", GOALS),
    Question("timezone", "Which time zone are you in?", "timezone", "For example Africa/Lagos, Europe/London, America/New_York."),
    Question("currency", "What currency do you use most?", "currency", "Three letters, for example NGN, KES, GHS, USD, GBP, EUR."),
    Question("quiet", "When should STEER stay quiet?", "hours", "Start and end hour, for example 22 and 7. Urgent things can still reach you."),
    Question("briefing", "When would you like your morning briefing?", "time", "For example 06:30."),
    Question("autonomy", "How much should STEER do on its own?", "autonomy", "Careful: prepare everything, ask before changes. Balanced: routine work alone, ask for anything important. Hands-off: most freedom; sending and paying still ask.", ["careful", "balanced", "hands-off"]),
    Question("voice", "How do you like to write?", "voice", "Describe your tone (for example 'friendly and direct') and optionally paste something you wrote.", optional=True),
]
QMAP = {q.id: q for q in QUESTIONS}

AUTONOMY_PRESETS = {
    "careful": {"*": "draft", "tasks": "draft", "habits": "approve"},
    "balanced": {},  # engine defaults
    "hands-off": {"*": "approve", "money": "draft", "messages": "draft", "email": "approve"},
}


class AnswerError(ValueError):
    pass


def validate(q: Question, value: Any) -> Any:
    if value in (None, "", [], {}):
        if q.optional:
            return None
        raise AnswerError("this question needs an answer (or skip it)")
    if q.kind == "text":
        v = str(value).strip()
        if len(v) > 500:
            raise AnswerError("please keep it under 500 characters")
        return v
    if q.kind == "choice":
        v = str(value).strip().lower()
        if v not in q.options:
            raise AnswerError(f"choose one of: {', '.join(q.options)}")
        return v
    if q.kind == "multi":
        vals = value if isinstance(value, list) else [value]
        out = [str(v).strip().lower() for v in vals]
        bad = [v for v in out if v not in q.options]
        if bad:
            raise AnswerError(f"unknown option(s): {', '.join(bad)}")
        return sorted(set(out), key=q.options.index)
    if q.kind == "timezone":
        v = str(value).strip()
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise AnswerError("use a time zone name like Africa/Lagos or Europe/London") from exc
        return v
    if q.kind == "currency":
        v = str(value).strip().upper()
        if not re.fullmatch(r"[A-Z]{3}", v):
            raise AnswerError("use a three-letter currency code like NGN or USD")
        return v
    if q.kind == "hours":
        if not isinstance(value, dict) or "start" not in value or "end" not in value:
            raise AnswerError('send {"start": 22, "end": 7}')
        try:
            start, end = int(value["start"]), int(value["end"])
        except (TypeError, ValueError) as exc:
            raise AnswerError("hours must be whole numbers 0-23") from exc
        if not (0 <= start <= 23 and 0 <= end <= 23) or start == end:
            raise AnswerError("hours must be 0-23 and different")
        return {"start": start, "end": end}
    if q.kind == "time":
        m = re.fullmatch(r"(\d{1,2}):(\d{2})", str(value).strip())
        if not m or not (0 <= int(m.group(1)) <= 23 and 0 <= int(m.group(2)) <= 59):
            raise AnswerError("use HH:MM, for example 06:30")
        return f"{int(m.group(1)):02d}:{m.group(2)}"
    if q.kind == "autonomy":
        v = str(value).strip().lower()
        if v not in q.options:
            raise AnswerError(f"choose one of: {', '.join(q.options)}")
        return v
    if q.kind == "voice":
        if isinstance(value, str):
            value = {"tone": value}
        if not isinstance(value, dict):
            raise AnswerError('send {"tone": "...", "sample": "..."}')
        tone = str(value.get("tone") or "").strip()[:300]
        sample = str(value.get("sample") or "").strip()[:2000]
        if not tone and not sample:
            return None
        return {"tone": tone, "sample": sample}
    raise AnswerError("unknown question type")


async def get_state(s: AsyncSession, user_id: str, create: bool = True) -> OnboardingState | None:
    st = await s.get(OnboardingState, user_id)
    if st is None and create:
        st = OnboardingState(user_id=user_id, answers={}, skipped=[], applied={})
        s.add(st)
        await s.flush()
    return st


def next_question(st: OnboardingState) -> Question | None:
    for q in QUESTIONS:
        if q.id not in (st.answers or {}) and q.id not in (st.skipped or []):
            return q
    return None


def view(st: OnboardingState) -> dict:
    nq = next_question(st)
    done = len(st.answers or {}) + len(st.skipped or [])
    return {
        "status": st.status,
        "next_question": nq.to_dict() if nq and st.status != "completed" else None,
        "progress": {"answered": done, "total": len(QUESTIONS)},
        "answers": st.answers or {},
        "skipped": st.skipped or [],
        "applied": st.applied or {},
        "can_finish": nq is None or all(QMAP[q].optional or q in (st.answers or {}) or q in (st.skipped or []) for q in QMAP if q != (nq.id if nq else None)),
    }


async def answer(s: AsyncSession, user_id: str, question_id: str, value: Any) -> dict:
    q = QMAP.get(question_id)
    if q is None:
        raise AnswerError(f"unknown question '{question_id}'")
    st = await get_state(s, user_id)
    clean = validate(q, value)
    answers = dict(st.answers or {})
    skipped = [x for x in (st.skipped or []) if x != question_id]
    if clean is None:
        skipped.append(question_id)
        answers.pop(question_id, None)
    else:
        answers[question_id] = clean
    st.answers, st.skipped = answers, skipped
    await s.flush()
    return view(st)


async def skip(s: AsyncSession, user_id: str, question_id: str) -> dict:
    if question_id not in QMAP:
        raise AnswerError(f"unknown question '{question_id}'")
    st = await get_state(s, user_id)
    answers = dict(st.answers or {})
    answers.pop(question_id, None)
    st.answers = answers
    st.skipped = sorted(set((st.skipped or []) + [question_id]), key=lambda x: list(QMAP).index(x))
    await s.flush()
    return view(st)


async def restart(s: AsyncSession, user_id: str) -> dict:
    st = await get_state(s, user_id)
    st.status, st.answers, st.skipped, st.applied, st.completed_at = "in_progress", {}, [], {}, None
    await s.flush()
    return view(st)


async def finish(app, s: AsyncSession, user_id: str) -> dict:
    """Write the answers into the rest of STEER. Each part is best-effort and reported in `applied`."""
    st = await get_state(s, user_id)
    a = dict(st.answers or {})
    applied: dict[str, Any] = {}
    errors: dict[str, str] = {}

    # 1. Memory: who the user is.
    facts = []
    if a.get("name"):
        facts.append(("preference", f"The user likes to be called {a['name']}.", ["name"]))
    if a.get("role"):
        facts.append(("fact", f"The user is a {a['role']}.", ["role"]))
    if a.get("work"):
        facts.append(("fact", f"About the user's work or studies: {a['work']}", ["work"]))
    if a.get("goals"):
        facts.append(("goal", "The user wants help most with: " + ", ".join(a["goals"]) + ".", ["goals"]))
    if a.get("timezone"):
        facts.append(("fact", f"The user's time zone is {a['timezone']}.", ["timezone"]))
    if a.get("currency"):
        facts.append(("preference", f"The user's main currency is {a['currency']}.", ["money"]))
    if a.get("briefing"):
        facts.append(("routine", f"The user wants the morning briefing at {a['briefing']}.", ["routine"]))
    try:
        from steer.memory.service import remember_memory

        for category, text, tags in facts:
            await remember_memory(s, user_id, text, category=category, tags=tags + ["onboarding"], source="onboarding", pinned=True)
        applied["memory"] = len(facts)
    except Exception as exc:  # noqa: BLE001
        errors["memory"] = str(exc)

    # 2. Document profile.
    try:
        from steer.templates.service import update_profile

        prof = {k: v for k, v in {"preferred_name": a.get("name"), "currency": a.get("currency"), "occupation": a.get("role")}.items() if v}
        if prof:
            await update_profile(s, user_id, prof)
            applied["profile"] = sorted(prof)
    except Exception as exc:  # noqa: BLE001
        errors["profile"] = str(exc)

    # 3. Writing voice.
    try:
        if a.get("voice"):
            from steer.content.service import update_voice

            data = {"tone": a["voice"].get("tone") or None}
            if a["voice"].get("sample"):
                data["add_sample"] = a["voice"]["sample"]
            await update_voice(s, user_id, data)
            applied["voice"] = True
    except Exception as exc:  # noqa: BLE001
        errors["voice"] = str(exc)

    # 4. Autonomy dial.
    try:
        if a.get("autonomy"):
            from steer.autonomy.service import AREAS, set_levels

            preset = AUTONOMY_PRESETS[a["autonomy"]]
            levels = {area: preset.get(area, preset.get("*")) for area in AREAS if preset.get(area, preset.get("*"))}
            # Areas the user did not pick as goals stay at least as careful as the preset.
            if levels:
                await set_levels(s, user_id, levels)
            applied["autonomy"] = a["autonomy"]
    except Exception as exc:  # noqa: BLE001
        errors["autonomy"] = str(exc)

    await s.commit()  # notification prefs and scheduler commit their own sessions below

    # 5. Quiet hours and time zone for notifications.
    try:
        if a.get("quiet") or a.get("timezone"):
            from steer.notifications.service import update_prefs

            kw: dict[str, Any] = {}
            if a.get("quiet"):
                kw.update(quiet_enabled=True, quiet_start_hour=a["quiet"]["start"], quiet_end_hour=a["quiet"]["end"])
            if a.get("timezone"):
                kw["timezone_name"] = a["timezone"]
            await update_prefs(s, user_id, **kw)
            applied["notifications"] = sorted(kw)
    except Exception as exc:  # noqa: BLE001
        errors["notifications"] = str(exc)

    # 6. Morning briefing schedule.
    try:
        if a.get("briefing") and app.engines.get("scheduler") is not None:
            from steer.scheduler.service import create_schedule, list_schedules

            hh, mm = (int(x) for x in a["briefing"].split(":"))
            existing = [sc for sc in await list_schedules(s, user_id) if getattr(sc, "name", "") == "Morning briefing"]
            if not existing:
                await create_schedule(s, user_id, "Morning briefing", "briefing.generate", f"{mm} {hh} * * *",
                                      timezone_name=a.get("timezone") or "UTC", payload={"kind": "morning", "notify": True})
                applied["briefing_schedule"] = f"{a['briefing']} {a.get('timezone') or 'UTC'}"
            else:
                applied["briefing_schedule"] = "already scheduled"
    except Exception as exc:  # noqa: BLE001
        errors["briefing_schedule"] = str(exc)

    st = await get_state(s, user_id)
    st.status, st.completed_at, st.applied = "completed", utcnow(), {**applied, **({"errors": errors} if errors else {})}
    await s.commit()
    return view(st)


# ---------------- learning from approvals ----------------

async def learn_from_decision(app, user_id: str, approval, decision: str) -> None:
    """Called after the user approves, edits or rejects an action. Rejections and edits become preferences."""
    from steer.memory.service import remember_memory

    note = (getattr(approval, "decision_note", None) or "").strip()
    summary = getattr(approval, "summary", "") or approval.tool_name
    text = None
    if decision == "rejected":
        text = f"The user declined: {summary}." + (f" Reason: {note}" if note else "")
    elif decision == "edited":
        text = f"The user corrected STEER's proposal for {approval.tool_name} ({summary})." + (f" Note: {note}" if note else "")
    if not text:
        return
    async with app.db.session_factory() as s:
        await remember_memory(s, user_id, text, category="preference", tags=["feedback", approval.tool_name], source="approvals", confidence=0.7)
        await s.commit()
