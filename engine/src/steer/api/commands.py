"""Slash commands in STEER chat, like Claude Code's.

GET  /v1/agent/commands        the "/" menu: built-in commands + the person's skills (each skill is /<name>)
POST /v1/agent/command         {"text": "/model", "history"?: [...], "model"?: "..."} -> {"kind": ..., ...}

Built-ins: /help · /model [id] [--default] · /tools [search] · /skill [name request] · /skill-creator [idea] ·
/code [what to build] · /new · /voice. Anything else that matches a saved skill runs that skill: "/weekly-report for the shop" = run with that skill.
Commands that only show or set something (/help, /model, /tools, /new, /voice) never call the AI.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.app_context import AppContext

from .deps import current_user, get_app, get_session

router = APIRouter(prefix="/v1/agent", tags=["agent"])

BUILT_INS = [
    {"name": "help", "usage": "/help", "description": "List the commands you can use."},
    {"name": "model", "usage": "/model [model] [--default]", "description": "See your saved models, or switch the model for this chat (add --default to keep it)."},
    {"name": "tools", "usage": "/tools [search]", "description": "See every tool STEER can use."},
    {"name": "skill", "usage": "/skill [name] [request]", "description": "List your skills, or use one."},
    {"name": "skill-creator", "usage": "/skill-creator [what the skill should do]", "description": "Create a new skill with STEER's help (you approve it before it's saved)."},
    {"name": "code", "usage": "/code [what to build]", "description": "STEER builds a game, learning tool or small app in HTML, CSS and JavaScript, ready to open in Code studio."},
    {"name": "new", "usage": "/new", "description": "Start a new chat."},
    {"name": "voice", "usage": "/voice", "description": "Talk to STEER."},
]


class CommandIn(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    history: list[dict[str, Any]] | None = Field(default=None, max_length=50)
    model: str | None = Field(default=None, max_length=240)


async def _saved_models(app: AppContext, user: str) -> list[dict[str, str]]:
    from steer.llm.keys_policy import may_use_shared

    out: list[dict[str, str]] = [{"id": "smart", "label": "Smart (best quality)", "source": "built-in"},
                                 {"id": "fast", "label": "Fast (quicker, cheaper)", "source": "built-in"}]
    seen = {"smart", "fast"}
    try:
        keys = await app.gateway.user_keys.get(user)
    except AttributeError:
        keys = []
    for k in keys:
        if not getattr(k, "enabled", True):
            continue
        from steer.llm.userkeys import KNOWN_PROVIDERS

        models = {**KNOWN_PROVIDERS.get(k.provider, {}).get("models", {}), **(getattr(k, "models", None) or {})}
        for route, mid in models.items():
            if route == "embed" or not mid:
                continue
            ident = f"{k.provider}:{mid}"
            if ident not in seen:
                seen.add(ident)
                out.append({"id": ident, "label": f"{mid} ({k.label or k.provider})", "source": "your key"})
    if may_use_shared(user):
        try:
            for route, targets in app.gateway.config.routes.items():
                for t in targets:
                    ident = f"{t.provider}:{t.model}"
                    if route != "embed" and ident not in seen:
                        seen.add(ident)
                        out.append({"id": ident, "label": f"{t.model} (server)", "source": "server"})
        except AttributeError:
            pass
    return out


def _parse(text: str) -> tuple[str, str]:
    body = text.strip()
    if not body.startswith("/"):
        raise HTTPException(422, "commands start with /")
    head, _, rest = body[1:].partition(" ")
    return head.strip().lower(), rest.strip()


@router.get("/commands")
async def commands(s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    from steer.skills import service as skills

    rows = await skills.list_skills(s, user, enabled_only=True)
    return {"built_in": BUILT_INS,
            "skills": [{"name": r.name, "usage": f"/{r.name} [request]", "description": r.description} for r in rows]}


@router.post("/command")
async def command(body: CommandIn, app: AppContext = Depends(get_app), s: AsyncSession = Depends(get_session),
                  user: str = Depends(current_user)):
    from steer.skills import service as skills

    name, rest = _parse(body.text)

    if name in ("help", ""):
        return {"kind": "help", "commands": BUILT_INS,
                "skills": [r.to_dict(full=False) for r in await skills.list_skills(s, user, enabled_only=True)]}

    if name in ("new", "clear"):
        return {"kind": "new_chat"}

    if name == "voice":
        return {"kind": "open_voice"}

    if name in ("model", "models"):
        saved = await _saved_models(app, user)
        if not rest:
            from steer.llm.prefs import get_prefs

            p = await get_prefs(s, user)
            return {"kind": "models", "saved": saved, "default": {"smart": p.smart if p else None, "fast": p.fast if p else None},
                    "chat_model": body.model}
        make_default = "--default" in rest.split()
        wanted = " ".join(w for w in rest.split() if w != "--default").strip()
        match = next((m for m in saved if m["id"].lower() == wanted.lower()), None)
        if match is None:
            raise HTTPException(422, {"message": f"'{wanted}' isn't one of your saved models. Type /model to see them.",
                                      "saved": [m["id"] for m in saved]})
        if make_default:
            from steer.llm.prefs import set_prefs

            await set_prefs(s, user, {"smart": None if match["id"] in ("smart", "fast") else match["id"]})
            await s.commit()
        return {"kind": "model_set", "model": match["id"], "label": match["label"],
                "scope": "default" if make_default else "chat"}

    if name == "tools":
        q = rest.lower()
        items = [{"name": t.name, "engine": t.engine, "description": t.description.split(". ")[0][:160],
                  "needs_approval": t.permission.value == "approval"}
                 for t in (app.registry.get(n) for n in app.registry.names()) if t is not None and (not q or q in t.name or q in t.description.lower())]
        return {"kind": "tools", "count": len(items), "tools": items}

    async def run_with(instructions: str, label: str, goal: str) -> dict[str, Any]:
        result = await app.runtime.run(user, goal, mode="interactive", model=body.model, history=body.history,
                                       trigger=f"command:{label}", skill_instructions=instructions, skill_name=label)
        return {"kind": "run", "command": f"/{label}", "result": result.__dict__}

    if name == "code":
        from steer.webcode.service import CODER
        return await run_with(CODER, "code", rest or "Ask me what I'd like you to build (a game, a learning tool or a small app), "
                                                   "then build it in HTML, CSS and JavaScript.")
    if name == "skill-creator":
        return await run_with(skills.SKILL_CREATOR, "skill-creator",
                              rest or "Help me create a new skill. Ask me what it should do.")

    if name in ("skill", "skills"):
        if not rest:
            return {"kind": "skills", "skills": [r.to_dict(full=False) for r in await skills.list_skills(s, user)]}
        sname, _, request = rest.partition(" ")
        name, rest = sname.lower().lstrip("/"), request.strip()

    row = await skills.get_by_name(s, user, name)
    if row is None or not row.enabled:
        raise HTTPException(404, {"message": f"/{name} isn't a command or one of your skills. Type /help.",
                                  "commands": [c["name"] for c in BUILT_INS]})
    await skills.mark_used(s, row)
    await s.commit()
    return await run_with(row.instructions, row.name, rest or f"Use the {row.title} skill.")
