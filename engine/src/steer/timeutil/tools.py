from __future__ import annotations

from steer.agent.tools import ToolRegistry

from . import service as s

STEPS = {"type": "array", "items": {"type": "object", "properties": {"name": {"type": "string"}, "working_days": {"type": "integer"}}, "required": ["name", "working_days"]}}
DAYS = {"type": "array", "items": {"type": "string"}}


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=()):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="timeutil")

    @tool("time_now", "Current date and time in a time zone (IANA name, e.g. Africa/Nairobi). Call this before reasoning about 'today', 'tomorrow' or deadlines.", {"timezone": {"type": "string"}})
    async def time_now(a, ctx):
        return s.now_in(a.get("timezone"))

    @tool("time_convert", "Convert a date-time between time zones (meetings across countries).", {"datetime": {"type": "string"}, "from_timezone": {"type": "string"}, "to_timezone": {"type": "string"}}, ["datetime", "from_timezone", "to_timezone"])
    async def time_convert(a, ctx):
        return s.convert(a["datetime"], a["from_timezone"], a["to_timezone"])

    @tool("time_difference", "Exact difference between two date-times (days, hours, minutes).", {"start": {"type": "string"}, "end": {"type": "string"}, "timezone": {"type": "string"}}, ["start", "end"])
    async def time_difference(a, ctx):
        return s.difference(a["start"], a["end"], a.get("timezone"))

    @tool("time_add", "Add or subtract days/hours/minutes/weeks to a date-time (negative values subtract).", {"datetime": {"type": "string"}, "timezone": {"type": "string"}, "days": {"type": "integer"}, "hours": {"type": "integer"}, "minutes": {"type": "integer"}, "weeks": {"type": "integer"}}, ["datetime"])
    async def time_add(a, ctx):
        return s.add(a["datetime"], a.get("timezone"), int(a.get("days", 0)), int(a.get("hours", 0)), int(a.get("minutes", 0)), int(a.get("weeks", 0)))

    @tool("working_days_between", "Count working days between two dates, excluding weekends and the given holidays (YYYY-MM-DD). Use public_holidays first to get holidays.", {"start": {"type": "string"}, "end": {"type": "string"}, "holidays": DAYS, "weekend": DAYS}, ["start", "end"])
    async def working_days_between(a, ctx):
        return s.working_days(a["start"], a["end"], a.get("holidays"), a.get("weekend"))

    @tool("add_working_days", "The date N working days after (or before, if negative) a start date.", {"start": {"type": "string"}, "n": {"type": "integer"}, "holidays": DAYS, "weekend": DAYS}, ["start", "n"])
    async def add_working_days(a, ctx):
        return s.add_working_days(a["start"], int(a["n"]), a.get("holidays"), a.get("weekend"))

    @tool("countdown_to", "Time remaining until a target date-time.", {"target": {"type": "string"}, "timezone": {"type": "string"}}, ["target"])
    async def countdown_to(a, ctx):
        return s.countdown(a["target"], a.get("timezone"))

    @tool("weekday_of", "Weekday, ISO week number and day of year for a date.", {"date": {"type": "string"}}, ["date"])
    async def weekday_of(a, ctx):
        return s.weekday_of(a["date"])

    @tool("plan_backwards", "Schedule steps backwards from a deadline in working days (assignments, projects, launches, orders). Returns each step's start/end, the must-start date and whether it is already late.", {"deadline": {"type": "string"}, "steps": STEPS, "timezone": {"type": "string"}, "holidays": DAYS, "weekend": DAYS}, ["deadline", "steps"])
    async def plan_backwards(a, ctx):
        return s.plan_backwards(a["deadline"], a["steps"], a.get("timezone"), a.get("holidays"), a.get("weekend"))
