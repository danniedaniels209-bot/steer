"""Downloading images and files, reading a page's images/files/tables, crawling, and open-licence image search."""

import io
import ipaddress as _ip

import httpx
import pytest
import respx
from openpyxl import load_workbook
from PIL import Image

from steer.search.web import sniff
from tests.conftest import USER


@pytest.fixture(autouse=True)
def _no_real_dns(monkeypatch):
    def fake_is_private(host: str) -> bool:
        if host in ("localhost",) or host.endswith(".local"):
            return True
        try:
            ip = _ip.ip_address(host)
        except ValueError:
            return False
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved

    monkeypatch.setattr("steer.search.scraper.is_private_host", fake_is_private)


@pytest.fixture(autouse=True)
def _dirs(tmp_path, monkeypatch):
    monkeypatch.setenv("STEER_DOCUMENTS_DIR", str(tmp_path / "docs"))
    monkeypatch.setenv("STEER_FILES_DIR", str(tmp_path / "files"))


def png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (20, 120, 60)).save(buf, "PNG")
    return buf.getvalue()


PAGE = """<html><head><title>Cells</title><meta property="og:image" content="/og.png"></head><body><main>
<h1>Cell biology</h1><p>Cells are the basic unit of life.</p>
<img src="/img/cell-small.png" srcset="/img/cell-small.png 300w, /img/cell-large.png 1200w" alt="Animal cell diagram">
<img src="/pixel.gif" width="1" height="1">
<a href="/papers/2024-paper.pdf">2024 past paper</a> <a href="/notes.docx">Notes</a> <a href="/about">About</a>
<table><caption>Organelles</caption><tr><th>Organelle</th><th>Job</th></tr><tr><td>Nucleus</td><td>Holds DNA</td></tr>
<tr><td>Mitochondria</td><td>Releases energy</td></tr></table>
</main></body></html>"""


def site(robots: str = "User-agent: *\nAllow: /\n"):
    respx.get("https://school.example/robots.txt").mock(return_value=httpx.Response(200, text=robots))
    respx.get("https://school.example/cells").mock(return_value=httpx.Response(200, html=PAGE))


def test_sniff_by_bytes_not_by_name():
    assert sniff(png(), "https://x/a.pdf", "application/pdf")[0] == "image"
    assert sniff(b"%PDF-1.7 ...", "https://x/file", "application/octet-stream")[1] == ".pdf"
    assert sniff(b"<svg onload=alert(1)>", "https://x/a.png", "image/png") is None
    assert sniff(b"<!doctype html><html>", "https://x/a.csv", "text/csv") is None


@pytest.mark.asyncio
@respx.mock
async def test_page_images_files_tables(client):
    site()
    imgs = (await client.get("/v1/search/page/images", params={"url": "https://school.example/cells"})).json()
    urls = [i["url"] for i in imgs["images"]]
    assert "https://school.example/img/cell-large.png" in urls and "https://school.example/og.png" in urls
    assert not any("pixel" in u for u in urls)

    files = (await client.get("/v1/search/page/files", params={"url": "https://school.example/cells"})).json()
    assert [f["type"] for f in files["files"]] == ["pdf", "docx"]

    tables = (await client.get("/v1/search/page/tables", params={"url": "https://school.example/cells"})).json()
    t = tables["tables"][0]
    assert t["caption"] == "Organelles" and t["headers"] == ["Organelle", "Job"] and t["rows"][1] == ["Mitochondria", "Releases energy"]

    r = await client.post("/v1/search/page/tables/spreadsheet", json={"url": "https://school.example/cells", "title": "Organelles"})
    assert r.status_code == 201, r.text
    wb = load_workbook(io.BytesIO((await client.get(r.json()["download"])).content))
    assert wb["Organelles"]["A2"].value == "Nucleus" if wb["Organelles"]["A1"].value == "Organelle" else wb["Organelles"]["A4"].value == "Nucleus"


@pytest.mark.asyncio
@respx.mock
async def test_download_image_into_documents_and_use_it_in_a_pdf(client, app):
    site()
    respx.get("https://school.example/img/cell-large.png").mock(return_value=httpx.Response(200, content=png(), headers={"content-type": "image/png"}))
    r = await client.post("/v1/search/download", json={"url": "https://school.example/img/cell-large.png", "licence": "CC BY 4.0", "credit": "A. Teacher"})
    assert r.status_code == 201, r.text
    out = r.json()
    assert out["kind"] == "image" and out["filename"] == "cell-large.png" and out["source"]["licence"] == "CC BY 4.0"
    listed = (await client.get("/v1/search/downloads")).json()
    assert listed[0]["document_id"] == out["document_id"]

    md = f"# Cells\n\n![Animal cell (CC BY 4.0, A. Teacher)](document:{out['document_id']})\n"
    f = await client.post("/v1/files/document", json={"format": "docx", "title": "Cells", "markdown": md})
    from docx import Document

    d = Document(io.BytesIO((await client.get(f.json()["download"])).content))
    assert len(d.inline_shapes) == 1


