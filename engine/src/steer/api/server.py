"""FastAPI application factory. Run with: uv run uvicorn steer.api.server:app --reload"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from steer.app_context import AppContext

from . import commands, core, direct_tools, feature_routes, voice_chat

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def create_app(ctx: AppContext | None = None) -> FastAPI:
    ctx = ctx or AppContext.build()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await ctx.start()
        for r in ctx.routers:
            app.include_router(r)
        yield
        await ctx.stop()

    from steer.auth.config import AuthSettings
    from steer.auth.engine import hosted_environment

    # the full route map is a gift to attackers: only publish it on a developer's own machine
    public_docs = AuthSettings().auth_mode == "dev" and not hosted_environment()
    app = FastAPI(title="STEER engine", version="0.1.0", lifespan=lifespan,
                  docs_url="/docs" if public_docs else None, redoc_url="/redoc" if public_docs else None,
                  openapi_url="/openapi.json" if public_docs else None)
    app.state.ctx = ctx
    app.include_router(core.router)
    app.include_router(direct_tools.router)
    app.include_router(feature_routes.build_router(ctx.registry))
    app.include_router(voice_chat.router)
    app.include_router(commands.router)
    from .limits import BodySizeLimit

    app.add_middleware(BodySizeLimit)  # refuse oversized uploads before they fill memory

    @app.middleware("http")
    async def security_headers(request, call_next):
        response = await call_next(request)
        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")          # never guess a file's type
        h.setdefault("X-Frame-Options", "DENY")                    # no hidden framing of STEER pages
        h.setdefault("Referrer-Policy", "no-referrer")             # addresses never leak to other sites
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")  # HTTPS only
        h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if "server" in h:
            del h["server"]
        return response

    from steer.admin.feature_gate import gate_request
    app.middleware("http")(gate_request)
    from steer.admin.version_gate import version_gate
    app.middleware("http")(version_gate)  # outdated apps get no data even if the phone hides the update screen
    # Browser access only for the listed web addresses (added last = outermost, so preflights are answered first).
    origins = [o.strip().rstrip("/") for o in (getattr(ctx.settings, "cors_origins", "") or "").split(",") if o.strip()]
    if origins:
        from fastapi.middleware.cors import CORSMiddleware

        app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"],
                           allow_credentials=False, max_age=600)  # bearer tokens, never cookies
    from .prototype import mount as mount_prototype

    mount_prototype(app)  # development only: the design prototype at /prototype, using this engine
    return app


app = create_app()
