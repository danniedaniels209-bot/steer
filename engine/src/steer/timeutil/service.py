"""Deterministic date/time helpers. The model is bad at date arithmetic; these tools are exact."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from steer.agent.tools import ToolInputError

WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
MAX_SPAN_DAYS = 3660  # ten years: guards loops against absurd inputs


def tz(name: str | None) -> ZoneInfo | timezone:
    if not name or name.upper() == "UTC":
        return timezone.utc
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ToolInputError(f"unknown time zone '{name}'. Use IANA names like Africa/Lagos or Europe/London.") from exc


def parse_dt(value: str, zone: str | None = None) -> datetime:
    v = str(value).strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(v)
    except ValueError:
        try:
            dt = datetime.combine(date.fromisoformat(v), time())
        except ValueError as exc:
            raise ToolInputError(f"cannot parse date/time '{value}'. Use ISO 8601 like 2026-11-14 or 2026-11-14T09:30.") from exc
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=tz(zone))
    return dt


def now_in(zone: str | None = None) -> dict:
    z = tz(zone)
    n = datetime.now(z)
    return {"iso": n.isoformat(timespec="seconds"), "date": n.date().isoformat(), "time": n.strftime("%H:%M"), "weekday": WEEKDAYS[n.weekday()], "timezone": str(z), "utc_offset": n.strftime("%z")}


def convert(value: str, from_zone: str, to_zone: str) -> dict:
    dt = parse_dt(value, from_zone)
    out = dt.astimezone(tz(to_zone))
    return {"input": dt.isoformat(timespec="minutes"), "output": out.isoformat(timespec="minutes"), "output_weekday": WEEKDAYS[out.weekday()], "day_shift": (out.date() - dt.date()).days}


def difference(start: str, end: str, zone: str | None = None) -> dict:
    a, b = parse_dt(start, zone), parse_dt(end, zone)
    delta = b - a
    secs = int(delta.total_seconds())
    sign = "-" if secs < 0 else ""
    days, rem = divmod(abs(secs), 86400)
    hours, rem = divmod(rem, 3600)
    minutes = rem // 60
    return {
        "total_days": round(secs / 86400, 4),
        "total_hours": round(secs / 3600, 2),
        "total_minutes": int(secs / 60),
        "human": f"{sign}{days}d {hours}h {minutes}m",
        "weeks": round(secs / 604800, 2),
    }


def add(value: str, zone: str | None = None, days: int = 0, hours: int = 0, minutes: int = 0, weeks: int = 0) -> dict:
    dt = parse_dt(value, zone) + timedelta(days=days, hours=hours, minutes=minutes, weeks=weeks)
    return {"result": dt.isoformat(timespec="minutes"), "weekday": WEEKDAYS[dt.weekday()]}


def _weekend(weekend: list[str] | None) -> set[int]:
    try:
        wk = {WEEKDAYS.index(w.strip().lower()) for w in (weekend if weekend is not None else ["saturday", "sunday"])}
    except ValueError as exc:
        raise ToolInputError("weekend must be weekday names like 'friday' or 'sunday'") from exc
    if len(wk) >= 7:
        raise ToolInputError("weekend cannot cover all seven days")
    return wk


def _holidays(holidays: list[str] | None) -> set[date]:
    try:
        return {date.fromisoformat(h) for h in (holidays or [])}
    except ValueError as exc:
        raise ToolInputError(f"bad holiday date: {exc}") from exc


def working_days(start: str, end: str, holidays: list[str] | None = None, weekend: list[str] | None = None) -> dict:
    a, b = parse_dt(start).date(), parse_dt(end).date()
    if b < a:
        a, b = b, a
    if (b - a).days > MAX_SPAN_DAYS:
        raise ToolInputError("date range is too long (max about ten years)")
    wk, hol = _weekend(weekend), _holidays(holidays)
    count = sum(1 for i in range((b - a).days + 1) if (d := a + timedelta(days=i)).weekday() not in wk and d not in hol)
    return {"start": a.isoformat(), "end": b.isoformat(), "working_days": count, "calendar_days": (b - a).days + 1}


def add_working_days(start: str, n: int, holidays: list[str] | None = None, weekend: list[str] | None = None) -> dict:
    n = int(n)
    if abs(n) > 2600:
        raise ToolInputError("n is too large (max 2600 working days)")
    d = parse_dt(start).date()
    wk, hol = _weekend(weekend), _holidays(holidays)
    step = 1 if n >= 0 else -1
    left = abs(n)
    while left:
        d += timedelta(days=step)
        if d.weekday() not in wk and d not in hol:
            left -= 1
    return {"result": d.isoformat(), "weekday": WEEKDAYS[d.weekday()]}


def countdown(target: str, zone: str | None = None) -> dict:
    t = parse_dt(target, zone)
    n = datetime.now(t.tzinfo)
    d = difference(n.isoformat(), t.isoformat())
    return {"target": t.isoformat(timespec="minutes"), "now": n.isoformat(timespec="minutes"), "remaining": d["human"], "days_left": int(d["total_days"]), "passed": t < n}


def weekday_of(value: str) -> dict:
    d = parse_dt(value).date()
    return {"date": d.isoformat(), "weekday": WEEKDAYS[d.weekday()], "iso_week": d.isocalendar()[1], "day_of_year": d.timetuple().tm_yday}


def plan_backwards(deadline: str, steps: list[dict], zone: str | None = None, holidays: list[str] | None = None, weekend: list[str] | None = None, today: date | None = None) -> dict:
    """Schedule steps backwards from a deadline. Each step {name, working_days}; the last step ends on the deadline
    (moved back to the nearest working day if the deadline itself is a day off)."""
    if not steps:
        raise ToolInputError("steps must not be empty")
    if len(steps) > 100 or sum(int(st.get("working_days", 1) or 1) for st in steps) > 2600:
        raise ToolInputError("too many steps or days (max 100 steps, 2600 working days)")
    wk, hol = _weekend(weekend), _holidays(holidays)
    cursor = parse_dt(deadline, zone).date()
    if cursor.year < 1900:
        raise ToolInputError("deadline is too far in the past")
    while cursor.weekday() in wk or cursor in hol:
        cursor -= timedelta(days=1)
    plan = []
    for st in reversed(steps):
        dur = int(st.get("working_days", 1))
        if dur < 1:
            raise ToolInputError("each step needs working_days >= 1")
        start = date.fromisoformat(add_working_days(cursor.isoformat(), -(dur - 1), holidays, weekend)["result"]) if dur > 1 else cursor
        plan.append({"step": st.get("name", "step"), "start": start.isoformat(), "end": cursor.isoformat(), "working_days": dur})
        cursor = date.fromisoformat(add_working_days(start.isoformat(), -1, holidays, weekend)["result"])
    plan.reverse()
    today = today or datetime.now(tz(zone)).date()
    return {"deadline": parse_dt(deadline, zone).date().isoformat(), "plan": plan, "must_start_by": plan[0]["start"], "already_late": date.fromisoformat(plan[0]["start"]) < today}
