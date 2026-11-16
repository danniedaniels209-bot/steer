"""Button endpoints: one named URL per feature, so every screen and button in the app works without the AI.

Most engines already have their own REST routes (shop, finance, calendar, habits, people, support...).
This module adds the features that so far existed only as agent tools: look-ups, calculators, money decisions,
time tools, messaging a contact, the education helpers and the content helpers.

Every endpoint is POST with the inputs as the JSON body, e.g.

    POST /v1/money/loan      {"principal": 500000, "annual_rate_pct": 24, "months": 12}
    POST /v1/lookup/weather  {"place": "Lagos"}

Response: {"tool": ..., "ok": bool, "result": {...}}. Inputs are checked against the tool's schema (422 on bad input).
Actions that send, publish or release something need ?confirm=true (the app shows "Are you sure?" first); without it
the answer is 428 with the confirmation text. No agent and no approval queue are involved: the user's tap is the decision.
Each run is written to the activity log as a direct action.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException

from steer.agent.tools import ToolRegistry
from steer.app_context import AppContext

from .deps import current_user, get_app
from .direct_tools import run_direct

# (path, tool name, screen / button label)
FEATURES: list[tuple[str, str, str]] = [
    # Look-ups
    ("/lookup/weather", "weather_forecast", "Weather forecast"),
    ("/lookup/currency", "fx_convert", "Convert currency"),
    ("/lookup/holidays", "public_holidays", "Public holidays"),
    ("/lookup/country", "country_info", "Country facts"),
    ("/lookup/wikipedia", "wikipedia_summary", "Wikipedia summary"),
    ("/lookup/books", "book_search", "Find books"),
    ("/lookup/papers", "research_papers", "Find research papers"),
    ("/lookup/doi", "verify_doi", "Check a DOI or reference"),
    # Money decisions and calculators
    ("/money/loan", "money_loan_schedule", "Loan repayments"),
    ("/money/savings-goal", "money_savings_goal", "Savings goal"),
    ("/money/rent-vs-buy", "money_rent_vs_buy", "Rent or buy"),
    ("/money/break-even", "money_break_even", "Break-even point"),
    ("/decide/compare", "decide_compare", "Compare options"),
    ("/decide/pros-cons", "decide_pros_cons", "Pros and cons"),
    ("/calc/quotation", "calc_quotation", "Make a quotation"),
    ("/calc/shift-pay", "calc_shift_pay", "Shift pay"),
    ("/calc/split-bill", "calc_split_expense", "Split a bill"),
    # Time
    ("/time/now", "time_now", "Time now (any city)"),
    ("/time/convert", "time_convert", "Convert time zones"),
    ("/time/add", "time_add", "Add or subtract time"),
    ("/time/difference", "time_difference", "Time between two dates"),
    ("/time/weekday", "weekday_of", "Day of the week"),
    ("/time/countdown", "countdown_to", "Countdown"),
    ("/time/working-days", "working_days_between", "Working days between"),
    ("/time/add-working-days", "add_working_days", "Add working days"),
    ("/time/plan-backwards", "plan_backwards", "Plan back from a deadline"),
    # Messages to contacts
    ("/messages/draft", "message_draft", "Draft a message"),
    ("/messages/send", "message_send", "Send a message"),
    # Shop: sending a drafted customer message (drafting already has /v1/shop/messages/draft)
    ("/shop/messages/send", "shop_message_send", "Send customer message"),
    # Education helpers
    ("/education/essay-coach", "edu_essay_coach", "Essay coach"),
    ("/education/homework-help", "edu_homework_helper", "Homework helper"),
    ("/education/stem-solve", "edu_stem_solve", "Maths and science solver"),
    ("/education/textbook-tutor", "edu_textbook_tutor", "Textbook tutor"),
    ("/education/language", "edu_language", "Language practice"),
    ("/education/lecture-notes", "edu_lecture_capture", "Lecture to notes"),
    ("/education/past-paper", "edu_past_paper", "Past paper practice"),
    ("/education/skill-roadmap", "edu_skill_roadmap", "Skill roadmap"),
    ("/education/course-track", "edu_course_track", "Course tracker"),
    ("/education/timetable", "edu_timetable_slot", "Timetable"),
    ("/education/group-study", "edu_group_study", "Group study"),
    ("/education/lesson-plan", "edu_lesson_plan", "Lesson plan"),
    ("/education/worksheet", "edu_worksheet", "Worksheet"),
    ("/education/marking-draft", "edu_marking_draft", "Draft marking"),
    ("/education/parent-message", "edu_parent_message_draft", "Message to parents"),
    ("/education/release-grades", "edu_grade_release", "Release grades"),
    # Content helpers
    ("/content/repurpose", "content_repurpose", "Repurpose a post"),
    ("/content/thread", "content_split_thread", "Split into a thread"),
    ("/content/plan-calendar", "content_plan_calendar", "Plan a content calendar"),
    ("/content/find-images", "content_find_images", "Find free images"),
    ("/content/publish", "content_publish", "Publish"),
    # Code
    ("/code/run", "run_python", "Run a calculation in Python"),
]


def _endpoint(tool_name: str):
    async def endpoint(
        body: dict[str, Any] = Body(default_factory=dict),
        confirm: bool = False,
        app: AppContext = Depends(get_app),
        user: str = Depends(current_user),
    ):
        tool = app.registry.get(tool_name)
        if tool is None:
            raise HTTPException(404, "this feature isn't available on this server")
        return await run_direct(app, user, tool, body, confirm)

    endpoint.__name__ = f"feature_{tool_name}"
    return endpoint


def build_router(registry: ToolRegistry | None = None) -> APIRouter:
    """One route per feature. With a registry, the tool's input schema goes into the API docs."""
    router = APIRouter(prefix="/v1", tags=["features"])
    for path, tool_name, label in FEATURES:
        tool = registry.get(tool_name) if registry else None
        extra = None
        if tool is not None:
            extra = {"requestBody": {"content": {"application/json": {"schema": tool.parameters}}}}
        router.add_api_route(
            path,
            _endpoint(tool_name),
            methods=["POST"],
            summary=label,
            description=(tool.description if tool else label),
            openapi_extra=extra,
            name=f"feature_{tool_name}",
        )
    return router


def feature_index() -> list[dict[str, str]]:
    return [{"path": f"/v1{p}", "tool": t, "label": label} for p, t, label in FEATURES]
