import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr, field_validator

from steer.api.deps import current_user, get_app, get_session

from .private_api import AuthPrivateRoute
from .models import AccountSecurity, User
from .recovery import consume
from .service import get_engine

router = APIRouter(route_class=AuthPrivateRoute)


class EmailRequest(BaseModel):
    email: Annotated[str, Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]

    @field_validator("email", mode="before")
    @classmethod
    def normalize(cls, value):
        return value.strip().casefold() if isinstance(value, str) else value


class TokenRequest(BaseModel):
    token: SecretStr = Field(min_length=32, max_length=128)


class ResetRequest(TokenRequest):
    password: SecretStr = Field(min_length=12, max_length=1024)
    confirm_password: SecretStr = Field(min_length=12, max_length=1024)


def worker(app):
    value = get_engine(app).recovery
    if value is None:
        raise HTTPException(503, "account email is unavailable")
    return value


def ip_for(request):
    return request.client.host if request.client else "unknown"


@router.post("/password/forgot", status_code=202)
async def forgot_password(body: EmailRequest, request: Request, app=Depends(get_app), s=Depends(get_session)):
    return await worker(app).request(s, body.email, "password_reset", ip_for(request))


@router.post("/email/request-verification", status_code=202)
async def request_verification(body: EmailRequest, request: Request, app=Depends(get_app), s=Depends(get_session)):
    return await worker(app).request(s, body.email, "verify_email", ip_for(request))


@router.post("/password/reset")
async def reset_password(body: ResetRequest, request: Request, app=Depends(get_app), s=Depends(get_session)):
    value = worker(app)
    value.limiter.check(ip_for(request), "recovery-token", 10)
    if not hmac.compare_digest(body.password.get_secret_value().encode(), body.confirm_password.get_secret_value().encode()):
        raise HTTPException(422, "passwords do not match")
    return await consume(s, value, body.token.get_secret_value(), "password_reset", body.password.get_secret_value())


@router.post("/email/verify")
async def verify_email(body: TokenRequest, request: Request, app=Depends(get_app), s=Depends(get_session)):
    value = worker(app)
    value.limiter.check(ip_for(request), "recovery-token", 10)
    return await consume(s, value, body.token.get_secret_value(), "verify_email")


@router.get("/email/status")
async def email_status(s=Depends(get_session), user=Depends(current_user)):
    if await s.get(User, user) is None:
        raise HTTPException(404, "account not registered")
    state = await s.get(AccountSecurity, user)
    return {"verified": bool(state and state.verified_at), "verified_at": state.verified_at if state else None}
