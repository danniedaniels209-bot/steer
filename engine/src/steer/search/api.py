from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow

from .providers import SearchError, TavilyProvider
from .scraper import ScrapeError
from .service import OWN_KEY_NOTICES
from .userkeys import GUIDE, SearchKeyError

router = APIRouter(prefix="/v1/search", tags=["search"])


@router.get("")
async def search(q: str = Query(min_length=1, max_length=500), n: int = 5, app=Depends(get_app), user: str = Depends(current_user)):
    out = await app.engines["search"].search_detailed(q, min(max(n, 1), 10), user_id=user)
    return {**out, "results": [r.to_dict() for r in out["results"]]}


# ---- Me › Web search: the user's own Tavily key ------------------------------------------------------------

class KeyIn(BaseModel):
    api_key: str = Field(max_length=200)
    label: str = Field(default="", max_length=80)
    test: bool = True  # "Save and test": one tiny real search (uses 1 credit)


class KeyPatch(BaseModel):
    enabled: bool


def _store(app):
    return app.engines["search"].keys


@router.get("/keys/guide")
async def key_guide(user: str = Depends(current_user)):
    """Step-by-step guide for getting a free Tavily key (rendered by the app's Web search screen)."""
    return GUIDE


@router.get("/keys")
async def key_status(app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    row = await _store(app).get(s, user)
    return {"tavily": row.to_dict() if row else None, "storage_available": _store(app).available,
            "using": "your_key" if row and row.enabled else "free"}


async def _test(app, s, row) -> dict:
    secret = _store(app).decrypt(row)
    if not secret:
        ok, code, msg = False, "key_rejected", "the saved key can't be read; paste it again"
    else:
        try:
            await TavilyProvider(api_key=secret).search("weather today", 1, app.engines["search"].client)
            ok, code, msg = True, None, "Working"
        except SearchError as exc:
            ok, code = False, exc.code
            msg = GUIDE["troubleshooting"].get(exc.code) or OWN_KEY_NOTICES.get(exc.code) or "Tavily didn't accept the test search"
    row.last_test_ok, row.last_test_message, row.last_test_at = ok, msg[:300], utcnow()
    await s.commit()
    return {"ok": ok, "code": code, "message": msg}


@router.put("/keys/tavily")
async def key_save(body: KeyIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        row = await _store(app).save(s, user, "tavily", body.api_key, body.label)
    except SearchKeyError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    await s.commit()
    test = await _test(app, s, row) if body.test else None
    return {"key": row.to_dict(), "test": test}


@router.post("/keys/tavily/test")
async def key_test(app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    row = await _store(app).get(s, user)
    if row is None:
        raise HTTPException(404, "no Tavily key saved yet")
    return await _test(app, s, row)


@router.patch("/keys/tavily")
async def key_toggle(body: KeyPatch, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    row = await _store(app).get(s, user)
    if row is None:
        raise HTTPException(404, "no Tavily key saved yet")
    row.enabled = body.enabled
    await s.commit()
    _store(app).invalidate(user)
    return row.to_dict()


@router.delete("/keys/tavily", status_code=204)
async def key_delete(app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    row = await _store(app).get(s, user)
    if row is not None:
        await s.delete(row)
        await s.commit()
    _store(app).invalidate(user)


@router.get("/read")
async def read(url: str, max_chars: int = 6000, app=Depends(get_app), user: str = Depends(current_user)):
    try:
        return (await app.engines["search"].fetch(url)).to_dict(max(500, min(int(max_chars), 20000)))
    except ScrapeError as exc:
        raise HTTPException(400, str(exc)) from exc


# ---- Download from the web, page images/files/tables, crawl, open-licence images ----------------------------

from .web import WebError, list_downloads  # noqa: E402


class DownloadIn(BaseModel):
    url: str = Field(max_length=2000)
    filename: str | None = Field(default=None, max_length=120)
    licence: str | None = Field(default=None, max_length=200)
    credit: str | None = Field(default=None, max_length=300)


class CrawlIn(BaseModel):
    url: str = Field(max_length=2000)
    max_pages: int = 10
    path_prefix: str | None = Field(default=None, max_length=300)


class TablesToSheetIn(BaseModel):
    url: str = Field(max_length=2000)
    tables: list[int] | None = None
    title: str = Field(default="Tables from the web", max_length=200)


def _web(app):
    return app.engines["search"].web


def _werr(exc: WebError) -> HTTPException:
    return HTTPException(exc.status, str(exc))


@router.post("/download", status_code=201)
async def web_download(body: DownloadIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        out = await _web(app).download(s, user, body.url, filename=body.filename, licence=body.licence, credit=body.credit, gateway=app.gateway)
    except WebError as exc:
        raise _werr(exc) from exc
    await s.commit()
    return out


@router.get("/downloads")
async def web_downloads(limit: int = 50, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    return [d.to_dict() for d in await list_downloads(s, user, limit)]


@router.get("/page/images")
async def page_images(url: str, app=Depends(get_app), user: str = Depends(current_user)):
    try:
        return await _web(app).page_images(url, user_id=user)
    except WebError as exc:
        raise _werr(exc) from exc


@router.get("/page/files")
async def page_files(url: str, app=Depends(get_app), user: str = Depends(current_user)):
    try:
        return await _web(app).page_files(url, user_id=user)
    except WebError as exc:
        raise _werr(exc) from exc


@router.get("/page/tables")
async def page_tables(url: str, app=Depends(get_app), user: str = Depends(current_user)):
    try:
        return await _web(app).page_tables(url, user_id=user)
    except WebError as exc:
        raise _werr(exc) from exc


@router.post("/page/tables/spreadsheet", status_code=201)
async def page_tables_to_sheet(body: TablesToSheetIn, app=Depends(get_app), s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    from steer.files import service as files

    try:
        found = await _web(app).page_tables(body.url, user_id=user)
    except WebError as exc:
        raise _werr(exc) from exc
    chosen = [t for t in found["tables"] if body.tables is None or t["index"] in body.tables]
    if not chosen:
        raise HTTPException(404, "no tables found on that page")
    sheets = [{"name": (t["caption"] or f"Table {t['index'] + 1}")[:31], "title": t["caption"] or None, "headers": t["headers"], "rows": t["rows"]} for t in chosen]
    sheets.append({"name": "Source", "headers": ["Source page"], "rows": [[found["page"]]]})
    try:
        row = await files.create_spreadsheet(s, user, body.title, sheets, source="web_tables")
    except files.FilesError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    await s.commit()
    return row.to_dict()


@router.post("/crawl")
async def crawl(body: CrawlIn, app=Depends(get_app), user: str = Depends(current_user)):
    try:
        return await _web(app).crawl(body.url, body.max_pages, body.path_prefix, user_id=user)
    except WebError as exc:
        raise _werr(exc) from exc


@router.get("/images")
async def image_search(q: str, n: int = 8, source: str = "any", app=Depends(get_app), user: str = Depends(current_user)):
    if source not in ("any", "openverse", "commons"):
        raise HTTPException(422, "source must be any, openverse or commons")
    return await _web(app).image_search(q, n, source)
