from __future__ import annotations

import asyncio
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator
from sqlalchemy import select

from steer.api.deps import current_user, get_app, get_session
from steer.llm import KNOWN_PROVIDERS
from steer.llm.userkeys import UNSUPPORTED_NOTE

from .models import ProviderKey
from .provider_keys import invalidate, public_key, validate_endpoint
from .service import get_engine


class PrivateValidationRoute(APIRoute):
    """FastAPI's default validation response includes raw input, which may contain a key."""
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def private_handler(request):
            try:
                return await handler(request)
            except RequestValidationError as exc:
                fields = {"provider", "secret", "label", "base_url", "rpm", "models", "enabled", "priority", "route"}
                errors = []
                for error in exc.errors():
                    loc = error.get("loc", ())
                    field = loc[1] if len(loc) > 1 and loc[1] in fields else "body"
                    errors.append({"loc": ["body", field], "msg": error["msg"], "type": error["type"]})
                return JSONResponse(status_code=422, content={"detail": errors}, headers={"Cache-Control": "no-store"})
        return private_handler


def no_cache(response: Response):
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/v1/providers/keys", tags=["provider keys"], route_class=PrivateValidationRoute,
                   dependencies=[Depends(no_cache)])


class AddProviderKey(BaseModel):
    model_config = ConfigDict(extra="forbid")
    provider: str = Field(min_length=1, max_length=32)
    secret: SecretStr = Field(min_length=8, max_length=4096)
    label: str = Field(default="", max_length=120)
    base_url: str | None = Field(default=None, max_length=2048)
    rpm: float | None = Field(default=None, gt=0, le=100000, allow_inf_nan=False)
    models: dict[Literal["smart", "fast", "embed"], str] = Field(default_factory=dict)
    enabled: bool = True
    priority: int = Field(default=100, ge=-2147483648, le=2147483647, strict=True)

    @field_validator("provider")
    @classmethod
    def supported(cls, value):
        value = value.strip().lower()
        if value in UNSUPPORTED_NOTE:
            raise ValueError(UNSUPPORTED_NOTE[value])
        if value not in KNOWN_PROVIDERS and value != "custom":
            raise ValueError("unknown provider; use a supported provider name or custom")
        return value

    @field_validator("secret")
    @classmethod
    def valid_secret(cls, value):
        if any(ch.isspace() or ord(ch) < 32 for ch in value.get_secret_value()):
            raise ValueError("provider secret cannot contain whitespace or control characters")
        return value

    @field_validator("models")
    @classmethod
    def valid_models(cls, value):
        if any(not name.strip() or len(name) > 300 or any(ord(ch) < 32 for ch in name) for name in value.values()):
            raise ValueError("model identifiers must contain 1 to 300 printable characters")
        return value


