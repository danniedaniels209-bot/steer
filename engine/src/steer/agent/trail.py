"""Tool-call trail: what STEER actually did during a run, written by the system (never by the model).

Every tool call becomes one entry the app can print in chat, like "Called shop_inventory_report · 3 items".
Entries move running -> done | failed | needs_approval | skipped, are streamed live to the app while the run
works, and are saved on the run (AgentRun.activity) so the trail is still there afterwards.

Everything in an entry is display-safe: secret keys are hidden at any depth, secret-looking text (API keys, bearer
tokens, JWTs, long hex/base64 blobs) is masked, and every value is length-capped. The app renders it as plain text.
"""

from __future__ import annotations

import inspect
import re
import time
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

EventSink = Callable[[dict[str, Any]], "Awaitable[None] | None"]

MAX_VALUE = 160  # characters kept per argument value (the full call still goes to the tool)
MAX_SUMMARY = 160
MAX_ENTRIES = 200  # longest trail stored on a run (newest kept)
HIDDEN = "[hidden]"

SECRET_KEY = re.compile(
    r"(pass(word|wd|code)?|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|auth|bearer|cookie|session|"
    r"otp|\bpin\b|cvv|cvc|card[_-]?number|iban|account[_-]?number|signature|credential)", re.I)
SECRET_TEXT = re.compile(
    r"(sk-[A-Za-z0-9_\-]{12,}|nvapi-[A-Za-z0-9_\-]{12,}|Bearer\s+[A-Za-z0-9._\-]{12,}|"
    r"eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{4,}|\b[A-Fa-f0-9]{32,}\b|\b[A-Za-z0-9+/]{40,}={0,2})")

