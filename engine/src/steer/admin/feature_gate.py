"""One-query server gate for the registered, signed-in feature routes."""

from typing import Literal

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import FeatureSwitch

FeatureKey = Literal["shop", "money", "learn", "plan", "make", "people", "email", "care", "nearby", "calls", "tools"]

TOOL_ENGINES: dict[str, FeatureKey] = {
    "shop": "shop", "finance": "money", "education": "learn", "study": "learn",
    "calendar": "plan", "habits": "plan", "scheduler": "plan",
    "content": "make", "imagegen": "make", "webcode": "make",
    "people": "people", "spaces": "people", "email": "email",
    "inbound": "email", "outbound": "email", "support": "care",
    "support_channels": "care", "nearby": "nearby",
}

# Prefixes are taken from the routers; check specific people routes before /v1/people.
ROUTE_PREFIXES: tuple[tuple[str, FeatureKey], ...] = (
    ("/v1/people/nearby", "nearby"), ("/v1/people/calls", "calls"),
    ("/v1/share", "nearby"),
    ("/v1/shop", "shop"), ("/v1/finance", "money"), ("/v1/money", "money"),
    ("/v1/education", "learn"), ("/v1/study", "learn"), ("/v1/shares", "learn"),
    ("/v1/calendar", "plan"), ("/v1/habits", "plan"), ("/v1/scheduler", "plan"),
    ("/v1/tasks", "plan"),
    ("/v1/content", "make"), ("/v1/images", "make"), ("/v1/webcode", "make"),
    ("/v1/code", "make"),
    ("/v1/people", "people"), ("/v1/spaces", "people"), ("/v1/contacts", "people"),
    ("/v1/messages", "people"),
    ("/v1/email", "email"), ("/v1/inbound", "email"), ("/v1/outbound", "email"),
    ("/v1/support", "care"), ("/v1/tools", "tools"),
)


def feature_for_path(path: str) -> FeatureKey | None:
    """Only known feature routes are gated; auth, admin and updates are never gated."""
    if path.startswith(("/v1/admin/", "/v1/auth/", "/v1/devices/", "/v1/updates/")) or path in {
        "/v1/features", "/v1/app/version-check", "/health", "/healthz",
    }:
        return None
    # Call creation is nested under a conversation, unlike call detail/action routes.
    parts = path.strip("/").split("/")
    if len(parts) >= 5 and parts[:3] == ["v1", "people", "conversations"] and parts[4] == "calls":
        return "calls"
    for prefix, key in ROUTE_PREFIXES:
        if path == prefix or path.startswith(prefix + "/"):
            return key
    return None


async def enabled_for(s: AsyncSession, keys: set[FeatureKey], user_id: str) -> bool:
    """One feature query: explicit user choices win over global values."""
    rows = (await s.scalars(select(FeatureSwitch).where(
        FeatureSwitch.key.in_(keys), FeatureSwitch.scope.in_(("", user_id))))).all()
    values = {(row.key, row.scope): row.enabled for row in rows}
    return all(values.get((key, user_id), values.get((key, ""), True)) for key in keys)


def request_features(request: Request, key: FeatureKey) -> set[FeatureKey]:
    """Direct tool detail/run routes need both Tools and their owning feature enabled."""
    keys = {key}
    if key != "tools":
        return keys
    parts = request.url.path.strip("/").split("/")
    if len(parts) < 3:
        return keys
    tool = request.app.state.ctx.registry.get(parts[2])
    if tool is None:
        return keys
    feature = TOOL_ENGINES.get(tool.engine)
    if tool.engine == "people" and any(word in tool.name.lower().split("_") for word in ("call", "calls")):
        feature = "calls"
    if feature:
        keys.add(feature)
    return keys


async def gate_request(request: Request, call_next):
    key = feature_for_path(request.url.path)
    if key is None or request.method == "OPTIONS":
        return await call_next(request)
    # Keep public/unauthenticated route behavior intact. Endpoint auth handles bad tokens.
    from steer.api.deps import current_user

    try:
        user_id = await current_user(
            app=request.app.state.ctx,
            authorization=request.headers.get("authorization"),
            x_user_id=request.headers.get("x-user-id"),
        )
    except HTTPException:
        return await call_next(request)
    async with request.app.state.ctx.db.session_factory() as s:
        if not await enabled_for(s, request_features(request, key), user_id):
            return JSONResponse({"detail": "This feature is switched off"}, status_code=403)
    return await call_next(request)
