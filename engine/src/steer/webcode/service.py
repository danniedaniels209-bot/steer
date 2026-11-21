"""Rules, storage and the sealed bundle for HTML/CSS/JS projects.

Only .html, .css and .js files are accepted. Projects must be self-contained (no CDNs, no web fonts, no remote
images or scripts) so they work offline and can't leak anything. On top of these checks, the bundle is served with a
strict Content-Security-Policy that blocks every network request and runs the page in a sandbox with a unique origin:
it can draw, animate, play sound from data it carries and use touch/keyboard, but it cannot reach the internet, the
STEER API, cookies or storage of the app.
"""

from __future__ import annotations

import html as _html
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import WebProject

ALLOWED_EXT = (".html", ".htm", ".css", ".js")
KINDS = ("game", "learning", "tool", "app")
MAX_FILES = 30
MAX_FILE_BYTES = 300_000
MAX_TOTAL_BYTES = 1_500_000
MAX_PROJECTS = 100
HISTORY = 5
PATH_RE = re.compile(r"^[a-z0-9][a-z0-9_\-]{0,40}(/[a-z0-9][a-z0-9_\-]{0,40}){0,2}\.(html|htm|css|js)$")

# Content-Security-Policy for the bundle: no network at all, inline code only, sandboxed with a unique origin.
CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; "
       "media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; worker-src blob:; "
       "form-action 'none'; base-uri 'none'; sandbox allow-scripts allow-pointer-lock")

EXTERNAL = re.compile(
    r"""(?ix)
    <(script|iframe|frame|embed|object|img|audio|video|source)\b[^>]*\b(src|data)\s*=\s*["']?\s*(https?:|//|ftp:)
    | <link\b[^>]*\bhref\s*=\s*["']?\s*(https?:|//)
    | @import\s+(url\()?\s*["']?\s*(https?:|//)
    | url\(\s*["']?\s*(https?:|//)
    | \bimport\s*(\(|[^;'"]*\bfrom\s*)\s*["'](https?:|//)
    """)
BLOCKED_TAGS = re.compile(r"(?i)<\s*(iframe|frame|frameset|embed|object|applet|base)\b")


class WebCodeError(ValueError):
    pass


def check_files(files: dict[str, Any]) -> dict[str, str]:
    """Validate a full set of project files; returns the cleaned dict or raises WebCodeError with a plain reason."""
    if not isinstance(files, dict) or not files:
        raise WebCodeError("A project needs at least an index.html file.")
    if len(files) > MAX_FILES:
        raise WebCodeError(f"Too many files ({len(files)}). The limit is {MAX_FILES}.")
    clean: dict[str, str] = {}
    total = 0
    for raw_path, content in files.items():
        raw = str(raw_path).strip()
        if ".." in raw or raw.startswith(("/", "\\")) or "\\" in raw:
            raise WebCodeError(f"'{raw_path}' is not a valid file name. Use simple names like game.js or css/style.css.")
        path = raw.removeprefix("./").lower()
        if not path.endswith(ALLOWED_EXT):
            raise WebCodeError(f"'{raw_path}' is not allowed. Only HTML, CSS and JavaScript files (.html, .css, .js).")
        if not PATH_RE.match(path):
            raise WebCodeError(f"'{raw_path}' is not a valid file name. Use simple names like game.js or css/style.css.")
        if not isinstance(content, str):
            raise WebCodeError(f"'{raw_path}' must be text.")
        size = len(content.encode("utf-8"))
        if size > MAX_FILE_BYTES:
            raise WebCodeError(f"'{raw_path}' is too large ({size // 1000} KB). The limit per file is {MAX_FILE_BYTES // 1000} KB.")
        total += size
        if EXTERNAL.search(content):
            raise WebCodeError(f"'{raw_path}' loads something from the internet. Projects must be self-contained: no CDNs, "
                               "web fonts or remote images/scripts. Draw with CSS, SVG or canvas, or embed small data: URLs.")
        if path.endswith((".html", ".htm")) and BLOCKED_TAGS.search(content):
            raise WebCodeError(f"'{raw_path}' uses an iframe, embed, object or base tag, which projects can't use.")
        clean[path] = content
    if total > MAX_TOTAL_BYTES:
        raise WebCodeError(f"The project is too large ({total // 1000} KB). The limit is {MAX_TOTAL_BYTES // 1000} KB.")
    if "index.html" not in clean:
        raise WebCodeError("The project needs an index.html file (the page that opens first).")
    return clean


