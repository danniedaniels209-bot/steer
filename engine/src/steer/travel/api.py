"""FastAPI router for /v1/travel."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session
from steer.app_context import AppContext

from . import adapters, service

router = APIRouter(prefix="/v1/travel", tags=["travel"])


class TripCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    destination: str = Field(..., min_length=1, max_length=200)
    start_date: str = Field(..., min_length=1, max_length=64)
    end_date: str | None = Field(default=None, max_length=64)
    origin: str | None = Field(default=None, max_length=200)
    notes: str | None = Field(default=None, max_length=5000)
    fetch_weather: bool = True
    auto_packing: bool = True
    create_watch_rule: bool = True


class TripStatusIn(BaseModel):
    status: str = Field(..., min_length=1, max_length=32)


class ItineraryCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    starts_at: str = Field(..., min_length=1, max_length=64)
    ends_at: str | None = Field(default=None, max_length=64)
    category: str = Field(default="activity", max_length=64)
    location: str | None = Field(default=None, max_length=200)
    booking_ref: str | None = Field(default=None, max_length=200)
    notes: str | None = Field(default=None, max_length=5000)
    sync_to_calendar: bool = True


class PackingCreateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    category: str = Field(default="essentials", max_length=200)
    quantity: int = Field(default=1, ge=1, le=99)
    reason: str | None = Field(default=None, max_length=500)


class PackingToggleIn(BaseModel):
    packed: bool = True


class LeaveNowCheckIn(BaseModel):
    origin: str | None = Field(default=None, max_length=200)
    buffer_minutes: int = Field(default=10, ge=0, le=120)
    window_hours: int = Field(default=6, ge=1, le=48)
    profile: str = Field(default="driving-car", max_length=64)
    create_watchers: bool = True


@router.get("/trips")
async def list_trips_route(
    status: str | None = Query(None),
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    rows = await service.list_trips(s, user, status=status)
    return {"trips": [r.to_dict() for r in rows]}


@router.post("/trips")
async def create_trip_route(
    body: TripCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    connectors = app.engines.get("connectors")
    try:
        res = await service.create_trip(
            s,
            user,
            body.title,
            body.destination,
            body.start_date,
            end_date=body.end_date,
            origin=body.origin,
            notes=body.notes,
            connectors=connectors,
            fetch_weather=body.fetch_weather,
            auto_packing=body.auto_packing,
            create_watch_rule=body.create_watch_rule,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await s.commit()
    return res


@router.get("/trips/{trip_id}")
async def get_trip_route(
    trip_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    details = await service.get_trip_details(s, user, trip_id)
    if details is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    return details


@router.patch("/trips/{trip_id}/status")
async def update_trip_status_route(
    trip_id: str,
    body: TripStatusIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        trip = await service.update_trip_status(s, user, trip_id, body.status)
    except ValueError as exc:
        msg = str(exc)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg) from exc
    await s.commit()
    return trip.to_dict()


@router.post("/trips/{trip_id}/itinerary")
async def add_itinerary_route(
    trip_id: str,
    body: ItineraryCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        item = await service.add_itinerary_item(
            s,
            user,
            trip_id,
            body.title,
            body.starts_at,
            ends_at=body.ends_at,
            category=body.category,
            location=body.location,
            booking_ref=body.booking_ref,
            notes=body.notes,
            sync_to_calendar=body.sync_to_calendar,
        )
    except ValueError as exc:
        msg = str(exc)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg) from exc
    await s.commit()
    return item.to_dict()


@router.post("/trips/{trip_id}/packing")
async def add_packing_route(
    trip_id: str,
    body: PackingCreateIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        item = await service.add_packing_item(
            s, user, trip_id, body.name, category=body.category, quantity=body.quantity, reason=body.reason
        )
    except ValueError as exc:
        msg = str(exc)
        raise HTTPException(status_code=404 if "not found" in msg.lower() else 400, detail=msg) from exc
    await s.commit()
    return item.to_dict()


@router.post("/trips/{trip_id}/packing/generate")
async def generate_packing_route(
    trip_id: str,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    connectors = app.engines.get("connectors")
    try:
        added = await service.refresh_packing_from_weather(s, user, trip_id, connectors=connectors)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    await s.commit()
    return {"added": [a.to_dict() for a in added], "count": len(added)}


@router.patch("/packing/{item_id}")
async def toggle_packing_route(
    item_id: str,
    body: PackingToggleIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    try:
        item = await service.toggle_packing_item(s, user, item_id, packed=body.packed)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    await s.commit()
    return item.to_dict()


@router.get("/route")
async def route_estimate_route(
    origin: str = Query(..., min_length=1),
    destination: str = Query(..., min_length=1),
    profile: str = Query("driving-car"),
    _user: str = Depends(current_user),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    connectors = app.engines.get("connectors")
    try:
        return await adapters.compute_route(origin, destination, profile=profile, connectors=connectors)
    except adapters.RouteError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/leave-now/check")
async def leave_now_check_route(
    body: LeaveNowCheckIn,
    user: str = Depends(current_user),
    s: AsyncSession = Depends(get_session),
    app: AppContext = Depends(get_app),
) -> dict[str, Any]:
    notif_engine = app.engines.get("notifications")
    adapter = getattr(notif_engine, "adapter", None)
    connectors = app.engines.get("connectors")
    alerts = await service.check_calendar_leave_now(
        s,
        user,
        default_origin=body.origin,
        buffer_minutes=body.buffer_minutes,
        window_hours=body.window_hours,
        profile=body.profile,
        connectors=connectors,
        adapter=adapter,
        create_watchers=body.create_watchers,
    )
    await s.commit()
    return {"alerts": alerts, "count": len(alerts)}
