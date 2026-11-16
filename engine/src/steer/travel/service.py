"""Travel service: trips, itineraries, forecast-aware packing lists, routing, and calendar leave-now."""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.calendar import service as calendar_service
from steer.db import utcnow
from steer.notifications.service import NotificationDeliveryAdapter, send_notification
from steer.watchers.models import WatchRule
from steer.watchers.service import create_watch

from .adapters import RouteError, compute_route
from .models import ITINERARY_CATEGORIES, TRIP_STATUSES, ItineraryItem, PackingItem, Trip

logger = logging.getLogger(__name__)


def _parse_iso_dt(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    clean = value.strip()
    if not clean:
        raise ValueError("Timestamp/date cannot be empty.")
    if len(clean) == 10 and clean[4] == "-" and clean[7] == "-":
        dt = datetime.fromisoformat(f"{clean}T09:00:00+00:00")
    else:
        dt = datetime.fromisoformat(clean.replace("Z", "+00:00"))
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _as_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return utcnow()
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _leave_watch_ref(event_id: str, occ_iso: str) -> str:
    digest = hashlib.sha256(f"{event_id}:{occ_iso}".encode("utf-8")).hexdigest()[:24]
    return f"travel:leave:{digest}"


def build_smart_packing_suggestions(
    duration_days: int,
    weather_summary: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    """Derive baseline + weather-responsive packing items deterministically."""
    days = max(1, min(duration_days, 14))
    items: list[dict[str, Any]] = [
        {"name": "Passport / Photo ID", "category": "documents", "quantity": 1, "reason": "Core travel ID"},
        {"name": "Phone & charging cable", "category": "electronics", "quantity": 1, "reason": "Core essentials"},
        {"name": "Toiletries bag", "category": "toiletries", "quantity": 1, "reason": "Core essentials"},
        {"name": "Outfits", "category": "clothing", "quantity": days, "reason": f"{days}-day trip duration"},
        {"name": "Socks & underwear", "category": "clothing", "quantity": days + 1, "reason": "Spare day buffer"},
    ]

    forecast_days = (weather_summary or {}).get("days") or []
    rain_risk = False
    cold_risk = False
    warm_sun = False
    wind_risk = False
    max_rain_pct = 0.0
    min_temp: float | None = None
    max_temp: float | None = None

    for d in forecast_days:
        summary = str(d.get("summary") or "").lower()
        rain_pct = float(d.get("rain_chance_pct") or 0.0)
        rain_mm = float(d.get("rain_mm") or 0.0)
        t_min = d.get("temp_min_c")
        t_max = d.get("temp_max_c")
        wind = float(d.get("wind_max_kmh") or 0.0)
        max_rain_pct = max(max_rain_pct, rain_pct)
        if rain_pct >= 45.0 or rain_mm >= 1.0 or any(w in summary for w in ("rain", "drizzle", "shower", "storm")):
            rain_risk = True
        if t_min is not None:
            t_min_f = float(t_min)
            min_temp = t_min_f if min_temp is None else min(min_temp, t_min_f)
            if t_min_f <= 10.0:
                cold_risk = True
        if t_max is not None:
            t_max_f = float(t_max)
            max_temp = t_max_f if max_temp is None else max(max_temp, t_max_f)
            if t_max_f >= 23.0:
                warm_sun = True
        if wind >= 35.0:
            wind_risk = True

    if rain_risk:
        items.append({"name": "Compact umbrella", "category": "weather", "quantity": 1, "reason": f"Rain forecast ({int(round(max_rain_pct))}%)"})
        items.append({"name": "Waterproof rain jacket", "category": "weather", "quantity": 1, "reason": "Rain expected"})
    if cold_risk:
        label = f"Low temps ({min_temp:.0f}C)" if min_temp is not None else "Cool forecast"
        items.append({"name": "Warm coat / insulated jacket", "category": "weather", "quantity": 1, "reason": label})
        items.append({"name": "Thermal sweater / layers", "category": "weather", "quantity": 2, "reason": label})
    if warm_sun:
        label = f"Warm highs ({max_temp:.0f}C)" if max_temp is not None else "Sunny forecast"
        items.append({"name": "Sunglasses", "category": "weather", "quantity": 1, "reason": label})
        items.append({"name": "Sunscreen", "category": "weather", "quantity": 1, "reason": label})
    if wind_risk and not rain_risk:
        items.append({"name": "Windbreaker", "category": "weather", "quantity": 1, "reason": "High wind forecast"})

    return items


async def _fetch_destination_info(
    destination: str,
    *,
    connectors: Any | None,
    forecast_days: int = 5,
) -> tuple[float | None, float | None, dict[str, Any]]:
    if connectors is None or not destination.strip():
        return None, None, {}
    lat: float | None = None
    lon: float | None = None
    weather_summary: dict[str, Any] = {}
    try:
        geo = await connectors.geocode(destination.strip())
        if geo and geo.get("lat") is not None and geo.get("lon") is not None:
            lat = float(geo["lat"])
            lon = float(geo["lon"])
    except Exception as exc:
        logger.debug("Travel geocode lookup skipped/failed for %s: %s", destination, exc)
    try:
        weather_summary = await connectors.weather(destination.strip(), days=max(1, min(forecast_days, 7)))
        if lat is None and isinstance(weather_summary.get("location"), dict):
            loc = weather_summary["location"]
            if loc.get("lat") is not None and loc.get("lon") is not None:
                lat = float(loc["lat"])
                lon = float(loc["lon"])
    except Exception as exc:
        logger.debug("Travel weather lookup skipped/failed for %s: %s", destination, exc)
    return lat, lon, weather_summary


async def create_trip(
    session: AsyncSession,
    user_id: str,
    title: str,
    destination: str,
    start_date: str | datetime,
    *,
    end_date: str | datetime | None = None,
    origin: str | None = None,
    notes: str | None = None,
    connectors: Any | None = None,
    fetch_weather: bool = True,
    auto_packing: bool = True,
    create_watch_rule: bool = True,
    now: datetime | None = None,
) -> dict[str, Any]:
    clean_title = title.strip()
    clean_dest = destination.strip()
    if not clean_title or not clean_dest:
        raise ValueError("Trip title and destination are required.")

    start_dt = _parse_iso_dt(start_date)
    end_dt = _parse_iso_dt(end_date) if end_date is not None else None
    if end_dt is not None and end_dt < start_dt:
        raise ValueError("end_date cannot be before start_date.")

    duration_days = max(1, (end_dt.date() - start_dt.date()).days + 1) if end_dt else 3
    lat: float | None = None
    lon: float | None = None
    weather_summary: dict[str, Any] = {}
    if fetch_weather:
        lat, lon, weather_summary = await _fetch_destination_info(
            clean_dest, connectors=connectors, forecast_days=min(duration_days, 7)
        )

    trip = Trip(
        user_id=user_id,
        title=clean_title,
        destination=clean_dest,
        origin=origin.strip() if origin else None,
        start_date=start_dt,
        end_date=end_dt,
        status="planned",
        destination_lat=lat,
        destination_lon=lon,
        weather_summary=weather_summary,
        notes=notes.strip() if notes else None,
    )
    session.add(trip)
    await session.flush()

    packing_rows: list[PackingItem] = []
    if auto_packing:
        for spec in build_smart_packing_suggestions(duration_days, weather_summary):
            row = PackingItem(
                user_id=user_id,
                trip_id=trip.id,
                name=spec["name"],
                category=spec["category"],
                quantity=spec["quantity"],
                reason=spec["reason"],
            )
            session.add(row)
            packing_rows.append(row)
        await session.flush()

    watch_id: str | None = None
    ref_now = _as_utc(now)
    if create_watch_rule and start_dt > ref_now:
        watch = await create_watch(
            session,
            user_id,
            title=f"Upcoming trip: {clean_title} ({clean_dest})",
            due_at=start_dt,
            kind="deadline",
            description=f"Trip departure for {clean_dest}.",
            lead_times_minutes=[1440, 180],
            priority="high",
            source_ref=f"travel:trip:{trip.id}",
            payload={"trip_id": trip.id, "destination": clean_dest},
        )
        watch_id = watch.id

    return {
        "trip": trip.to_dict(),
        "packing_items": [p.to_dict() for p in packing_rows],
        "watch_id": watch_id,
    }


async def list_trips(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = None,
) -> list[Trip]:
    qy = select(Trip).where(Trip.user_id == user_id)
    if status:
        qy = qy.where(Trip.status == status.strip().lower())
    return list((await session.scalars(qy.order_by(Trip.start_date.asc()))).all())


async def get_trip_details(
    session: AsyncSession,
    user_id: str,
    trip_id: str,
) -> dict[str, Any] | None:
    trip = await session.get(Trip, trip_id)
    if trip is None or trip.user_id != user_id:
        return None
    itinerary = list(
        (
            await session.scalars(
                select(ItineraryItem)
                .where(ItineraryItem.user_id == user_id, ItineraryItem.trip_id == trip.id)
                .order_by(ItineraryItem.starts_at.asc())
            )
        ).all()
    )
    packing = list(
        (
            await session.scalars(
                select(PackingItem)
                .where(PackingItem.user_id == user_id, PackingItem.trip_id == trip.id)
                .order_by(PackingItem.category.asc(), PackingItem.created_at.asc())
            )
        ).all()
    )
    return {
        "trip": trip.to_dict(),
        "itinerary": [i.to_dict() for i in itinerary],
        "packing_items": [p.to_dict() for p in packing],
    }


async def update_trip_status(
    session: AsyncSession,
    user_id: str,
    trip_id: str,
    status: str,
) -> Trip:
    norm = status.strip().lower()
    if norm not in TRIP_STATUSES:
        raise ValueError(f"Unsupported trip status '{status}'.")
    trip = await session.get(Trip, trip_id)
    if trip is None or trip.user_id != user_id:
        raise ValueError(f"Trip '{trip_id}' not found.")
    trip.status = norm
    trip.updated_at = utcnow()
    await session.flush()
    return trip


async def add_itinerary_item(
    session: AsyncSession,
    user_id: str,
    trip_id: str,
    title: str,
    starts_at: str | datetime,
    *,
    ends_at: str | datetime | None = None,
    category: str = "activity",
    location: str | None = None,
    booking_ref: str | None = None,
    notes: str | None = None,
    sync_to_calendar: bool = True,
) -> ItineraryItem:
    trip = await session.get(Trip, trip_id)
    if trip is None or trip.user_id != user_id:
        raise ValueError(f"Trip '{trip_id}' not found.")
    clean = title.strip()
    if not clean:
        raise ValueError("Itinerary item title cannot be empty.")
    cat = category.strip().lower()
    if cat not in ITINERARY_CATEGORIES:
        raise ValueError(f"Unsupported category '{category}'.")
    start_dt = _parse_iso_dt(starts_at)
    end_dt = _parse_iso_dt(ends_at) if ends_at else (start_dt + timedelta(hours=1))
    if end_dt <= start_dt:
        raise ValueError("ends_at must be strictly after starts_at.")

    cal_id: str | None = None
    if sync_to_calendar:
        ev = await calendar_service.create_event(
            session,
            user_id,
            f"[{trip.title}] {clean}",
            start_dt,
            end_dt,
            location=location.strip() if location else trip.destination,
            description=notes,
            leave_now_minutes=30,
            extra={"trip_id": trip.id, "itinerary_category": cat},
        )
        cal_id = ev.id

    item = ItineraryItem(
        user_id=user_id,
        trip_id=trip.id,
        title=clean,
        category=cat,
        location=location.strip() if location else None,
        starts_at=start_dt,
        ends_at=end_dt,
        booking_ref=booking_ref.strip() if booking_ref else None,
        notes=notes.strip() if notes else None,
        calendar_event_id=cal_id,
    )
    session.add(item)
    await session.flush()
    return item


async def add_packing_item(
    session: AsyncSession,
    user_id: str,
    trip_id: str,
    name: str,
    *,
    category: str = "essentials",
    quantity: int = 1,
    reason: str | None = None,
) -> PackingItem:
    trip = await session.get(Trip, trip_id)
    if trip is None or trip.user_id != user_id:
        raise ValueError(f"Trip '{trip_id}' not found.")
    clean = name.strip()
    if not clean:
        raise ValueError("Packing item name cannot be empty.")
    row = PackingItem(
        user_id=user_id,
        trip_id=trip.id,
        name=clean,
        category=category.strip().lower() or "essentials",
        quantity=max(1, int(quantity)),
        reason=reason.strip() if reason else None,
    )
    session.add(row)
    await session.flush()
    return row


async def refresh_packing_from_weather(
    session: AsyncSession,
    user_id: str,
    trip_id: str,
    *,
    connectors: Any | None = None,
) -> list[PackingItem]:
    trip = await session.get(Trip, trip_id)
    if trip is None or trip.user_id != user_id:
        raise ValueError(f"Trip '{trip_id}' not found.")
    duration_days = (
        max(1, (trip.end_date.date() - trip.start_date.date()).days + 1)
        if trip.end_date and trip.start_date
        else 3
    )
    if connectors is not None:
        lat, lon, weather = await _fetch_destination_info(
            trip.destination, connectors=connectors, forecast_days=min(duration_days, 7)
        )
        if lat is not None:
            trip.destination_lat = lat
        if lon is not None:
            trip.destination_lon = lon
        if weather:
            trip.weather_summary = weather
        trip.updated_at = utcnow()

    existing = list(
        (
            await session.scalars(
                select(PackingItem).where(PackingItem.user_id == user_id, PackingItem.trip_id == trip.id)
            )
        ).all()
    )
    existing_names = {e.name.strip().lower() for e in existing}
    added: list[PackingItem] = []
    for spec in build_smart_packing_suggestions(duration_days, trip.weather_summary):
        if spec["name"].lower() in existing_names:
            continue
        row = PackingItem(
            user_id=user_id,
            trip_id=trip.id,
            name=spec["name"],
            category=spec["category"],
            quantity=spec["quantity"],
            reason=spec["reason"],
        )
        session.add(row)
        added.append(row)
        existing_names.add(spec["name"].lower())
    await session.flush()
    return added


async def toggle_packing_item(
    session: AsyncSession,
    user_id: str,
    item_id: str,
    *,
    packed: bool = True,
) -> PackingItem:
    item = await session.get(PackingItem, item_id)
    if item is None or item.user_id != user_id:
        raise ValueError(f"Packing item '{item_id}' not found.")
    item.packed = bool(packed)
    await session.flush()
    return item


async def check_calendar_leave_now(
    session: AsyncSession,
    user_id: str,
    *,
    default_origin: str | None = None,
    buffer_minutes: int = 10,
    window_hours: int = 6,
    profile: str = "driving-car",
    connectors: Any | None = None,
    api_key: str | None = None,
    http_client: httpx.AsyncClient | None = None,
    adapter: NotificationDeliveryAdapter | None = None,
    create_watchers: bool = True,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    """Combine upcoming Calendar events that have a location with route travel-time to fire 'leave now' alerts."""
    ref_now = _as_utc(now)
    w_end = ref_now + timedelta(hours=max(1, window_hours))
    occs = await calendar_service.list_occurrences(session, user_id, ref_now, w_end)

    fallback_origin = (default_origin or "").strip() or None
    if not fallback_origin:
        active_trip = await session.scalar(
            select(Trip)
            .where(Trip.user_id == user_id, Trip.status.in_(("planned", "active")), Trip.origin.is_not(None))
            .order_by(Trip.start_date.asc())
            .limit(1)
        )
        if active_trip and active_trip.origin:
            fallback_origin = active_trip.origin

    alerts: list[dict[str, Any]] = []
    for occ in occs:
        ev = occ.event
        if ev.status != "confirmed" or not (ev.location and ev.location.strip()):
            continue
        origin = ((ev.extra or {}).get("origin") or fallback_origin or "").strip()
        if not origin:
            continue

        try:
            route = await compute_route(
                origin,
                ev.location.strip(),
                profile=profile,
                connectors=connectors,
                api_key=api_key,
                http_client=http_client,
            )
        except RouteError as exc:
            logger.debug("Skipping route calculation for event %s: %s", ev.id, exc)
            continue

        travel_mins = int(route["duration_minutes"])
        total_lead = travel_mins + max(0, int(buffer_minutes))
        leave_at = occ.starts_at - timedelta(minutes=total_lead)
        occ_key = occ.starts_at.isoformat()

        watch_id: str | None = None
        if create_watchers and leave_at > ref_now:
            ref = _leave_watch_ref(ev.id, occ_key)
            existing_watch = await session.scalar(
                select(WatchRule).where(WatchRule.user_id == user_id, WatchRule.source_ref == ref).limit(1)
            )
            if existing_watch is None:
                w = await create_watch(
                    session,
                    user_id,
                    title=f"Leave now for {ev.title}",
                    due_at=leave_at,
                    kind="deadline",
                    description=f"Travel ~{travel_mins} min ({route['provider']}) + {buffer_minutes} min buffer to {ev.location}.",
                    lead_times_minutes=[15, 0],
                    priority="high",
                    source_ref=ref,
                    payload={"event_id": ev.id, "location": ev.location, "travel_minutes": travel_mins},
                )
                watch_id = w.id
            else:
                watch_id = existing_watch.id

        notif_id: str | None = None
        triggered_now = False
        notified_keys = list((ev.extra or {}).get("travel_leave_now_notified", []))
        if leave_at <= ref_now < occ.starts_at and occ_key not in notified_keys:
            mins_left = max(1, int((occ.starts_at - ref_now).total_seconds() // 60))
            notif = await send_notification(
                session,
                user_id,
                title=f"Leave now: {ev.title}",
                body=(
                    f"Depart from {origin} to {ev.location} ({travel_mins} min via {route['provider']}). "
                    f"Event starts in {mins_left} min."
                ),
                category="travel",
                priority="high",
                source_engine="travel",
                payload={
                    "event_id": ev.id,
                    "origin": origin,
                    "destination": ev.location,
                    "travel_minutes": travel_mins,
                    "starts_at": occ_key,
                },
                adapter=adapter,
                now=ref_now,
            )
            notif_id = notif.id
            triggered_now = True
            merged_extra = dict(ev.extra or {})
            merged_extra["travel_leave_now_notified"] = (notified_keys + [occ_key])[-20:]
            ev.extra = merged_extra
            ev.updated_at = ref_now

        alerts.append(
            {
                "event_id": ev.id,
                "title": ev.title,
                "origin": origin,
                "location": ev.location,
                "starts_at": occ_key,
                "travel_minutes": travel_mins,
                "distance_km": route["distance_km"],
                "provider": route["provider"],
                "leave_at": leave_at.isoformat(),
                "triggered_now": triggered_now,
                "notification_id": notif_id,
                "watch_id": watch_id,
            }
        )

    await session.flush()
    return alerts
