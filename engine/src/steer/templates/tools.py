from __future__ import annotations

from steer.agent.tools import ToolContext, ToolInputError, ToolRegistry

from . import service as s


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=()):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="templates")

    @tool("templates_list", "List document templates: built-in Quotation, Invoice, Formal letter, Meeting notes, CV, Site report, plus the user's own. Shows the fields each needs.", {"category": {"type": "string"}})
    async def templates_list(a, ctx: ToolContext):
        return {"templates": [t.to_dict(with_body=False) for t in await s.list_templates(ctx.session, ctx.user_id, a.get("category"))]}

    @tool(
        "templates_fill",
        "Fill a template (by id or name) with values plus the user's saved profile, producing a finished markdown document. For quotes and invoices compute numbers with calc_quotation first and pass its lines as items. Tell the user about any missing_fields.",
        {"template": {"type": "string"}, "values": {"type": "object"}, "title": {"type": "string"}},
        ["template", "values"],
    )
    async def templates_fill(a, ctx: ToolContext):
        t = await s.find_template(ctx.session, ctx.user_id, a["template"])
        if t is None:
            raise ToolInputError(f"template '{a['template']}' not found; call templates_list")
        if not isinstance(a["values"], dict):
            raise ToolInputError("values must be an object")
        return await s.fill(ctx.session, ctx.user_id, t, dict(a["values"]), a.get("title"))

    @tool("templates_save", "Save a reusable template for the user. Placeholders: {{field}}, {{field|default}}, {{field|@other.field}}, {{#each items}}...{{this.x}}...{{/each}}, {{#if field}}...{{/if}}. Profile fields are {{profile.x}}.", {"name": {"type": "string"}, "body": {"type": "string"}, "category": {"type": "string"}, "description": {"type": "string"}}, ["name", "body"])
    async def templates_save(a, ctx: ToolContext):
        t = await s.save_template(ctx.session, ctx.user_id, a["name"], a["body"], a.get("category", "general"), a.get("description"))
        return {"template": t.to_dict(with_body=False)}

    @tool("profile_get", "The user's saved profile used to pre-fill documents (name, business, address, phone, email, bank details).", {})
    async def profile_get(a, ctx: ToolContext):
        return {"profile": await s.get_profile(ctx.session, ctx.user_id)}

    @tool("profile_update", "Save or update the user's profile with facts the user gave you. Keys like full_name, business_name, address, phone, email, location, bank_name, account_name, account_number, currency.", {"data": {"type": "object"}}, ["data"])
    async def profile_update(a, ctx: ToolContext):
        return {"profile": await s.update_profile(ctx.session, ctx.user_id, a["data"])}

    @tool("documents_generated_list", "List documents previously generated from templates.", {"limit": {"type": "integer"}})
    async def documents_generated_list(a, ctx: ToolContext):
        return {"documents": [d.to_dict(with_body=False) for d in await s.list_documents(ctx.session, ctx.user_id, int(a.get("limit", 20)))]}
