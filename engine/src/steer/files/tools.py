from __future__ import annotations

from steer.agent.tools import ToolContext, ToolInputError, ToolRegistry

from . import service as svc

BLOCKS_HELP = ("Write the content as markdown: # headings, paragraphs, - bullets, 1. numbered lists, | tables |, > quotes, ``` code ```, "
               "a line '<!-- pagebreak -->' for a new page, ![caption](document:<id>) for an image the user has stored "
               "(download web images first with web_download), and ![caption](generate: <clear visual description>) to create a NEW "
               "illustration with FLUX right there (great for worksheets, notes, flashcards, posters; avoid asking for text inside images; "
               "max 6 per document).")


def register_tools(registry: ToolRegistry, app) -> None:
    def tool(name, desc, props, required=()):
        return registry.tool(name, desc, {"type": "object", "properties": props, "required": list(required)}, engine="files")

    async def run(coro):
        try:
            row = await coro
        except svc.FilesError as exc:
            raise ToolInputError(str(exc)) from exc
        out = {"file": row.to_dict(), "note": "Tell the user the file is ready and give the download link."}
        if getattr(row, "warnings", None):
            out["warnings"] = row.warnings
        return out

    @tool("files_create_document",
          "Create a real PDF or Word (.docx) file: notes, study guides, essays, letters, reports, worksheets, exam papers, handouts. " + BLOCKS_HELP,
          {"format": {"type": "string", "enum": ["pdf", "docx"]}, "title": {"type": "string"}, "markdown": {"type": "string"},
           "subtitle": {"type": "string"}, "landscape": {"type": "boolean"}},
          ["format", "title", "markdown"])
    async def files_create_document(a, ctx: ToolContext):
        return await run(svc.create_document(ctx.session, ctx.user_id, a["format"], a["title"], markdown=a["markdown"],
                                             subtitle=a.get("subtitle", ""), landscape=bool(a.get("landscape")), app=ctx.app))

    @tool("files_create_spreadsheet",
          "Create a real Excel (.xlsx) file with one or more sheets: tables of data, budgets, gradebooks, timetables, comparison tables, "
          "data pulled from web pages. Numbers should be numbers. column_types maps a header to number|integer|money|percent|date|text. "
          "totals lists headers to sum. chart = {type: bar|line|pie, title, x: header, y: [headers]}. Formulas only if allow_formulas is true.",
          {"title": {"type": "string"},
           "sheets": {"type": "array", "items": {"type": "object", "properties": {
               "name": {"type": "string"}, "title": {"type": "string"}, "headers": {"type": "array", "items": {"type": "string"}},
               "rows": {"type": "array", "items": {"type": "array"}}, "column_types": {"type": "object"},
               "totals": {"type": "array", "items": {"type": "string"}}, "chart": {"type": "object"}, "allow_formulas": {"type": "boolean"}},
               "required": ["headers", "rows"]}}},
          ["title", "sheets"])
    async def files_create_spreadsheet(a, ctx: ToolContext):
        return await run(svc.create_spreadsheet(ctx.session, ctx.user_id, a["title"], a["sheets"]))

    @tool("files_export",
          "Turn something the user already has into a file: quiz (exam paper, answers separate|inline|none), lesson_plan, deck (flashcards; pdf, docx or xlsx), "
          "gradebook (xlsx, optional class_name), expenses (xlsx for year+month), template_document (invoice, quotation, letter).",
          {"kind": {"type": "string", "enum": list(svc.EXPORT_KINDS)}, "id": {"type": "string"},
           "format": {"type": "string", "enum": ["pdf", "docx", "xlsx"]}, "answers": {"type": "string", "enum": ["separate", "inline", "none"]},
           "year": {"type": "integer"}, "month": {"type": "integer"}, "class_name": {"type": "string"},
           "illustrate": {"type": "boolean", "description": "add a new illustration made with FLUX (quiz, lesson_plan, deck)"}},
          ["kind", "format"])
    async def files_export(a, ctx: ToolContext):
        return await run(svc.export_item(ctx.session, ctx.user_id, a["kind"], a.get("id"), a["format"], answers=a.get("answers", "separate"),
                                         year=a.get("year"), month=a.get("month"), class_name=a.get("class_name"),
                                         illustrate=bool(a.get("illustrate")), app=ctx.app))

    @tool("files_list", "List the PDF, Word and Excel files STEER has made for the user, newest first.", {"limit": {"type": "integer"}})
    async def files_list(a, ctx: ToolContext):
        return {"files": [f.to_dict() for f in await svc.list_files(ctx.session, ctx.user_id, int(a.get("limit", 20)))]}
