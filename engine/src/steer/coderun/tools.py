from __future__ import annotations

from steer.agent.tools import ToolContext, ToolRegistry

from .service import ALLOWED_MODULES


def register_tools(registry: ToolRegistry, app) -> None:
    if getattr(app.settings, "coderun_mode", "off") != "trusted":
        return  # disabled for untrusted deployments
    @registry.tool(
        "run_python",
        "Run a short Python program for exact calculations, statistics, dates, CSV or JSON processing. "
        "Set a variable named `result` to return a value; print() output is also returned. "
        "Optional `input_data` (any JSON) is available as the variable INPUT. No network, no files. "
        f"Allowed modules: {', '.join(ALLOWED_MODULES)}.",
        {
            "type": "object",
            "properties": {"code": {"type": "string"}, "input_data": {"description": "Any JSON value, available as INPUT"}},
            "required": ["code"],
        },
        engine="coderun",
    )
    async def run_python(args, ctx: ToolContext):
        return (await ctx.app.engines["coderun"].run(args["code"], args.get("input_data"))).to_dict()
