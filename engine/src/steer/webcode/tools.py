"""Agent tools for the code studio: STEER writes HTML/CSS/JS projects (games, learning tools, small apps).

Creating and changing a project only touches the person's own sealed projects, so it runs without approval and keeps
an Undo history. Deleting needs approval."""

from __future__ import annotations

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import service

FILES_SCHEMA = {"type": "object", "description": "File name -> full file text. Only .html, .css and .js. Must include "
                "index.html. Example: {\"index.html\": \"...\", \"style.css\": \"...\", \"script.js\": \"...\"}",
                "additionalProperties": {"type": "string"}}


def register_tools(registry: ToolRegistry, app) -> None:
    @registry.tool(
        "webcode_create",
        "Build a new web project for the person (a game, an educational/learning tool or a small app) using ONLY HTML, "
        "CSS and JavaScript. Self-contained: no CDNs, libraries, web fonts, remote images or network calls (blocked). "
        "Mobile first (360 px), touch controls, 48 px targets. Use canvas/SVG/CSS for graphics. Include index.html.",
        {"type": "object", "properties": {
            "title": {"type": "string", "description": "Short name, e.g. 'Fraction Pizza Quiz'"},
            "description": {"type": "string", "description": "One or two sentences: what it is and how to use it"},
            "kind": {"type": "string", "enum": list(service.KINDS)},
            "files": FILES_SCHEMA}, "required": ["title", "files"]},
        engine="webcode",
    )
    async def webcode_create(args, ctx: ToolContext):
        try:
            row = await service.create(ctx.session, ctx.user_id, title=args.get("title"), description=args.get("description", ""),
                                       kind=args.get("kind", "app"), files=args.get("files") or {}, created_by="steer")
        except service.WebCodeError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"project": row.to_dict(), "summary": f"Built '{row.title}' ({len(row.files)} files). Ready to open in Code studio."}

    @registry.tool(
        "webcode_update",
        "Change an existing web project: add or replace files (only .html, .css, .js), remove files, or rename it. The "
        "previous version is kept so the person can Undo. Get the current files first with webcode_get.",
        {"type": "object", "properties": {
            "project_id": {"type": "string"}, "files": FILES_SCHEMA,
            "remove": {"type": "array", "items": {"type": "string"}, "description": "File names to delete"},
            "replace_all": {"type": "boolean", "description": "True = files is the complete new set"},
            "title": {"type": "string"}, "description": {"type": "string"}, "kind": {"type": "string", "enum": list(service.KINDS)}},
         "required": ["project_id"]},
        engine="webcode",
    )
    async def webcode_update(args, ctx: ToolContext):
        try:
            row = await service.update(ctx.session, ctx.user_id, args["project_id"], files=args.get("files"),
                                       remove=args.get("remove"), replace_all=bool(args.get("replace_all")),
                                       title=args.get("title"), description=args.get("description"), kind=args.get("kind"))
        except (service.WebCodeError, LookupError) as exc:
            raise ToolInputError(str(exc)) from exc
        return {"project": row.to_dict(), "summary": f"Updated '{row.title}' to version {row.version}."}

    @registry.tool(
        "webcode_get",
        "Get a web project's files (to read or improve them).",
        {"type": "object", "properties": {"project_id": {"type": "string"}}, "required": ["project_id"]},
        engine="webcode",
    )
    async def webcode_get(args, ctx: ToolContext):
        try:
            return {"project": (await service.get(ctx.session, ctx.user_id, args["project_id"])).to_dict(with_files=True)}
        except LookupError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "webcode_list",
        "List the person's web projects (games, learning tools, apps).",
        {"type": "object", "properties": {}},
        engine="webcode",
    )
    async def webcode_list(args, ctx: ToolContext):
        return {"projects": [p.to_dict() for p in await service.list_projects(ctx.session, ctx.user_id)]}

    @registry.tool(
        "webcode_check",
        "Check files before saving: only HTML/CSS/JS, has index.html, no internet resources, within size limits. "
        "Returns ok or the exact problem to fix.",
        {"type": "object", "properties": {"files": FILES_SCHEMA}, "required": ["files"]},
        engine="webcode",
    )
    async def webcode_check(args, ctx: ToolContext):
        try:
            clean = service.check_files(args.get("files") or {})
        except service.WebCodeError as exc:
            return {"ok": False, "problem": str(exc)}
        return {"ok": True, "files": sorted(clean), "summary": "Files pass the checks."}

    @registry.tool(
        "webcode_delete",
        "Delete a web project. Needs the person's approval.",
        {"type": "object", "properties": {"project_id": {"type": "string"}}, "required": ["project_id"]},
        engine="webcode",
        permission=Permission.APPROVAL,
    )
    async def webcode_delete(args, ctx: ToolContext):
        try:
            await service.delete(ctx.session, ctx.user_id, args["project_id"])
        except LookupError as exc:
            raise ToolInputError(str(exc)) from exc
        return {"deleted": args["project_id"]}
