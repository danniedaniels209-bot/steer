"""HTTP API router for unified calendar events, free/busy, conflicts, leave-now, and external accounts."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext
from steer.calendar.credentials import CalendarCredentialError
from steer.calendar.models import CalendarEvent, ExternalCalendarAccount
from steer.calendar.service import (
    check_leave_now_alerts,
    create_event,
    delete_calendar_account,
    delete_event,
    detect_conflicts,
    find_free_slots,
    get_calendar_account,
    get_event,
    list_calendar_accounts,
    list_events,
    list_occurrences,
    push_external_calendar_event,
    sync_external_calendar,
    update_event,
    upsert_calendar_account,
    watch_external_calendar,
)
from steer.db import utcnow

_SAFE_CALENDAR_FIELDS = {
    "title",
    "starts_at",
    "ends_at",
    "description",
    "location",
    "all_day",
    "timezone",
    "recurrence_rule",
    "leave_now_minutes",
    "status",
    "busy",
    "provider",
    "access_token",
    "refresh_token",
    "account_email",
    "calendar_id",
    "token_expires_at",
    "webhook_url",
}


class CalendarPrivateRoute(APIRoute):
    """Sanitize 422 validation errors and force Cache-Control: no-store on credential-bearing calendar routes."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def private_handler(request):
            try:
                resp = await handler(request)
                if "/accounts" in request.url.path:
                    resp.headers["Cache-Control"] = "no-store"
                return resp
            except RequestValidationError as exc:
                sanitized = []
                for err in exc.errors():
                    loc = err.get("loc") or ()
                    field = loc[1] if len(loc) > 1 and isinstance(loc[1], str) and loc[1] in _SAFE_CALENDAR_FIELDS else "body"
                    sanitized.append(
                        {
                            "loc": [loc[0] if loc and isinstance(loc[0], str) else "body", field] if len(loc) > 1 else ["body"],
                            "msg": str(err.get("msg") or "Invalid request body"),
                            "type": str(err.get("type") or "value_error"),
                        }
                    )
                return JSONResponse(
                    status_code=422,
                    content={"detail": sanitized},
                    headers={"Cache-Control": "no-store"},
                )
            except HTTPException as exc:
                if "/accounts" in request.url.path:
                    exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
                raise

        return private_handler


router = APIRouter(prefix="/v1/calendar", tags=["calendar"], route_class=CalendarPrivateRoute)


def _app_secret(app: AppContext) -> str | None:
    return (None if getattr(app, "settings", None) is None else (getattr(app.settings, "secret_key", "") or ""))


class EventCreateIn(BaseModel):
    title: str
    starts_at: datetime
    ends_at: datetime
    description: str | None = None
    location: str | None = None
    all_day: bool = False
    timezone: str = "UTC"
    recurrence_rule: str | None = None
    leave_now_minutes: int = Field(default=15, ge=0, le=240)
    status: str = "confirmed"
    busy: bool = True


class EventUpdateIn(BaseModel):
    title: str | None = None
    description: str | None = None
    location: str | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    timezone: str | None = None
    recurrence_rule: str | None = None
    leave_now_minutes: int | None = Field(default=None, ge=0, le=240)
    status: str | None = None
    busy: bool | None = None


class AccountConnectIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: str = Field(min_length=1, max_length=32)
    access_token: SecretStr = Field(min_length=1, max_length=8192)
    refresh_token: SecretStr | None = Field(default=None, max_length=8192)
    account_email: str | None = Field(default=None, max_length=200)
    calendar_id: str = Field(default="primary", min_length=1, max_length=128)
    token_expires_at: datetime | None = None


class WatchRequestIn(BaseModel):
    webhook_url: str


