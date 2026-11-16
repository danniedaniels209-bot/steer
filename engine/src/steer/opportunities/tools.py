from __future__ import annotations

from steer.agent.tools import ToolContext, ToolRegistry

from . import service as s


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=()):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="opportunities")

    @tool(
        "opportunities_watch_add",
        "Start watching for jobs, gigs, grants or business tenders that match the user. Add RSS/Atom feed URLs from job boards, grant portals or tender sites when the user has them; web search is used too. Scholarships and admissions are not supported.",
        {"kind": {"type": "string", "enum": list(s.KINDS)}, "query": {"type": "string"}, "location": {"type": "string"}, "keywords": {"type": "array", "items": {"type": "string"}}, "exclude": {"type": "array", "items": {"type": "string"}}, "feeds": {"type": "array", "items": {"type": "string"}}, "use_web_search": {"type": "boolean"}, "min_score": {"type": "number"}},
        ["kind", "query"],
    )
    async def opportunities_watch_add(a, ctx: ToolContext):
        return {"watch": (await s.add_watch(ctx.session, ctx.user_id, a)).to_dict()}

    @tool("opportunities_watch_list", "List the user's opportunity watches.", {})
    async def opportunities_watch_list(a, ctx: ToolContext):
        return {"watches": [w.to_dict() for w in await s.list_watches(ctx.session, ctx.user_id)]}

    @tool("opportunities_check", "Check all active watches now and return new matches (normally runs on a schedule).", {"notify": {"type": "boolean"}})
    async def opportunities_check(a, ctx: ToolContext):
        res = await s.check_user(ctx.app, ctx.session, ctx.user_id, notify=bool(a.get("notify", False)))
        return {"watches_checked": res["watches"], "new": res["new"][:15], "errors": res["errors"][:5]}

    @tool("opportunities_list", "List found opportunities, best matches first. status: new (default), saved, applied, dismissed or all.", {"status": {"type": "string"}, "kind": {"type": "string"}, "limit": {"type": "integer"}})
    async def opportunities_list(a, ctx: ToolContext):
        rows = await s.list_opportunities(ctx.session, ctx.user_id, a.get("status", "new"), a.get("kind"), int(a.get("limit", 20)))
        return {"opportunities": [r.to_dict() for r in rows]}

    @tool("opportunities_mark", "Mark an opportunity as saved, applied or dismissed.", {"opportunity_id": {"type": "string"}, "status": {"type": "string", "enum": ["new", "saved", "applied", "dismissed"]}}, ["opportunity_id", "status"])
    async def opportunities_mark(a, ctx: ToolContext):
        return {"opportunity": (await s.set_status(ctx.session, ctx.user_id, a["opportunity_id"], a["status"])).to_dict()}