@pytest.mark.asyncio
@respx.mock
async def test_download_refusals(client):
    site(robots="User-agent: *\nDisallow: /private/\n")
    respx.get("https://school.example/page.html").mock(return_value=httpx.Response(200, html="<html><body>hi</body></html>"))
    respx.get("https://school.example/big.pdf").mock(return_value=httpx.Response(200, content=b"%PDF-" + b"0" * 10, headers={"content-length": "999999999"}))
    respx.get("https://school.example/evil.png").mock(return_value=httpx.Response(200, content=b"<svg onload=alert(1)></svg>", headers={"content-type": "image/png"}))

    assert (await client.post("/v1/search/download", json={"url": "https://school.example/private/x.pdf"})).status_code == 403  # robots.txt
    assert (await client.post("/v1/search/download", json={"url": "https://school.example/page.html"})).status_code == 422  # HTML never saved
    assert (await client.post("/v1/search/download", json={"url": "https://school.example/evil.png"})).status_code == 422  # fake image
    assert (await client.post("/v1/search/download", json={"url": "https://school.example/big.pdf"})).status_code == 413
    assert (await client.post("/v1/search/download", json={"url": "http://127.0.0.1/admin.pdf"})).status_code == 422  # private address


@pytest.mark.asyncio
@respx.mock
async def test_download_redirect_to_private_address_is_blocked(client):
    respx.get("https://cdn.example/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://cdn.example/file.pdf").mock(return_value=httpx.Response(302, headers={"location": "http://169.254.169.254/latest"}))
    r = await client.post("/v1/search/download", json={"url": "https://cdn.example/file.pdf"})
    assert r.status_code == 502 and "private" in r.json()["detail"]


@pytest.mark.asyncio
@respx.mock
async def test_downloaded_word_file_is_searchable(client, app):
    from docx import Document

    buf = io.BytesIO()
    d = Document()
    d.add_paragraph("Osmosis is the movement of water across a membrane.")
    d.save(buf)
    respx.get("https://school.example/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://school.example/notes.docx").mock(return_value=httpx.Response(200, content=buf.getvalue()))
    r = await client.post("/v1/search/download", json={"url": "https://school.example/notes.docx"})
    assert r.status_code == 201, r.text
    from steer.documents.models import DocumentChunk
    from sqlalchemy import select

    async with app.db.session_factory() as s:
        chunks = (await s.scalars(select(DocumentChunk).where(DocumentChunk.document_id == r.json()["document_id"]))).all()
    assert any("Osmosis" in c.content for c in chunks)


@pytest.mark.asyncio
@respx.mock
async def test_crawl_stays_on_one_site_and_respects_robots(client, monkeypatch):
    monkeypatch.setattr("steer.search.web.asyncio.sleep", _no_sleep)
    respx.get("https://docs.example/robots.txt").mock(return_value=httpx.Response(200, text="User-agent: *\nDisallow: /secret\n"))
    respx.get("https://docs.example/").mock(return_value=httpx.Response(200, html='<main><p>Home page text here</p><a href="/a">A page</a><a href="/secret">S</a><a href="https://other.example/x">Other</a></main>'))
    respx.get("https://docs.example/a").mock(return_value=httpx.Response(200, html="<main><p>Page A text here</p></main>"))
    out = (await client.post("/v1/search/crawl", json={"url": "https://docs.example/", "max_pages": 5})).json()
    assert [p["url"] for p in out["pages"]] == ["https://docs.example/", "https://docs.example/a"]
    assert out["skipped"][0]["reason"] == "robots.txt"


async def _no_sleep(_):
    return None


@pytest.mark.asyncio
@respx.mock
async def test_open_licence_image_search(client):
    respx.get("https://api.openverse.org/v1/images/").mock(return_value=httpx.Response(200, json={"results": [
        {"url": "https://img.example/leaf.jpg", "thumbnail": "t", "foreign_landing_url": "https://p", "creator": "Jo", "license": "by", "license_version": "4.0", "title": "Leaf"}]}))
    respx.get("https://commons.wikimedia.org/w/api.php").mock(return_value=httpx.Response(200, json={"query": {"pages": {"1": {
        "title": "File:Leaf cross section.png", "imageinfo": [{"url": "https://upload.example/leaf.png", "thumburl": "https://upload.example/leaf-1024.png",
        "descriptionurl": "https://commons.example/File", "extmetadata": {"LicenseShortName": {"value": "CC BY-SA 4.0"}, "Artist": {"value": "<a>Kim</a>"}}}]}}}}))
    out = (await client.get("/v1/search/images", params={"q": "leaf cross section", "n": 5})).json()
    srcs = {i["source"]: i for i in out["images"]}
    assert srcs["openverse"]["licence"] == "BY 4.0" and srcs["wikimedia_commons"]["licence"] == "CC BY-SA 4.0" and srcs["wikimedia_commons"]["credit"] == "Kim"
    assert (await client.get("/v1/search/images", params={"q": "x", "source": "google"})).status_code == 422
