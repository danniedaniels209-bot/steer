"""Engine loader. Each engine is a package steer.<name>; missing optional parts are skipped.

Load order matters when one engine depends on another (briefing uses scheduler and notifications).
"""

from __future__ import annotations

import importlib
import logging
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .app_context import AppContext

log = logging.getLogger("steer.plugins")

ENGINES = [
    # Codex
    "auth",
    # Claude (core)
    "tools",
    "outbound",  # Codex: real message delivery (email/Telegram); optional until built
    "search",
    "coderun",
    "connectors",
    "content",
    "decide",
    "templates",
    "timeutil",
    "files",
    "imagegen",
    "skills",  # Claude: saved skills + /skill commands
    "webcode",  # Claude: HTML/CSS/JS code studio (games, learning tools, small apps) + /code
    # Antigravity
    "memory",
    "scheduler",
    "notifications",
    "watchers",
    "briefing",
    "finance",
    "study",
    "documents",
    "contacts",
    "calendar",
    "habits",
    "email",
    "voice",
    "ocr",
    "travel",
    "telegram",
    "sync",
    "education",
    "shop",
    "nightshift",
    "autonomy",
    "onboarding",
    "questions",
    "people",
    "spaces",
    "inbound",
    "opportunities",
    "support",
    "support_channels",
    "usage",
    # Claude: @steer in chats (needs people and the agent runtime)
    "chatbridge",
    # Claude: platform admin, devices, app updates
    "admin",
]


def _optional(module: str):
    try:
        return importlib.import_module(module)
    except ModuleNotFoundError as exc:
        if exc.name == module or module.startswith(str(exc.name) + "."):
            return None
        raise


def load_engines(app: "AppContext", names: list[str] | None = None) -> list[str]:
    loaded = []
    for name in names or ENGINES:
        pkg = f"steer.{name}"
        try:
            present = _optional(pkg)
        except Exception as exc:  # noqa: BLE001 - a half-written engine package must not stop the others
            app.engine_errors[name] = f"{type(exc).__name__}: {exc}"
            log.error("engine %s failed to import and was skipped: %s", name, exc)
            continue
        if present is None:
            log.info("engine %s not present, skipped", name)
            continue
        try:
            _optional(f"{pkg}.models")
            engine_mod = _optional(f"{pkg}.engine")
            if engine_mod and hasattr(engine_mod, "build"):
                app.engines[name] = engine_mod.build(app)
            tools_mod = _optional(f"{pkg}.tools")
            if tools_mod and hasattr(tools_mod, "register_tools"):
                tools_mod.register_tools(app.registry, app)
            api_mod = _optional(f"{pkg}.api")
            if api_mod and hasattr(api_mod, "router"):
                app.routers.append(api_mod.router)
        except Exception as exc:  # noqa: BLE001 - one broken engine must not take the server down
            app.engines.pop(name, None)
            app.engine_errors[name] = f"{type(exc).__name__}: {exc}"
            log.error("engine %s failed to load and was skipped: %s", name, exc)
            continue
        loaded.append(name)
        log.info("engine %s loaded", name)
    return loaded
