from __future__ import annotations

from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select

from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow

from . import service
from .models import ApiKey, User
from .provider_api import router as provider_router
from .private_api import AuthPrivateRoute

auth_router = APIRouter(prefix="/v1/auth", tags=["auth"], route_class=AuthPrivateRoute)
Email = Annotated[str, Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


class Profile(BaseModel):
    display_name: str = Field(default="", max_length=120)
    locale: str = Field(default="en", min_length=2, max_length=35, pattern=r"^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8})*$")
    timezone: str = Field(default="UTC", max_length=64)

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value):
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("unknown IANA timezone") from None
        return value


class RegisterRequest(Profile):
    email: Email
    password: str = Field(min_length=12, max_length=1024)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().casefold() if isinstance(value, str) else value


class LoginRequest(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=1024)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().casefold() if isinstance(value, str) else value


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=512)


class ProfilePatch(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    locale: str | None = Field(default=None, min_length=2, max_length=35, pattern=r"^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8})*$")
    timezone: str | None = Field(default=None, max_length=64)

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value):
        return Profile.valid_timezone(value) if value is not None else value


class ApiKeyRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    expires_in_days: int | None = Field(default=90, ge=1, le=365)


def prevent_cache(response: Response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"


@auth_router.post("/register", status_code=201)
async def register(body: RegisterRequest, response: Response, session=Depends(get_session), app=Depends(get_app)):
    prevent_cache(response)
    engine = service.get_engine(app)
    user = await service.register(session, engine, **body.model_dump())
    return {"user": service.user_dict(user), **await service.issue_tokens(session, engine, user)}


@auth_router.post("/login")
async def login(body: LoginRequest, request: Request, response: Response, session=Depends(get_session), app=Depends(get_app)):
    prevent_cache(response)
    engine = service.get_engine(app)
    # Do not trust client-controlled X-Forwarded-For. Deployment must configure trusted proxies.
    ip = request.client.host if request.client else "unknown"
    user = await service.login(session, engine, body.email, body.password, ip)
    return {"user": service.user_dict(user), **await service.issue_tokens(session, engine, user)}


@auth_router.post("/refresh")
async def refresh(body: RefreshRequest, response: Response, session=Depends(get_session), app=Depends(get_app)):
    prevent_cache(response)
    return await service.refresh(session, service.get_engine(app), body.refresh_token)


@auth_router.post("/logout", status_code=204)
async def logout(body: RefreshRequest, session=Depends(get_session)):
    await service.logout(session, body.refresh_token)
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@auth_router.get("/me")
async def me(user_id=Depends(current_user), session=Depends(get_session)):
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(404, "account not registered")
    return service.user_dict(user)


@auth_router.patch("/me")
async def update_me(body: ProfilePatch, user_id=Depends(current_user), session=Depends(get_session)):
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(404, "account not registered")
    for key, value in body.model_dump(exclude_unset=True).items():
        if value is None:
            raise HTTPException(422, f"{key} cannot be null")
        setattr(user, key, value)
    await session.commit()
    return service.user_dict(user)


@auth_router.post("/api-keys", status_code=201)
async def create_api_key(body: ApiKeyRequest, response: Response, user_id=Depends(current_user), session=Depends(get_session)):
    prevent_cache(response)
    if await session.get(User, user_id) is None:
        raise HTTPException(404, "account not registered")
    key, token = await service.create_api_key(session, user_id, body.name, body.expires_in_days)
    return {"id": key.id, "name": key.name, "prefix": key.prefix, "expires_at": key.expires_at, "api_key": token}


@auth_router.get("/api-keys")
async def list_api_keys(user_id=Depends(current_user), session=Depends(get_session)):
    keys = (await session.scalars(select(ApiKey).where(ApiKey.user_id == user_id))).all()
    return [{"id": key.id, "name": key.name, "prefix": key.prefix, "created_at": key.created_at,
        "expires_at": key.expires_at, "revoked_at": key.revoked_at} for key in keys]


@auth_router.delete("/api-keys/{key_id}", status_code=204)
async def revoke_api_key(key_id: str, user_id=Depends(current_user), session=Depends(get_session)):
    key = await session.scalar(select(ApiKey).where(ApiKey.id == key_id, ApiKey.user_id == user_id))
    if key is None:
        raise HTTPException(404, "device key not found")
    key.revoked_at = utcnow()
    await session.commit()
    return Response(status_code=204)


router = APIRouter()
from .recovery_api import router as recovery_router
auth_router.include_router(recovery_router)
router.include_router(auth_router)
router.include_router(provider_router)
