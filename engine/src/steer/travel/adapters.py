"""Routing adapters: OpenRouteService HTTP client with deterministic Haversine fallback."""

from __future__ import annotations

import logging
import math
import os
import re
from typing import Any, Protocol

import httpx

logger = logging.getLogger(__name__)

_COORDS_RE = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$")

_PROFILE_TO_ORS = {
    "car": "driving-car",
    "drive": "driving-car",
    "driving": "driving-car",
    "driving-car": "driving-car",
    "walk": "foot-walking",
    "walking": "foot-walking",
    "foot": "foot-walking",
    "foot-walking": "foot-walking",
    "bike": "cycling-regular",
    "cycling": "cycling-regular",
    "cycling-regular": "cycling-regular",
    "transit": "driving-car",
}

_FALLBACK_SPEED_KMH = {
    "driving-car": 45.0,
    "cycling-regular": 16.0,
    "foot-walking": 4.8,
    "transit": 35.0,
}


class RouteError(Exception):
    """Raised when locations cannot be resolved or routed."""


class RouteClient(Protocol):
    async def estimate_route(
        self,
        origin: tuple[float, float],
        destination: tuple[float, float],
        *,
        profile: str = "driving-car",
    ) -> dict[str, Any]: ...


def normalize_profile(profile: str | None) -> str:
    clean = (profile or "driving-car").strip().lower()
    return _PROFILE_TO_ORS.get(clean, "driving-car")


def parse_lat_lon(value: str | tuple[float, float] | list[float]) -> tuple[float, float] | None:
    if isinstance(value, (tuple, list)) and len(value) == 2:
        lat, lon = float(value[0]), float(value[1])
        if -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
            return lat, lon
        raise RouteError(f"Coordinates out of range: {value}")
    if isinstance(value, str):
        m = _COORDS_RE.match(value)
        if m:
            lat, lon = float(m.group(1)), float(m.group(2))
            if -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
                return lat, lon
            raise RouteError(f"Coordinates out of range: {value}")
    return None


async def resolve_coordinates(
    place: str | tuple[float, float] | list[float],
    *,
    connectors: Any | None = None,
) -> dict[str, Any]:
    parsed = parse_lat_lon(place)
    if parsed is not None:
        return {"name": f"{parsed[0]:.5f},{parsed[1]:.5f}", "lat": parsed[0], "lon": parsed[1]}
    if not isinstance(place, str) or not place.strip():
        raise RouteError("Place name or coordinates required.")
    if connectors is None:
        raise RouteError(f"Cannot geocode '{place}' without connectors engine or 'lat,lon' coordinates.")
    geo = await connectors.geocode(place.strip())
    if not geo or geo.get("lat") is None or geo.get("lon") is None:
        raise RouteError(f"Location '{place}' could not be geocoded.")
    return {
        "name": geo.get("name") or place.strip(),
        "lat": float(geo["lat"]),
        "lon": float(geo["lon"]),
    }


def estimate_haversine_route(
    origin: tuple[float, float],
    destination: tuple[float, float],
    *,
    profile: str = "driving-car",
) -> dict[str, Any]:
    """Deterministic fallback travel duration from Haversine distance with road winding factor."""
    lat1, lon1 = map(math.radians, origin)
    lat2, lon2 = map(math.radians, destination)
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    straight_km = 6371.0 * c
    road_km = straight_km * 1.25 if straight_km > 0.05 else straight_km
    speed_key = profile.strip().lower() if profile else "driving-car"
    speed = _FALLBACK_SPEED_KMH.get(speed_key, _FALLBACK_SPEED_KMH.get(normalize_profile(speed_key), 45.0))
    duration_minutes = max(1, round((road_km / max(1.0, speed)) * 60.0)) if road_km > 0.02 else 1
    return {
        "distance_km": round(road_km, 2),
        "duration_minutes": duration_minutes,
        "profile": normalize_profile(profile),
        "provider": "haversine_fallback",
    }


class OpenRouteServiceClient:
    """Client for OpenRouteService Directions v2 REST API."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = "https://api.openrouteservice.org",
        http_client: httpx.AsyncClient | None = None,
        timeout: float = 10.0,
    ) -> None:
        if not api_key.strip():
            raise ValueError("OpenRouteService API key is required.")
        self.api_key = api_key.strip()
        self.base_url = base_url.rstrip("/")
        self.http_client = http_client
        self.timeout = timeout

    async def estimate_route(
        self,
        origin: tuple[float, float],
        destination: tuple[float, float],
        *,
        profile: str = "driving-car",
    ) -> dict[str, Any]:
        ors_profile = normalize_profile(profile)
        url = f"{self.base_url}/v2/directions/{ors_profile}"
        # ORS expects [lon, lat] ordering
        body = {"coordinates": [[origin[1], origin[0]], [destination[1], destination[0]]]}
        headers = {"Authorization": self.api_key, "Content-Type": "application/json"}

        own_client = self.http_client is None
        client = self.http_client or httpx.AsyncClient(timeout=self.timeout)
        try:
            resp = await client.post(url, json=body, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        finally:
            if own_client:
                await client.aclose()

        summary: dict[str, Any] | None = None
        if isinstance(data, dict):
            routes = data.get("routes")
            if isinstance(routes, list) and routes:
                summary = routes[0].get("summary") or {}
            elif isinstance(data.get("features"), list) and data["features"]:
                props = data["features"][0].get("properties") or {}
                summary = props.get("summary") or {}
        if not summary or summary.get("duration") is None:
            raise RouteError("Unexpected OpenRouteService response format.")

        dist_m = float(summary.get("distance") or 0.0)
        dur_s = float(summary.get("duration") or 0.0)
        return {
            "distance_km": round(dist_m / 1000.0, 2),
            "duration_minutes": max(1, round(dur_s / 60.0)),
            "profile": ors_profile,
            "provider": "openrouteservice",
        }


async def compute_route(
    origin: str | tuple[float, float] | list[float],
    destination: str | tuple[float, float] | list[float],
    *,
    profile: str = "driving-car",
    connectors: Any | None = None,
    api_key: str | None = None,
    http_client: httpx.AsyncClient | None = None,
    fallback_on_error: bool = True,
) -> dict[str, Any]:
    """Resolve origin & destination and compute travel distance/time via ORS or Haversine fallback."""
    orig_info = await resolve_coordinates(origin, connectors=connectors)
    dest_info = await resolve_coordinates(destination, connectors=connectors)
    orig_pt = (float(orig_info["lat"]), float(orig_info["lon"]))
    dest_pt = (float(dest_info["lat"]), float(dest_info["lon"]))

    key = (api_key if api_key is not None else os.environ.get("OPENROUTESERVICE_API_KEY", "")).strip()
    warning: str | None = None
    if key:
        ors = OpenRouteServiceClient(key, http_client=http_client)
        try:
            res = await ors.estimate_route(orig_pt, dest_pt, profile=profile)
        except Exception as exc:
            if not fallback_on_error:
                raise
            logger.warning("OpenRouteService request failed, falling back to Haversine: %s", exc)
            res = estimate_haversine_route(orig_pt, dest_pt, profile=profile)
            warning = str(exc)
    else:
        res = estimate_haversine_route(orig_pt, dest_pt, profile=profile)

    return {
        **res,
        "origin": orig_info,
        "destination": dest_info,
        **({"warning": warning} if warning else {}),
    }
