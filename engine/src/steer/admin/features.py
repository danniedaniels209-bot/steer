"""Audited feature switches and the server-side gate for signed-in feature routes."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_session
from steer.auth.models import User
from steer.db import utcnow

from .api import require_admin
from .models import FeatureSwitch
from .service import audit

router = APIRouter(tags=["admin features"])

FeatureKey = Literal["shop", "money", "learn", "plan", "make", "people", "email", "care", "nearby", "calls", "tools"]
FEATURES = {
    "shop": "Shop", "money": "Money", "learn": "Learning", "plan": "Planning",
    "make": "Content studio", "people": "People and chat", "email": "Email",
    "care": "Customer care", "nearby": "Nearby sharing", "calls": "Calls", "tools": "Tools",
}

class FeatureChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: FeatureKey
    enabled: StrictBool | None
    user_id: str | None = Field(default=None, min_length=1, max_length=64, pattern=r"^\S+$")


async def feature_rows(s: AsyncSession, user_id: str | None) -> list[dict]:
    scopes = [""] if user_id is None else ["", user_id]
    rows = (await s.scalars(select(FeatureSwitch).where(FeatureSwitch.scope.in_(scopes)))).all()
    values = {(row.key, row.scope): row.enabled for row in rows}
    result = []
    for key, label in FEATURES.items():
        global_enabled = values.get((key, ""), True)
        user_enabled = values.get((key, user_id)) if user_id else None
        effective = user_enabled if user_enabled is not None else global_enabled
        result.append({"key": key, "label": label, "global_enabled": global_enabled,
                       "user_enabled": user_enabled, "enabled": effective})
    return result


async def check_user(s: AsyncSession, user_id: str | None) -> None:
    if user_id is not None and await s.get(User, user_id) is None:
        raise HTTPException(404, "user not found")


@router.get("/v1/features")
async def my_features(response: Response, s: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    rows = await feature_rows(s, user)
    return {"features": {row["key"]: row["enabled"] for row in rows}}


@router.get("/v1/admin/features")
async def admin_features(response: Response,
                         user_id: str | None = Query(default=None, min_length=1, max_length=64, pattern=r"^\S+$"),
                         s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    response.headers["Cache-Control"] = "no-store"
    await check_user(s, user_id)
    return {"user_id": user_id, "features": await feature_rows(s, user_id)}


@router.put("/v1/admin/features")
async def set_feature(body: FeatureChange, response: Response,
                      s: AsyncSession = Depends(get_session), who: str = Depends(require_admin)):
    await check_user(s, body.user_id)
    scope = body.user_id or ""
    if body.enabled is None:
        await s.execute(delete(FeatureSwitch).where(FeatureSwitch.key == body.key, FeatureSwitch.scope == scope))
    else:
        # Both supported databases provide an atomic upsert, avoiding duplicate-row races.
        if s.get_bind().dialect.name == "postgresql":
            from sqlalchemy.dialects.postgresql import insert
        else:
            from sqlalchemy.dialects.sqlite import insert
        statement = insert(FeatureSwitch).values(key=body.key, scope=scope, enabled=body.enabled, updated_at=utcnow())
        await s.execute(statement.on_conflict_do_update(
            index_elements=["key", "scope"], set_={"enabled": body.enabled, "updated_at": utcnow()}))
    await audit(s, who, "feature.reset" if body.enabled is None else "feature.set", "feature", body.key,
                user_id=body.user_id, enabled=body.enabled)
    await s.commit()
    response.headers["Cache-Control"] = "no-store"
    return {"user_id": body.user_id, "features": await feature_rows(s, body.user_id)}
