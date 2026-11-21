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

    app = FastAPI(title="STEER engine", version="0.1.0", lifespan=lifespan)
    app.state.ctx = ctx
    app.include_router(core.router)
    app.include_router(direct_tools.router)
    app.include_router(feature_routes.build_router(ctx.registry))
    app.include_router(voice_chat.router)
    app.include_router(commands.router)
    from .limits import BodySizeLimit

    app.add_middleware(BodySizeLimit)  # refuse oversized uploads before they fill memory

    from steer.admin.feature_gate import gate_request
    app.middleware("http")(gate_request)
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
