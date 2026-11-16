from __future__ import annotations

from steer.agent.tools import ToolContext, ToolInputError, ToolRegistry

from .scraper import ScrapeError


def _svc(ctx: ToolContext):
    return ctx.app.engines["search"]


def register_tools(registry: ToolRegistry, app) -> None:
    @registry.tool(
        "web_search",
        "Search the web for current information. Returns titles, links and snippets. Use web_read to read a page in full, or web_research to search and read the top pages in one call.",
        {"type": "object", "properties": {"query": {"type": "string"}, "max_results": {"type": "integer", "minimum": 1, "maximum": 10}}, "required": ["query"]},
        engine="search",
    )
    async def web_search(args, ctx: ToolContext):
        results, errors = await _svc(ctx).search(args["query"], int(args.get("max_results", 5)))
        return {"results": [r.to_dict() for r in results], "provider_errors": errors}

    @registry.tool(
        "web_read",
        "Fetch a web page and return its readable text (boilerplate removed), title and links. Use for articles, documentation, prices, product pages.",
        {"type": "object", "properties": {"url": {"type": "string"}, "max_chars": {"type": "integer", "minimum": 500, "maximum": 20000}}, "required": ["url"]},
        engine="search",
    )
    async def web_read(args, ctx: ToolContext):
        try:
            page = await _svc(ctx).fetch(args["url"])
        except ScrapeError as exc:
            raise ToolInputError(str(exc)) from exc
        return page.to_dict(int(args.get("max_chars", 6000)))

    @registry.tool(
        "web_research",
        "Search the web and read the top pages in one step. Best for questions that need facts from several sources. Cite the URLs you used.",
        {"type": "object", "properties": {"query": {"type": "string"}, "max_results": {"type": "integer", "minimum": 1, "maximum": 5}, "max_chars_per_page": {"type": "integer", "minimum": 500, "maximum": 8000}}, "required": ["query"]},
        engine="search",
    )
    async def web_research(args, ctx: ToolContext):
        return await _svc(ctx).search_and_read(args["query"], int(args.get("max_results", 3)), int(args.get("max_chars_per_page", 3000)))

    # ---- downloads, page contents, crawl, open-licence images ------------------------------------------------
    from .web import WebError, list_downloads

    def _w(ctx: ToolContext):
        return ctx.app.engines["search"].web

    async def _call(coro):
        try:
            return await coro
        except WebError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "web_download",
        "Download an image (JPG, PNG, GIF, WebP) or a file (PDF, Word, Excel, CSV, text) from a link into the user's Documents. "
        "Then it can be searched, used to make a quiz, or placed in a PDF/Word file with ![caption](document:<id>). "
        "Pass licence and credit when known (e.g. from web_image_search) so it can be attributed. Respects robots.txt; max 25 MB.",
        {"type": "object", "properties": {"url": {"type": "string"}, "filename": {"type": "string"}, "licence": {"type": "string"}, "credit": {"type": "string"}}, "required": ["url"]},
        engine="search",
    )
    async def web_download(args, ctx: ToolContext):
        return await _call(_w(ctx).download(ctx.session, ctx.user_id, args["url"], filename=args.get("filename"),
                                            licence=args.get("licence"), credit=args.get("credit"), gateway=ctx.app.gateway))

    @registry.tool(
        "web_page_images", "List the images on a web page (largest version of each, with alt text). Use web_download to save one.",
        {"type": "object", "properties": {"url": {"type": "string"}}, "required": ["url"]}, engine="search",
    )
    async def web_page_images(args, ctx: ToolContext):
        return await _call(_w(ctx).page_images(args["url"], user_id=ctx.user_id))

    @registry.tool(
        "web_page_files", "List downloadable files linked from a web page (PDF, Word, Excel, CSV, text, images): past papers, syllabuses, notes, data.",
        {"type": "object", "properties": {"url": {"type": "string"}}, "required": ["url"]}, engine="search",
    )
    async def web_page_files(args, ctx: ToolContext):
        return await _call(_w(ctx).page_files(args["url"], user_id=ctx.user_id))

    @registry.tool(
        "web_page_tables", "Read the tables on a web page as headers and rows (timetables, price lists, statistics, results). "
        "Use files_create_spreadsheet to turn them into an Excel file.",
        {"type": "object", "properties": {"url": {"type": "string"}}, "required": ["url"]}, engine="search",
    )
    async def web_page_tables(args, ctx: ToolContext):
        return await _call(_w(ctx).page_tables(args["url"], user_id=ctx.user_id))

    @registry.tool(
        "web_crawl", "Read several pages of ONE website (same site, up to 25 pages, polite, robots.txt respected), e.g. a course's notes or a documentation section. "
        "path_prefix keeps it inside one section, e.g. /biology/.",
        {"type": "object", "properties": {"url": {"type": "string"}, "max_pages": {"type": "integer", "minimum": 1, "maximum": 25}, "path_prefix": {"type": "string"}}, "required": ["url"]},
        engine="search",
    )
    async def web_crawl(args, ctx: ToolContext):
        return await _call(_w(ctx).crawl(args["url"], int(args.get("max_pages", 10)), args.get("path_prefix"), user_id=ctx.user_id))

    @registry.tool(
        "web_image_search", "Find openly licensed images (Openverse, Wikimedia Commons): diagrams, photos, maps for notes, worksheets and posts. "
        "Each result has licence and credit; pass them to web_download.",
        {"type": "object", "properties": {"query": {"type": "string"}, "limit": {"type": "integer", "minimum": 1, "maximum": 20},
                                          "source": {"type": "string", "enum": ["any", "openverse", "commons"]}}, "required": ["query"]},
        engine="search",
    )
    async def web_image_search(args, ctx: ToolContext):
        return await _w(ctx).image_search(args["query"], int(args.get("limit", 8)), args.get("source", "any"))

    @registry.tool("web_downloads_list", "List what the user downloaded from the web, with source links and licences.",
                   {"type": "object", "properties": {"limit": {"type": "integer"}}}, engine="search")
    async def web_downloads_list(args, ctx: ToolContext):
        return {"downloads": [d.to_dict() for d in await list_downloads(ctx.session, ctx.user_id, int(args.get("limit", 20)))]}