def _event_out(ev: CalendarEvent) -> dict[str, Any]:
    return {
        "id": ev.id,
        "calendar_id": ev.calendar_id,
        "provider": ev.provider,
        "external_event_id": ev.external_event_id,
        "title": ev.title,
        "description": ev.description,
        "location": ev.location,
        "starts_at": ev.starts_at,
        "ends_at": ev.ends_at,
        "all_day": ev.all_day,
        "timezone": ev.timezone,
        "recurrence_rule": ev.recurrence_rule,
        "leave_now_minutes": ev.leave_now_minutes,
        "status": ev.status,
        "busy": ev.busy,
        "created_at": ev.created_at,
        "updated_at": ev.updated_at,
    }


def _acct_out(acct: ExternalCalendarAccount) -> dict[str, Any]:
    return {
        "id": acct.id,
        "provider": acct.provider,
        "account_email": acct.account_email,
        "calendar_id": acct.calendar_id,
        "watch_channel_id": acct.watch_channel_id,
        "token_expires_at": acct.token_expires_at,
        "created_at": acct.created_at,
        "updated_at": acct.updated_at,
    }


@router.get("/free")
async def calendar_find_free(
    start_at: datetime,
    end_at: datetime,
    min_minutes: int = Query(default=30, ge=5, le=1440),
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        slots = await find_free_slots(s, user, start_at, end_at, min_duration_minutes=min_minutes)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"free_slots": slots}


