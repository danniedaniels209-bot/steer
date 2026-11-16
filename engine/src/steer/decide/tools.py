from __future__ import annotations

from steer.agent.tools import ToolRegistry

from . import service as s


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=()):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="decide")

    @tool(
        "decide_compare",
        "Rank options against weighted criteria (jobs, purchases, suppliers, schools, apartments). Score each option 0-10 per criterion; set higher_is_better=false for things like price or commute time.",
        {
            "options": {"type": "array", "items": {"type": "object", "properties": {"name": {"type": "string"}, "scores": {"type": "object"}}, "required": ["name", "scores"]}},
            "criteria": {"type": "array", "items": {"type": "object", "properties": {"name": {"type": "string"}, "weight": {"type": "number"}, "higher_is_better": {"type": "boolean"}}, "required": ["name"]}},
        },
        ["options", "criteria"],
    )
    async def decide_compare(a, ctx):
        return s.weighted_compare(a["options"], a["criteria"])

    @tool("decide_pros_cons", "Weigh pros and cons (weight 1-5 each) into a lean and a confidence.", {"items": {"type": "array", "items": {"type": "object", "properties": {"text": {"type": "string"}, "side": {"type": "string", "enum": ["pro", "con"]}, "weight": {"type": "number"}}, "required": ["text", "side"]}}}, ["items"])
    async def decide_pros_cons(a, ctx):
        return s.pros_cons(a["items"])

    @tool("money_break_even", "Units needed to cover fixed costs given unit price and unit cost (small business, side hustle, events).", {"fixed_cost": {"type": "number"}, "unit_price": {"type": "number"}, "unit_cost": {"type": "number"}}, ["fixed_cost", "unit_price", "unit_cost"])
    async def money_break_even(a, ctx):
        return s.break_even(a["fixed_cost"], a["unit_price"], a["unit_cost"])

    @tool("money_loan_schedule", "Monthly payment, total interest and a sample repayment schedule for a loan.", {"principal": {"type": "number"}, "annual_rate_pct": {"type": "number"}, "months": {"type": "integer"}}, ["principal", "annual_rate_pct", "months"])
    async def money_loan_schedule(a, ctx):
        return s.loan_schedule(a["principal"], a["annual_rate_pct"], a["months"])

    @tool("money_rent_vs_buy", "Rough cash comparison of renting versus buying over a number of years. Not financial advice; say so.", {"monthly_rent": {"type": "number"}, "price": {"type": "number"}, "deposit": {"type": "number"}, "annual_rate_pct": {"type": "number"}, "years": {"type": "integer"}, "annual_costs": {"type": "number"}}, ["monthly_rent", "price", "deposit", "annual_rate_pct", "years"])
    async def money_rent_vs_buy(a, ctx):
        return s.rent_vs_buy(a["monthly_rent"], a["price"], a["deposit"], a["annual_rate_pct"], a["years"], a.get("annual_costs", 0))

    @tool("money_savings_goal", "How much to save per month and week to reach a target by a deadline, optionally with interest.", {"target": {"type": "number"}, "months": {"type": "integer"}, "current": {"type": "number"}, "annual_rate_pct": {"type": "number"}}, ["target", "months"])
    async def money_savings_goal(a, ctx):
        return s.savings_goal(a["target"], a["months"], a.get("current", 0), a.get("annual_rate_pct", 0))
