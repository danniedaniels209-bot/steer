"""Write docs/TOOLS-INVENTORY.md: every tool the STEER agent has, and which ones people can also use themselves.

Generated from the live tool registry (no AI calls). Run: uv run python scripts/tools_inventory.py [--check]
"""

from __future__ import annotations

import asyncio
import os
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "docs" / "TOOLS-INVENTORY.md"

AREA = {  # engine -> everyday area shown to people
    "shop": "Sell", "finance": "Money", "decide": "Money", "templates": "Make", "content": "Make", "files": "Make",
    "imagegen": "Make", "documents": "Files and documents", "ocr": "Files and documents", "study": "Learn",
    "education": "Learn", "calendar": "Plan", "scheduler": "Plan", "watchers": "Plan", "habits": "Plan",
    "travel": "Plan", "nightshift": "Plan", "briefing": "Plan", "tools": "Plan", "timeutil": "Find",
    "search": "Find", "connectors": "Find", "opportunities": "Find", "memory": "STEER itself", "questions": "STEER itself",
    "autonomy": "STEER itself", "agent": "STEER itself", "skills": "STEER itself", "notifications": "STEER itself",
    "email": "Talk", "people": "Talk", "spaces": "Talk", "contacts": "Talk", "inbound": "Talk", "outbound": "Talk",
    "telegram": "Talk", "support": "Customer care", "support_channels": "Customer care", "voice": "Talk",
    "coderun": "Find",
}


def first_sentence(text: str) -> str:
    t = " ".join((text or "").split())
    for stop in (". ", "; "):
        if stop in t:
            t = t.split(stop)[0]
    return (t[:150] + "…") if len(t) > 150 else t.rstrip(".")


async def collect() -> tuple[list, set[str]]:
    tmp = tempfile.mkdtemp()
    os.environ.setdefault("STEER_DATABASE_URL", f"sqlite+aiosqlite:///{tmp}/inv.db")
    from steer.api.direct_tools import AGENT_ONLY
    from steer.app_context import AppContext

    app = AppContext.build()
    await app.start()
    try:
        tools = [app.registry.get(n) for n in sorted(app.registry.names())]
    finally:
        await app.stop()
    return [t for t in tools if t is not None], set(AGENT_ONLY)


def render(tools: list, agent_only: set[str]) -> str:
    from steer.api.commands import BUILT_INS

    by_area: dict[str, list] = defaultdict(list)
    for t in tools:
        by_area[AREA.get(t.engine, "Other")].append(t)
    direct = [t for t in tools if t.name not in agent_only]
    approval = [t for t in tools if t.permission.value == "approval"]
    lines = [
        "# STEER tools inventory",
        "",
        "Generated from the live tool registry by `engine/scripts/tools_inventory.py` (do not edit by hand).",
        "",
        "| | Count |",
        "|---|---|",
        f"| Tools the STEER agent has | {len(tools)} |",
        f"| Tools people can also use themselves (Tools tab / `POST /v1/tools/{{name}}/run`) | {len(direct)} |",
        f"| Agent-only tools (exist only to run the agent) | {len(agent_only & {t.name for t in tools})}: {', '.join(sorted(agent_only))} |",
        f"| Tools that wait for approval before they act | {len(approval)} |",
        "",
        "When a person uses a tool themselves there is no approval queue: their own tap is the decision, and anything",
        "that sends, pays, publishes or deletes asks \"Are you sure?\" first.",
        "",
        "## Slash commands in STEER chat",
        "",
        "| Command | What it does |",
        "|---|---|",
    ]
    lines += [f"| `{c['usage']}` | {c['description']} |" for c in BUILT_INS]
    lines += ["| `/<skill-name> [request]` | Run one of your saved skills |", ""]
    for area in sorted(by_area):
        items = by_area[area]
        lines += [f"## {area} ({len(items)})", "", "| Tool | What it does | Needs approval | You can use it directly |",
                  "|---|---|---|---|"]
        for t in sorted(items, key=lambda x: (x.engine, x.name)):
            lines.append(f"| `{t.name}` | {first_sentence(t.description).replace('|', '/')} | "
                         f"{'yes' if t.permission.value == 'approval' else 'no'} | {'no (agent only)' if t.name in agent_only else 'yes'} |")
        lines.append("")
    return "\n".join(lines)


def main() -> int:
    tools, agent_only = asyncio.run(collect())
    text = render(tools, agent_only)
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != text:
            print("docs/TOOLS-INVENTORY.md is out of date; run scripts/tools_inventory.py")
            return 1
        print("up to date")
        return 0
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT} ({len(tools)} tools)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
