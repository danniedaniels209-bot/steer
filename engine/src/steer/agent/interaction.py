"""Agent-only interaction tools. The runtime intercepts both by name (agent/runtime.py), so they never run as
ordinary tools and are not offered as direct user tools (api/direct_tools.py AGENT_ONLY).

ask_user     STEER pauses and asks the person one question (optionally with choices). The run ends with status
             "needs_input" and the question is stored on the run; the app shows it and the person answers with
             POST /v1/agent/runs/{run_id}/answer, which continues the work in a new run linked by parent_run_id.
             Background runs can't ask live (nobody is watching): they must use questions_ask (morning questions).

plan_update  STEER's own to-do list for the current job: the full list each time, every item pending /
             in_progress / done / skipped. Saved on the run as it changes, so the app can show it live under the reply
             and in the run's details. The person's own to-dos are tasks (tasks_add), shown in Tasks and on Today.
"""

from __future__ import annotations

from typing import Any

from .tools import ToolContext, ToolInputError, ToolRegistry

ASK_USER = "ask_user"
PLAN_UPDATE = "plan_update"
AGENT_INTERACTION_TOOLS = {ASK_USER, PLAN_UPDATE}
PLAN_STATUSES = ("pending", "in_progress", "done", "skipped")
MAX_OPTIONS = 6
MAX_PLAN_ITEMS = 20


def clean_question(args: dict[str, Any]) -> dict[str, Any]:
    question = str(args.get("question") or "").strip()
    if not question:
        raise ToolInputError("ask_user needs a question")
    options = [str(o).strip()[:120] for o in (args.get("options") or []) if str(o).strip()]
    if len(options) > MAX_OPTIONS:
        raise ToolInputError(f"ask_user takes at most {MAX_OPTIONS} options")
    if len(set(o.lower() for o in options)) != len(options):
        raise ToolInputError("ask_user options must be different from each other")
    return {
        "question": question[:500],
        "options": options,
        "multi": bool(args.get("multi")) and len(options) > 1,
        # Free text is always allowed when there are no options; with options it is the agent's choice (default yes).
        "allow_other": True if not options else bool(args.get("allow_other", True)),
        "why": str(args.get("why") or "").strip()[:300],
    }


def clean_plan(args: dict[str, Any]) -> list[dict[str, str]]:
    items = args.get("items")
    if not isinstance(items, list) or not items:
        raise ToolInputError("plan_update needs a non-empty items list")
    if len(items) > MAX_PLAN_ITEMS:
        raise ToolInputError(f"keep the plan to at most {MAX_PLAN_ITEMS} steps")
    out: list[dict[str, str]] = []
    for it in items:
        if not isinstance(it, dict) or not str(it.get("text") or "").strip():
            raise ToolInputError("each plan item needs text")
        status = str(it.get("status") or "pending")
        if status not in PLAN_STATUSES:
            raise ToolInputError(f"plan status must be one of: {', '.join(PLAN_STATUSES)}")
        out.append({"text": str(it["text"]).strip()[:200], "status": status})
    if sum(1 for i in out if i["status"] == "in_progress") > 1:
        raise ToolInputError("only one plan step can be in_progress at a time")
    return out


def validate_answer(question: dict[str, Any], answer: Any) -> str | list[str]:
    """Check an answer against the stored question; returns the cleaned answer."""
    options = question.get("options") or []
    if isinstance(answer, list):
        if not question.get("multi"):
            raise ValueError("this question takes one answer")
        picked = [str(a).strip() for a in answer if str(a).strip()]
        if not picked:
            raise ValueError("choose at least one option")
        bad = [a for a in picked if a not in options]
        if bad and not question.get("allow_other"):
            raise ValueError("choose from the options shown")
        return picked[:MAX_OPTIONS]
    text = str(answer or "").strip()
    if not text:
        raise ValueError("the answer is empty")
    if options and text not in options and not question.get("allow_other"):
        raise ValueError("choose one of the options shown")
    return text[:2000]


def register(registry: ToolRegistry) -> None:
    @registry.tool(
        ASK_USER,
        "Ask the person ONE question and wait for their answer, when you need something only they know or the request "
        "could mean different things that lead to different results. Give 2-6 short options when there are clear "
        "choices (multi=true if several can apply); the person can also type their own answer unless allow_other is "
        "false. Say in 'why' what the answer changes. After calling this, stop: the work continues when they answer. "
        "Don't ask what you can find out with tools, and don't ask to confirm actions that already go to approval.",
        {"type": "object", "properties": {
            "question": {"type": "string"},
            "options": {"type": "array", "items": {"type": "string"}, "maxItems": MAX_OPTIONS},
            "multi": {"type": "boolean"},
            "allow_other": {"type": "boolean"},
            "why": {"type": "string"}},
         "required": ["question"]},
        engine="agent",
    )
    async def ask_user(args, ctx: ToolContext):  # executed only if called outside the runtime loop
        return {"question": clean_question(args), "note": "The runtime pauses the run here."}

    @registry.tool(
        PLAN_UPDATE,
        "Your own to-do list for the current job, shown to the person while you work. For any task with 3 or more "
        "steps, call this first with all steps (status pending), then call it again with the FULL list whenever a step "
        "starts (in_progress, one at a time) or ends (done or skipped). Keep steps short and in plain words. This is not "
        "the person's to-do list: use tasks_add for things THEY need to do.",
        {"type": "object", "properties": {
            "items": {"type": "array", "maxItems": MAX_PLAN_ITEMS, "items": {"type": "object", "properties": {
                "text": {"type": "string"},
                "status": {"type": "string", "enum": list(PLAN_STATUSES)}},
                "required": ["text", "status"]}}},
         "required": ["items"]},
        engine="agent",
    )
    async def plan_update(args, ctx: ToolContext):
        return {"ok": True, "plan": clean_plan(args)}