def bundle(files: dict[str, str]) -> str:
    """One self-contained HTML page: local CSS/JS files are inlined and the strict CSP is added at the top of <head>."""
    page = files["index.html"]

    def css(m: re.Match) -> str:
        name = m.group(2).strip().removeprefix("./").lower()
        return f"<style data-file=\"{_html.escape(name)}\">\n{files[name]}\n</style>" if name in files else ""

    def js(m: re.Match) -> str:
        name = m.group(2).strip().removeprefix("./").lower()
        if name not in files:
            return ""
        body = files[name].replace("</script", "<\\/script")
        kind = ' type="module"' if re.search(r"""type\s*=\s*["']module""", m.group(0), re.I) else ""
        return f"<script{kind} data-file=\"{_html.escape(name)}\">\n{body}\n</script>"

    page = re.sub(r"""<link\b[^>]*\bhref\s*=\s*(["'])([^"']+\.css)\1[^>]*>""", css, page, flags=re.I)
    page = re.sub(r"""<script\b[^>]*\bsrc\s*=\s*(["'])([^"']+\.js)\1[^>]*>\s*</script>""", js, page, flags=re.I)
    meta = (f'<meta http-equiv="Content-Security-Policy" content="{CSP.replace(" sandbox allow-scripts allow-pointer-lock", "")}">'
            '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">')
    if re.search(r"<head[^>]*>", page, re.I):
        return re.sub(r"(<head[^>]*>)", r"\1" + meta.replace("\\", "\\\\"), page, count=1, flags=re.I)
    return f"<!doctype html><html><head>{meta}</head><body>{page}</body></html>"


def clean_meta(title: Any, description: Any = "", kind: Any = "app") -> tuple[str, str, str]:
    t = " ".join(str(title or "").split())[:80]
    if not t:
        raise WebCodeError("Give the project a short title.")
    k = str(kind or "app").lower()
    if k not in KINDS:
        k = "app"
    return t, " ".join(str(description or "").split())[:400], k


async def list_projects(s: AsyncSession, user_id: str) -> list[WebProject]:
    rows = await s.scalars(select(WebProject).where(WebProject.user_id == user_id).order_by(WebProject.updated_at.desc()))
    return list(rows)


async def get(s: AsyncSession, user_id: str, project_id: str) -> WebProject:
    row = await s.get(WebProject, project_id)
    if row is None or row.user_id != user_id:
        raise LookupError("project not found")
    return row


async def create(s: AsyncSession, user_id: str, *, title: Any, files: dict, description: Any = "", kind: Any = "app",
                 created_by: str = "user") -> WebProject:
    t, d, k = clean_meta(title, description, kind)
    clean = check_files(files)
    if len(await list_projects(s, user_id)) >= MAX_PROJECTS:
        raise WebCodeError(f"You already have {MAX_PROJECTS} projects. Delete one first.")
    row = WebProject(user_id=user_id, title=t, description=d, kind=k, files=clean, created_by=created_by)
    s.add(row)
    await s.commit()
    await s.refresh(row)
    return row


async def update(s: AsyncSession, user_id: str, project_id: str, *, files: dict | None = None,
                 remove: list[str] | None = None, replace_all: bool = False, title: Any = None,
                 description: Any = None, kind: Any = None) -> WebProject:
    row = await get(s, user_id, project_id)
    if files is not None or remove:
        new = {} if replace_all else dict(row.files or {})
        new.update(files or {})
        for p in remove or []:
            new.pop(str(p).strip().removeprefix("./").lower(), None)
        clean = check_files(new)
        if clean != row.files:
            row.history = ([dict(row.files or {})] + list(row.history or []))[:HISTORY]
            row.files = clean
            row.version += 1
    if title is not None or description is not None or kind is not None:
        t, d, k = clean_meta(title if title is not None else row.title,
                             description if description is not None else row.description,
                             kind if kind is not None else row.kind)
        row.title, row.description, row.kind = t, d, k
    await s.commit()
    await s.refresh(row)
    return row


async def undo(s: AsyncSession, user_id: str, project_id: str) -> WebProject:
    row = await get(s, user_id, project_id)
    if not row.history:
        raise WebCodeError("There is no earlier version to go back to.")
    hist = list(row.history)
    row.files = hist.pop(0)
    row.history = hist
    row.version += 1
    await s.commit()
    await s.refresh(row)
    return row


async def delete(s: AsyncSession, user_id: str, project_id: str) -> None:
    row = await get(s, user_id, project_id)
    await s.delete(row)
    await s.commit()


CODER = """You are building a small web project for the person, using ONLY HTML, CSS and JavaScript.
Rules:
- Make it self-contained: no CDNs, frameworks, web fonts, remote images or network calls (they are blocked).
  Draw with CSS, inline SVG or <canvas>; generate sounds with the Web Audio API if needed.
- Always include index.html; put styles in style.css and logic in script.js (more files only if it helps).
- Mobile first: works at 360 px wide, touch controls (and keyboard where it helps), large tap targets (48 px),
  readable text, respects prefers-reduced-motion.
- Games: clear start screen, score, pause, restart; no endless loops without requestAnimationFrame.
- Learning tools: explain as you go, give feedback on every answer, let the person retry.
- Keep code clean and commented where it helps the person learn.
Then save it with webcode_create (or webcode_update to change an existing project) and tell the person it is ready to
open in Code studio, in two or three plain sentences."""
