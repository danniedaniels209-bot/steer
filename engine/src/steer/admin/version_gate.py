"""Server-side update lock: an app below the owner's minimum version gets no data, whatever the phone does.

The app sends X-Steer-Platform and X-Steer-App-Version on every request. If the owner's version policy says that
version is no longer supported, every request (except the few needed to see the update notice and download the update)
is refused with 426 Upgrade Required. A modified app that hides the UPDATE NOW screen still gets nothing.

Apps built before this header existed send no version. Set STEER_REQUIRE_APP_VERSION=true once every phone runs a
build that sends it; from then on a request without a version is treated as too old.
"""

from __future__ import annotations

import os
import time

from fastapi import Request
from fastapi.responses import JSONResponse

from . import service as svc

# always reachable: health, the version check itself, signed app updates, and browsers (the web app has no install)
OPEN_PREFIXES = ("/v1/health", "/v1/app/", "/v1/updates")
_CACHE: dict[str, tuple[float, dict]] = {}
_TTL = 60.0


def _required() -> bool:
    return os.environ.get("STEER_REQUIRE_APP_VERSION", "").strip().lower() in ("1", "true", "yes", "on")


async def _verdict(request: Request, platform: str, version: str) -> dict:
    key = f"{platform}:{version}"
    hit = _CACHE.get(key)
    if hit and time.monotonic() - hit[0] < _TTL:
        return hit[1]
    ctx = request.app.state.ctx
    async with ctx.db.session_factory() as s:
        verdict = await svc.version_check(s, platform, version)
    _CACHE[key] = (time.monotonic(), verdict)
    return verdict


def forget_cached_policy() -> None:
    """Call after the owner changes the policy so the new minimum applies at once."""
    _CACHE.clear()


async def version_gate(request: Request, call_next):
    path = request.url.path
    if request.method == "OPTIONS" or path.startswith(OPEN_PREFIXES) or not path.startswith("/v1/"):
        return await call_next(request)
    platform = (request.headers.get("x-steer-platform") or "").strip().lower()
    version = (request.headers.get("x-steer-app-version") or "").strip()
    origin = (request.headers.get("origin") or "").rstrip("/")
    allowed = {o.strip().rstrip("/") for o in (getattr(request.app.state.ctx.settings, "cors_origins", "") or "").split(",") if o.strip()}
    if origin and origin in allowed:
        return await call_next(request)  # the browser app on an approved address is always the current version
    if platform == "web":
        platform = ""  # claiming to be the web app from anywhere else proves nothing: judge it like any other app
    if not version or platform not in svc.PLATFORMS or not svc.VERSION_RE.match(version):
        if not _required():
            return await call_next(request)
        version, platform = "0.0.0", platform if platform in svc.PLATFORMS else "android"
    verdict = await _verdict(request, platform, version)
    if verdict.get("status") == "update_required":
        return JSONResponse(status_code=426, content={
            "detail": "update_required", "message": verdict.get("message"), "store_url": verdict.get("store_url"),
            "min_supported_version": verdict.get("min_supported_version")})
    return await call_next(request)
