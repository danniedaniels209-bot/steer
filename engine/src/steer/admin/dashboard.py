"""Browser administration shell and protected dashboard metadata.

The static login shell is public. Every account operation uses the existing
bearer-authenticated admin API. No credentials or account data enter the shell.
"""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import get_session

from .api import require_admin
from .models import AppVersionPolicy

router = APIRouter(tags=["admin dashboard"])
ASSETS = Path(__file__).with_name("dashboard_assets")
HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": (
        "default-src 'none'; script-src 'self'; style-src 'self'; "
        "img-src 'self'; connect-src 'self'; font-src 'self'; "
        "form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    ),
}


@router.get("/admin", include_in_schema=False)
@router.get("/admin/", include_in_schema=False)
async def dashboard_shell():
    return FileResponse(ASSETS / "index.html", media_type="text/html", headers=HEADERS)


@router.get("/admin/assets/{name}", include_in_schema=False)
async def dashboard_asset(name: str):
    media = {"dashboard.js": "text/javascript", "dashboard.css": "text/css", "admin.jpg": "image/jpeg"}
    if name not in media:
        raise HTTPException(404, "asset not found")
    return FileResponse(ASSETS / name, media_type=media[name], headers=HEADERS)


@router.get("/v1/admin/dashboard/bootstrap")
async def dashboard_bootstrap(who: str = Depends(require_admin)):
    return {"user_id": who, "is_admin": True}


@router.get("/v1/admin/dashboard/policies")
async def dashboard_policies(
    s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)
):
    rows = (await s.scalars(select(AppVersionPolicy).order_by(AppVersionPolicy.key))).all()
    return [row.to_dict() for row in rows]
