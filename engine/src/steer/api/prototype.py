"""Development only: serve the design prototype (docs/design) from the engine so its screens can use the real engine.

Open http://127.0.0.1:<port>/prototype/app/index.html. Same address as the engine, so the browser needs no cross-site
permission, and the microphone works (localhost counts as secure).

GET /prototype-session hands the page the development token and the owner's user id. It answers only when the engine
runs with STEER_AUTH_MODE=dev and the request comes from this computer. In production nothing here is mounted.
"""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles

LOOPBACK = {"127.0.0.1", "::1", "localhost"}


def design_dir() -> Path:
    override = os.environ.get("STEER_PROTOTYPE_DIR", "").strip()
    return Path(override) if override else Path(__file__).resolve().parents[4] / "docs" / "design"


def dev_mode() -> bool:
    from steer.auth.config import AuthSettings

    return AuthSettings().auth_mode == "dev"


def mount(app: FastAPI) -> bool:
    folder = design_dir()
    if not dev_mode() or not folder.is_dir():
        return False

    @app.get("/prototype-session", include_in_schema=False)
    async def prototype_session(request: Request) -> dict[str, str]:
        host = request.client.host if request.client else ""
        if host not in LOOPBACK or not dev_mode():
            raise HTTPException(404, "Not found")
        ctx = request.app.state.ctx
        owners = [i.strip() for i in (ctx.settings.admin_user_ids or "").split(",") if i.strip()]
        return {"token": ctx.settings.api_token, "user": owners[0] if owners else "owner"}

    @app.middleware("http")
    async def prototype_no_cache(request: Request, call_next):  # design files change often: never serve a stale copy
        response = await call_next(request)
        if request.url.path.startswith("/prototype"):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.mount("/prototype", StaticFiles(directory=folder, html=True), name="prototype")
    return True
