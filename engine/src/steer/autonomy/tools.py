from __future__ import annotations

from steer.agent.tools import ToolContext, ToolRegistry

from . import service as s


def register_tools(registry: ToolRegistry, app) -> None:
    @registry.tool(
        "autonomy_get",
        "How much freedom the user has given STEER in each area (off, suggest, draft, approve, act). Check this before "
        "planning background work. Only the user can change these, in Settings.",
        {"type": "object", "properties": {}},
        engine="autonomy",
    )
    async def autonomy_get(a, ctx: ToolContext):
        levels = await s.get_levels(ctx.session, ctx.user_id)
        return {"areas": [lv.to_dict() for lv in levels.values()], "levels": s.LEVELS}
