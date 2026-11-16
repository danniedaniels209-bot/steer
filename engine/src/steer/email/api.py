"""FastAPI router for /v1/email."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import service
from .credentials import EmailCredentialError

_SAFE_ACCOUNT_FIELDS = {
    "provider",
    "label",
    "email_address",
    "host",
    "port",
    "username",
    "password",
    "access_token",
    "use_ssl",
    "store_body",
    "enabled",
}


class PrivateValidationRoute(APIRoute):
    """Sanitize FastAPI 422 validation errors so raw request bodies/secrets are never echoed."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def private_handler(request):
            try:
                return await handler(request)
            except RequestValidationError as exc:
                errors = []
                for error in exc.errors():
                    loc = error.get("loc", ())
                    field = loc[1] if len(loc) > 1 and loc[1] in _SAFE_ACCOUNT_FIELDS else "body"
                    errors.append({"loc": ["body", str(field)], "msg": str(error.get("msg", "invalid input")), "type": str(error.get("type", "value_error"))})
                return JSONResponse(status_code=422, content={"detail": errors}, headers={"Cache-Control": "no-store"})

        return private_handler


def _no_cache(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(
    prefix="/v1/email",
    tags=["email"],
    route_class=PrivateValidationRoute,
    dependencies=[Depends(_no_cache)],
)


class AccountCreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    provider: str = Field(default="imap", min_length=1, max_length=32)
    label: str = Field(default="Primary Inbox", max_length=128)
    email_address: str | None = Field(default=None, max_length=256)
    host: str | None = Field(default=None, max_length=256)
    port: int = Field(default=993, ge=1, le=65535)
    username: str | None = Field(default=None, max_length=256)
    password: SecretStr | None = Field(default=None, max_length=4096)
    access_token: SecretStr | None = Field(default=None, max_length=4096)
    use_ssl: bool = True
    store_body: bool = False
    enabled: bool = True


class SyncIn(BaseModel):
    account_id: str | None = None
    limit: int = 20
    folder: str = "INBOX"
    store_body: bool | None = None
    summarize: bool = True


class ThreadSummarizeIn(BaseModel):
    extra_text: str | None = None


class ExtractIn(BaseModel):
    message_id: str | None = None
    thread_id: str | None = None
    content_override: str | None = None
    create_tasks: bool = True
    create_watchers: bool = True


class DraftReplyIn(BaseModel):
    message_id: str | None = None
    thread_id: str | None = None
    recipient: str | None = None
    subject: str | None = None
    instructions: str | None = None
    body: str | None = None


def _app_secret(app: AppContext) -> str | None:
    return (None if getattr(app, "settings", None) is None else (getattr(app.settings, "secret_key", "") or ""))


@router.get("/accounts")
async def list_accounts_route(
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        rows = await service.list_accounts(s, user, secret_key=_app_secret(app))
        await s.commit()
    except EmailCredentialError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc), headers={"Cache-Control": "no-store"}) from exc
    return {"accounts": [a.to_dict() for a in rows]}


@router.post("/accounts")
async def create_account_route(
    body: AccountCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    payload = body.model_dump()
    payload["password"] = body.password.get_secret_value() if body.password is not None else None
    payload["access_token"] = body.access_token.get_secret_value() if body.access_token is not None else None
    try:
        acc = await service.create_or_update_account(s, user, secret_key=_app_secret(app), **payload)
        await s.commit()
    except EmailCredentialError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc), headers={"Cache-Control": "no-store"}) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc), headers={"Cache-Control": "no-store"}) from exc
    return {"account": acc.to_dict()}


@router.delete("/accounts/{account_id}")
async def delete_account_route(
    account_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    deleted = await service.delete_account(s, user, account_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Email account not found")
    await s.commit()
    return {"deleted": True, "id": account_id}


@router.post("/sync")
async def sync_inbox_route(
    body: SyncIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    eng = app.engines["email"]
    try:
        out = await eng.sync_user(
            s,
            user,
            account_id=body.account_id,
            limit=body.limit,
            folder=body.folder,
            store_body=body.store_body,
            summarize=body.summarize,
        )
        await s.commit()
        return out
    except EmailCredentialError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/messages")
async def list_messages_route(
    thread_id: str | None = Query(None),
    needs_reply_only: bool = Query(False),
    limit: int = Query(20, ge=1, le=100),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = await service.list_messages(
        s,
        user,
        thread_id=thread_id,
        limit=limit,
        needs_reply_only=needs_reply_only,
    )
    return {"messages": [m.to_dict() for m in rows], "count": len(rows)}


@router.post("/threads/{thread_id}/summarize")
async def summarize_thread_route(
    thread_id: str,
    body: ThreadSummarizeIn | None = None,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        out = await service.summarize_thread(
            s,
            user,
            thread_id,
            gateway=app.gateway,
            extra_text=body.extra_text if body else None,
        )
        await s.commit()
        return out
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/extract")
async def extract_commitments_route(
    body: ExtractIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        out = await service.extract_commitments_and_tasks(
            s,
            user,
            message_id=body.message_id,
            thread_id=body.thread_id,
            gateway=app.gateway,
            content_override=body.content_override,
            create_tasks=body.create_tasks,
            create_watchers=body.create_watchers,
        )
        await s.commit()
        return out
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/followups")
async def find_followups_route(
    days: int = Query(3, ge=1, le=90),
    create_watchers: bool = Query(True),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    items = await service.detect_unanswered_followups(
        s,
        user,
        days=days,
        create_watchers=create_watchers,
    )
    if create_watchers:
        await s.commit()
    return {"followups": items, "count": len(items)}


@router.post("/draft-reply")
async def draft_reply_route(
    body: DraftReplyIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    try:
        out = await service.draft_reply(
            s,
            user,
            **body.model_dump(),
            gateway=app.gateway,
        )
        await s.commit()
        return out
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