@router.get("/conflicts")
async def calendar_conflicts(
    start_at: datetime,
    end_at: datetime,
    exclude_event_id: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        conflicts = await detect_conflicts(s, user, start_at, end_at, exclude_event_id=exclude_event_id)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {
        "has_conflicts": len(conflicts) > 0,
        "conflicts": [
            {
                **_event_out(c.event),
                "occurrence_starts_at": c.starts_at,
                "occurrence_ends_at": c.ends_at,
            }
            for c in conflicts
        ],
    }


@router.post("/leave-now/check")
async def calendar_check_leave_now(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    notif_engine = app.engines.get("notifications")
    alerts = await check_leave_now_alerts(s, user_id=user, adapter=getattr(notif_engine, "adapter", None))
    return {"alert_count": len(alerts), "alerts": alerts}


@router.get("/accounts")
async def calendar_list_accounts(
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        accts = await list_calendar_accounts(s, user, secret_key=_app_secret(app))
    except CalendarCredentialError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc
    return [_acct_out(a) for a in accts]


@router.post("/accounts", status_code=201)
async def calendar_connect_account(
    body: AccountConnectIn,
    response: Response,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        acct = await upsert_calendar_account(
            s,
            user,
            body.provider,
            body.access_token.get_secret_value(),
            refresh_token=body.refresh_token.get_secret_value() if body.refresh_token is not None else None,
            account_email=body.account_email,
            calendar_id=body.calendar_id,
            token_expires_at=body.token_expires_at,
            secret_key=_app_secret(app),
        )
    except CalendarCredentialError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    response.headers["Cache-Control"] = "no-store"
    return _acct_out(acct)


@router.post("/accounts/{account_id}/sync")
async def calendar_sync_account(
    account_id: str,
    time_min: datetime | None = None,
    time_max: datetime | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        acct = await get_calendar_account(s, user, account_id, secret_key=_app_secret(app))
        if acct is None:
            raise HTTPException(404, "Calendar account not found")
        cal_engine = app.engines.get("calendar")
        if cal_engine is None:
            raise HTTPException(500, "Calendar engine not loaded")
        adapter = cal_engine.get_adapter(acct.provider)
        events = await sync_external_calendar(
            s,
            user,
            account_id,
            adapter=adapter,
            time_min=time_min,
            time_max=time_max,
            secret_key=_app_secret(app),
        )
    except CalendarCredentialError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc
    return {"synced_count": len(events), "events": [_event_out(e) for e in events]}


@router.post("/accounts/{account_id}/events", status_code=201)
async def calendar_push_external_event(
    account_id: str,
    body: EventCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        acct = await get_calendar_account(s, user, account_id, secret_key=_app_secret(app))
    except CalendarCredentialError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc
    if acct is None:
        raise HTTPException(404, "Calendar account not found")
    cal_engine = app.engines.get("calendar")
    if cal_engine is None:
        raise HTTPException(500, "Calendar engine not loaded")
    adapter = cal_engine.get_adapter(acct.provider)
    try:
        ev = await push_external_calendar_event(
            s,
            user,
            account_id,
            body.title,
            body.starts_at,
            body.ends_at,
            adapter=adapter,
            description=body.description,
            location=body.location,
            all_day=body.all_day,
            timezone_name=body.timezone,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _event_out(ev)


@router.post("/accounts/{account_id}/watch")
async def calendar_watch_account(
    account_id: str,
    body: WatchRequestIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
):
    try:
        acct = await get_calendar_account(s, user, account_id, secret_key=_app_secret(app))
        if acct is None:
            raise HTTPException(404, "Calendar account not found")
        cal_engine = app.engines.get("calendar")
        if cal_engine is None:
            raise HTTPException(500, "Calendar engine not loaded")
        adapter = cal_engine.get_adapter(acct.provider)
        return await watch_external_calendar(
            s,
            user,
            account_id,
            body.webhook_url,
            adapter=adapter,
            secret_key=_app_secret(app),
        )
    except CalendarCredentialError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc


@router.delete("/accounts/{account_id}")
async def calendar_disconnect_account(
    account_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_calendar_account(s, user, account_id)
    if not deleted:
        raise HTTPException(404, "Calendar account not found")
    return {"deleted": True, "id": account_id}


@router.get("/events")
async def calendar_list_events(
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    expand: bool = True,
    provider: str | None = None,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    if expand and (start_at is not None or end_at is not None):
        s_dt = start_at or utcnow()
        e_dt = end_at or (s_dt + timedelta(days=7))
        try:
            occs = await list_occurrences(s, user, s_dt, e_dt, provider=provider)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        return [
            {
                **_event_out(o.event),
                "starts_at": o.starts_at,
                "ends_at": o.ends_at,
            }
            for o in occs
        ]

    events = await list_events(s, user, provider=provider)
    return [_event_out(e) for e in events]


@router.post("/events", status_code=201)
async def calendar_create_event(
    body: EventCreateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        ev = await create_event(
            s,
            user,
            body.title,
            body.starts_at,
            body.ends_at,
            description=body.description,
            location=body.location,
            all_day=body.all_day,
            timezone_name=body.timezone,
            recurrence_rule=body.recurrence_rule,
            leave_now_minutes=body.leave_now_minutes,
            status=body.status,
            busy=body.busy,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return _event_out(ev)


@router.get("/events/{event_id}")
async def calendar_get_event(
    event_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    ev = await get_event(s, user, event_id)
    if ev is None:
        raise HTTPException(404, "Calendar event not found")
    return _event_out(ev)


@router.patch("/events/{event_id}")
async def calendar_update_event(
    event_id: str,
    body: EventUpdateIn,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    try:
        ev = await update_event(
            s,
            user,
            event_id,
            title=body.title,
            description=body.description,
            location=body.location,
            starts_at=body.starts_at,
            ends_at=body.ends_at,
            timezone_name=body.timezone,
            recurrence_rule=body.recurrence_rule,
            leave_now_minutes=body.leave_now_minutes,
            status=body.status,
            busy=body.busy,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if ev is None:
        raise HTTPException(404, "Calendar event not found")
    return _event_out(ev)


@router.delete("/events/{event_id}")
async def calendar_delete_event(
    event_id: str,
    s: AsyncSession = Depends(get_session),
    user: str = Depends(current_user),
):
    deleted = await delete_event(s, user, event_id)
    if not deleted:
        raise HTTPException(404, "Calendar event not found")
    return {"deleted": True, "id": event_id}