class UpdateProviderKey(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool | None = None
    label: str | None = Field(default=None, max_length=120)
    models: dict[Literal["smart", "fast", "embed"], str] | None = None
    priority: int | None = Field(default=None, ge=-2147483648, le=2147483647, strict=True)

    @field_validator("enabled", "label", "models", "priority")
    @classmethod
    def no_null(cls, value):
        if value is None:
            raise ValueError("omit unchanged fields; null is not allowed")
        return value

    @field_validator("models")
    @classmethod
    def valid_models(cls, value):
        return AddProviderKey.valid_models(value)


class TestProviderKey(BaseModel):
    model_config = ConfigDict(extra="forbid")
    route: Literal["smart", "fast"] = "fast"
    model: str | None = Field(default=None, max_length=200)  # exact model id to test with (optional)


def explain_test_failure(exc: BaseException) -> str:
    """A plain reason for a failed key test, without the key or raw provider output."""
    attempts = getattr(exc, "attempts", None) or []
    codes = {a.status_code for a in attempts if getattr(a, "status_code", None)}
    text = " ".join(f"{a.outcome} {a.detail}" for a in attempts).lower()
    if codes & {401, 403} or "unauthorized" in text or "invalid api key" in text:
        return "the provider says this key is not valid (check it was copied fully, or create a new one)"
    if 404 in codes or "model" in text and ("not found" in text or "does not exist" in text or "not available" in text):
        return "this model is not available for this key; pick another model in My AI"
    if 429 in codes or "rate" in text or "quota" in text or "credit" in text:
        return "the key's limit or credit is used up for now; try again later or add another key"
    if isinstance(exc, (TimeoutError, asyncio.TimeoutError)):
        return "the provider took too long to answer; try again"
    return "the provider did not accept the test; check the key, the model and your quota"


class ProviderKeyInfo(BaseModel):
    id: str
    provider: str
    label: str
    last4: str
    created_at: datetime
    enabled: bool
    base_url: str | None
    rpm: float | None
    models: dict[str, str]
    priority: int
    revoked_at: datetime | None


@router.post("", status_code=201, response_model=ProviderKeyInfo)
async def add_key(body: AddProviderKey, app=Depends(get_app), user_id=Depends(current_user), session=Depends(get_session)):
    record = await get_engine(app).provider_keys.add(session, user_id, body)
    invalidate(app, user_id)
    return public_key(record)


@router.get("", response_model=list[ProviderKeyInfo])
async def list_keys(user_id=Depends(current_user), session=Depends(get_session)):
    records = (await session.scalars(select(ProviderKey).where(ProviderKey.user_id == user_id)
                                    .order_by(ProviderKey.priority, ProviderKey.created_at, ProviderKey.id))).all()
    return [public_key(record) for record in records]


@router.patch("/{key_id}", response_model=ProviderKeyInfo)
async def update_key(key_id: str, body: UpdateProviderKey, app=Depends(get_app),
                     user_id=Depends(current_user), session=Depends(get_session)):
    record = await get_engine(app).provider_keys.update(session, user_id, key_id, body)
    invalidate(app, user_id)
    return public_key(record)


@router.delete("/{key_id}", status_code=204)
async def revoke_key(key_id: str, app=Depends(get_app), user_id=Depends(current_user), session=Depends(get_session)):
    await get_engine(app).provider_keys.revoke(session, user_id, key_id)
    invalidate(app, user_id)
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@router.post("/{key_id}/test")
async def test_key(key_id: str, body: TestProviderKey | None = None, app=Depends(get_app),
                   user_id=Depends(current_user), session=Depends(get_session)):
    store = get_engine(app).provider_keys
    record = await store.get(session, user_id, key_id)
    if not record.enabled or record.revoked_at is not None:
        raise HTTPException(409, "provider key is disabled or revoked")
    validate_endpoint(record.provider, record.base_url, store.settings)
    key = store.decrypt(record)
    test = getattr(app.gateway, "test_user_key", None)
    if test is None:
        raise HTTPException(503, "provider key testing is unavailable")
    opts = body or TestProviderKey()
    # test with the model the person actually uses for this provider (their My AI choice), not a built-in default
    model = opts.model
    if not model:
        prefs = None
        try:
            prefs = await app.gateway.prefs.get(user_id)
        except Exception:  # noqa: BLE001 - preferences are optional here
            prefs = None
        chosen = [m.partition(":")[2] for alias, m in ((prefs.models if prefs else {}) or {}).items()
                  if alias != "embed" and isinstance(m, str) and m.startswith(record.provider + ":")]
        model = chosen[0] if chosen else None
    if model:
        key.models = {**dict(key.models or {}), "fast": model, "smart": model}
    try:
        result = await asyncio.wait_for(test(key, model=opts.route, timeout_s=15.0), timeout=16.0)
    except Exception as exc:
        # a failed test is an answer, not a server error: say why in plain words (never the key or raw provider text)
        return {"ok": False, "provider": record.provider, "model": model or "", "reason": explain_test_failure(exc)}
    return {"ok": True, "provider": record.provider, "model": result.model, "latency_ms": result.latency_ms}