FRIENDLY = {  # system-written labels for STEER's own interaction tools
    "plan_update": "Updated its to-do list",
    "ask_user": "Asked you a question",
    "agent_delegate": "Asked helpers to work in parallel",
    "skill_use": "Used one of your skills",
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def clean_text(text: Any, limit: int) -> str:
    """Display-safe text: secrets masked, length capped."""
    out = SECRET_TEXT.sub(HIDDEN, str(text))
    return out if len(out) <= limit else out[: limit - 1] + "…"


def redact(value: Any, limit: int = MAX_VALUE, depth: int = 0) -> Any:
    """Arguments as they may be shown and stored: secret keys hidden at any depth, secret-looking text masked."""
    if depth > 6:
        return HIDDEN
    if isinstance(value, str):
        return clean_text(value, limit)
    if isinstance(value, dict):
        return {str(k): (HIDDEN if SECRET_KEY.search(str(k)) else redact(v, limit, depth + 1))
                for k, v in list(value.items())[:20]}
    if isinstance(value, (list, tuple)):
        return [redact(v, limit, depth + 1) for v in list(value)[:20]]
    if isinstance(value, (int, float, bool)) or value is None:
        return value
    return clean_text(value, limit)


def progress_label(tool: str, arguments: dict[str, Any] | None) -> tuple[str, str] | None:
    """(while running, once done) in plain words for steps that take a while, so the app never sits silent."""
    a = arguments or {}
    if tool == "files_create_document":
        kind = "Word document" if a.get("format") == "docx" else "PDF"
        n = str(a.get("markdown") or "").count("](generate:")
        extra = f" with {n} new image{'s' if n != 1 else ''}" if n else ""
        return f"Creating your {kind}{extra}", f"Created your {kind}"
    if tool == "files_create_spreadsheet":
        return "Creating your spreadsheet", "Created your spreadsheet"
    if tool == "files_export":
        fmt = str(a.get("format") or "file").upper()
        return f"Making your {fmt} file", f"Made your {fmt} file"
    if tool == "image_generate":
        shape = {"portrait": "tall ", "landscape": "wide ", "wide": "wide "}.get(str(a.get("size") or ""), "")
        return f"Creating a {shape}image", "Created an image"
    if tool in ("web_image_search", "content_find_images"):
        return "Searching the web for images", "Found images on the web"
    if tool == "web_page_images":
        return "Looking at the images on a web page", "Listed a page's images"
    if tool == "web_download":
        return "Downloading from the web", "Downloaded from the web"
    if tool == "web_search":
        return "Searching the web", "Searched the web"
    if tool == "web_read":
        return "Reading a web page", "Read a web page"
    if tool == "web_research":
        return "Researching on the web", "Researched on the web"
    return None


def title_of(tool: str) -> str:
    return tool.replace("_", " ").strip().capitalize()


def summarise(outcome: Any) -> tuple[str, str]:
    """(status, one-line display-safe summary) for a tool's outcome."""
    status, text = _summarise(outcome)
    return status, clean_text(text, MAX_SUMMARY)


def _summarise(outcome: Any) -> tuple[str, str]:
    if not isinstance(outcome, dict):
        return "done", str(outcome)
    if outcome.get("status") == "pending_approval":
        return "needs_approval", "Waiting for your approval"
    err = outcome.get("error")
    if err:
        text = str(err)
        if text.startswith("skipped"):
            return "skipped", "Skipped: waiting for your answer first"
        return "failed", text
    for key in ("summary", "message", "note", "status"):
        if isinstance(outcome.get(key), str) and outcome[key].strip():
            return "done", outcome[key].strip()
    if isinstance(outcome.get("count"), int):
        return "done", f"{outcome['count']} found"
    lists = [(k, v) for k, v in outcome.items() if isinstance(v, list)]
    if lists:
        k, v = lists[0]
        return "done", f"{len(v)} {k.replace('_', ' ')}"
    scalars = [f"{k}: {v}" for k, v in outcome.items()
               if isinstance(v, (str, int, float, bool)) and k != "ok" and not SECRET_KEY.search(str(k))][:3]
    return "done", "; ".join(scalars) or "Done"


class Trail:
    """Collects one run's tool-call entries and pushes each change to an optional live listener."""

    def __init__(self, run_id: str, sink: EventSink | None = None) -> None:
        self.run_id = run_id
        self.sink = sink
        self.entries: list[dict[str, Any]] = []
        self._t0: dict[int, float] = {}

    async def emit(self, kind: str, data: dict[str, Any]) -> None:
        if self.sink is None:
            return
        try:
            r = self.sink({"type": kind, "run_id": self.run_id, **data})
            if inspect.isawaitable(r):
                await r
        except Exception:  # noqa: BLE001 - a slow or closed listener never breaks the run
            pass

    async def start(self, tool: str, arguments: dict[str, Any]) -> dict[str, Any]:
        labels = progress_label(tool, arguments)
        entry = {"i": len(self.entries) + 1, "tool": tool, "title": title_of(tool), "label": f"Called {tool}",
                 "friendly": FRIENDLY.get(tool) or (labels[0] if labels else None), "live": labels[0] if labels else None,
                 "status": "running", "summary": "", "arguments": redact(arguments or {}),
                 "started_at": _now(), "finished_at": None, "duration_ms": None}
        self.entries.append(entry)
        self._t0[entry["i"]] = time.monotonic()
        await self.emit("tool_call.started", {"call": dict(entry)})
        return entry

    async def finish(self, entry: dict[str, Any], outcome: Any) -> None:
        entry["status"], entry["summary"] = summarise(outcome)
        labels = progress_label(entry["tool"], entry.get("arguments"))
        if labels and not FRIENDLY.get(entry["tool"]):
            entry["friendly"] = labels[1] if entry["status"] in ("done", "ok", "executed", "success", "completed") else labels[0]
        entry["finished_at"] = _now()
        entry["duration_ms"] = int((time.monotonic() - self._t0.pop(entry["i"], time.monotonic())) * 1000)
        await self.emit("tool_call.finished", {"call": dict(entry)})

    def stored(self) -> list[dict[str, Any]]:
        """What is saved on the run: the newest MAX_ENTRIES entries (already display-safe)."""
        return [dict(e) for e in self.entries[-MAX_ENTRIES:]]


def public_result(result: dict[str, Any]) -> dict[str, Any]:
    """A run result that is safe to stream to the app: tool inputs/results are redacted like the trail, except the
    system-built phone action (`client_action`, e.g. start a call), which the phone needs exactly as made."""
    out = dict(result)
    calls = []
    for c in result.get("tool_calls") or []:
        raw = c.get("result")
        safe = redact(raw, limit=2000) if isinstance(raw, (dict, list)) else clean_text(raw, 2000)
        if isinstance(raw, dict) and isinstance(raw.get("client_action"), dict) and isinstance(safe, dict):
            safe["client_action"] = raw["client_action"]
        calls.append({"tool": c.get("tool"), "arguments": redact(c.get("arguments") or {}), "result": safe})
    out["tool_calls"] = calls
    if out.get("error"):
        out["error"] = clean_text(out["error"], 300)
    return out
