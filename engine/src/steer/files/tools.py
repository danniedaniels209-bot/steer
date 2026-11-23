from __future__ import annotations

import re

from steer.agent.tools import ToolContext, ToolInputError, ToolRegistry

from . import service as svc

BLOCKS_HELP = ("Write the content as markdown: # headings, paragraphs, - bullets, 1. numbered lists, | tables |, > quotes, ``` code ```, "
               "a line '<!-- pagebreak -->' for a new page, ![caption](document:<id>) for an image the user has stored "
               "(download web images first with web_download), and ![caption](generate: <clear visual description>) to create a NEW "
               "illustration with FLUX right there (avoid asking for text inside images; max 6 per document). "
               "IMAGES ONLY WHEN ASKED: add a picture only if the person asked for images, pictures, photos, illustrations, "
               "a diagram, a logo or a poster. Otherwise make a text-only document. For a picture from the web: web_image_search "
               "(or web_page_images), then web_download it, then place it with ![caption](document:<id>).")


def _images_ok() -> bool:
    from steer.agent.request_intent import asked_for_images

    return asked_for_images()


IMAGE_MD = re.compile(r"^[ \t]*!\[[^\]]*\]\((?:document|generate):[^)]*\)[ \t]*\r?\n?", re.MULTILINE)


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
        from steer.agent.request_intent import NOT_ASKED, asked_for_images

        markdown, note = a["markdown"], None
        if not asked_for_images():
            # enforced here, not just requested of the AI: no pictures the person did not ask for
            cleaned = IMAGE_MD.sub("", markdown)
            if cleaned != markdown:
                markdown, note = cleaned, NOT_ASKED
        out = await run(svc.create_document(ctx.session, ctx.user_id, a["format"], a["title"], markdown=markdown,
                                            subtitle=a.get("subtitle", ""), landscape=bool(a.get("landscape")), app=ctx.app))
        if note and isinstance(out, dict):
            out["note"] = note
        return out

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
           "illustrate": {"type": "boolean", "description": "add a new illustration made with FLUX (quiz, lesson_plan, deck); only when the person asked for pictures"}},
          ["kind", "format"])
    async def files_export(a, ctx: ToolContext):
        return await run(svc.export_item(ctx.session, ctx.user_id, a["kind"], a.get("id"), a["format"], answers=a.get("answers", "separate"),
                                         year=a.get("year"), month=a.get("month"), class_name=a.get("class_name"),
                                         illustrate=bool(a.get("illustrate")) and _images_ok(), app=ctx.app))

    @tool("files_list", "List the PDF, Word and Excel files STEER has made for the user, newest first.", {"limit": {"type": "integer"}})
    async def files_list(a, ctx: ToolContext):
        return {"files": [f.to_dict() for f in await svc.list_files(ctx.session, ctx.user_id, int(a.get("limit", 20)))]}
