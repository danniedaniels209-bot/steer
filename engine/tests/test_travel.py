"""Tests for steer.travel: weather-aware packing, ORS/Haversine routing, calendar sync, leave-now watchers, and API."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest
import respx

from steer.calendar import service as calendar_service
from steer.travel import adapters, service
from tests.conftest import USER, reply, tool_call


class _FakeConnectors:
    async def geocode(self, place: str) -> dict:
        if "london" in place.lower():
            return {"name": "London", "country": "UK", "lat": 51.5074, "lon": -0.1278, "timezone": "Europe/London"}
        if "paris" in place.lower():
            return {"name": "Paris", "country": "France", "lat": 48.8566, "lon": 2.3522, "timezone": "Europe/Paris"}
        return {"name": place, "country": "Test", "lat": 52.0, "lon": 0.0, "timezone": "UTC"}

    async def weather(self, place: str, days: int = 5) -> dict:
        return {
            "location": {"name": place, "lat": 51.5074, "lon": -0.1278},
            "days": [
                {
                    "date": "2026-12-01",
                    "summary": "Light rain",
                    "temp_max_c": 11.0,
                    "temp_min_c": 6.0,
                    "rain_mm": 4.5,
                    "rain_chance_pct": 80.0,
                    "wind_max_kmh": 22.0,
                }
            ][:days],
        }


class _MemoryAdapter:
    def __init__(self) -> None:
        self.deliveries: list = []

    async def deliver(self, notification) -> None:
        self.deliveries.append(notification)


@pytest.mark.asyncio
async def test_trip_weather_packing_itinerary_calendar_sync_and_api(app, client, fake_gateway) -> None:
    await app.engines["scheduler"].stop()
    app.engines["connectors"] = _FakeConnectors()

    resp = await client.post(
        "/v1/travel/trips",
        json={
            "title": "London Conference",
            "destination": "London",
            "origin": "51.4000,-0.2000",
            "start_date": "2026-12-01",
            "end_date": "2026-12-03",
        },
    )
    assert resp.status_code == 200, resp.text
    created = resp.json()
    trip_id = created["trip"]["id"]
    packing_names = {p["name"] for p in created["packing_items"]}
    assert "Compact umbrella" in packing_names
    assert "Waterproof rain jacket" in packing_names
    assert "Warm coat / insulated jacket" in packing_names
    assert created["watch_id"] is not None

    # Add itinerary item -> syncs to CalendarEvent automatically
    it_resp = await client.post(
        f"/v1/travel/trips/{trip_id}/itinerary",
        json={
            "title": "Keynote Talk",
            "category": "meeting",
            "location": "ExCeL London",
            "starts_at": "2026-12-02T10:00:00Z",
        },
    )
    assert it_resp.status_code == 200, it_resp.text
    assert it_resp.json()["calendar_event_id"] is not None

    # Toggle packing item packed
    first_item_id = created["packing_items"][0]["id"]
    tog_resp = await client.patch(f"/v1/travel/packing/{first_item_id}", json={"packed": True})
    assert tog_resp.status_code == 200
    assert tog_resp.json()["packed"] is True

    # Inspect details via API
    det_resp = await client.get(f"/v1/travel/trips/{trip_id}")
    assert det_resp.status_code == 200
    assert len(det_resp.json()["itinerary"]) == 1

    # Agent tool route call using coordinates
    fake_gateway.script = [
        reply(
            tool_calls=[
                tool_call(
                    "travel_route",
                    {"origin": "51.5000,-0.1000", "destination": "51.5500,-0.1500", "profile": "driving-car"},
                )
            ]
        ),
        reply("Estimated drive is ready."),
    ]
    run_res = await app.runtime.run(USER, "How long to drive from 51.5000,-0.1000 to 51.5500,-0.1500?")
    assert run_res.status == "completed"


@pytest.mark.asyncio
async def test_openrouteservice_respx_fallback_and_leave_now_alerts(app, monkeypatch) -> None:
    await app.engines["scheduler"].stop()
    monkeypatch.delenv("OPENROUTESERVICE_API_KEY", raising=False)

    # 1) Deterministic Haversine fallback when ORS key is absent
    fallback = await adapters.compute_route("51.5000,-0.1000", "51.6000,-0.1000", profile="driving-car")
    assert fallback["provider"] == "haversine_fallback"
    assert fallback["distance_km"] > 10.0
    assert fallback["duration_minutes"] >= 10

    # 2) Mocked OpenRouteService API via respx
    with respx.mock(assert_all_called=True) as mock_router:
        mock_router.post("https://api.openrouteservice.org/v2/directions/driving-car").mock(
            return_value=httpx.Response(
                200,
                json={"routes": [{"summary": {"distance": 18500.0, "duration": 2100.0}}]},  # 18.5 km, 35 min
            )
        )
        ors_res = await adapters.compute_route(
            "51.5000,-0.1000",
            "51.5150,-0.0900",
            profile="driving-car",
            api_key="test-ors-key",
        )
        assert ors_res["provider"] == "openrouteservice"
        assert ors_res["distance_km"] == 18.5
        assert ors_res["duration_minutes"] == 35

    # 3) Calendar + travel time 'leave now' alerts and watcher rules
    ref_now = datetime(2026, 11, 20, 9, 0, tzinfo=timezone.utc)
    cap = _MemoryAdapter()
    async with app.db.session_factory() as s:
        # Starts in 40 min; 35 min ORS travel + 10 min buffer = 45 min -> leave now!
        await calendar_service.create_event(
            s,
            USER,
            "Client Lunch",
            ref_now + timedelta(minutes=40),
            ref_now + timedelta(minutes=100),
            location="51.5150,-0.0900",
        )
        # Starts in 3 hours -> should create WatchRule for leave_at without immediate fire
        await calendar_service.create_event(
            s,
            USER,
            "Board Workshop",
            ref_now + timedelta(hours=3),
            ref_now + timedelta(hours=4),
            location="51.5200,-0.0800",
        )
        await s.commit()

    with respx.mock(assert_all_called=True) as mock_router:
        mock_router.post("https://api.openrouteservice.org/v2/directions/driving-car").mock(
            return_value=httpx.Response(
                200,
                json={"routes": [{"summary": {"distance": 18500.0, "duration": 2100.0}}]},
            )
        )
        async with app.db.session_factory() as s:
            alerts = await service.check_calendar_leave_now(
                s,
                USER,
                default_origin="51.5000,-0.1000",
                buffer_minutes=10,
                window_hours=6,
                api_key="test-ors-key",
                adapter=cap,
                now=ref_now,
            )
            await s.commit()

    by_title = {a["title"]: a for a in alerts}
    assert by_title["Client Lunch"]["triggered_now"] is True
    assert by_title["Client Lunch"]["travel_minutes"] == 35
    assert by_title["Board Workshop"]["triggered_now"] is False
    assert by_title["Board Workshop"]["watch_id"] is not None
    assert len(cap.deliveries) == 1
    assert "Client Lunch" in cap.deliveries[0].title

    # Re-running at the same instant should NOT duplicate the immediate notification
    async with app.db.session_factory() as s:
        alerts_2 = await service.check_calendar_leave_now(
            s,
            USER,
            default_origin="51.5000,-0.1000",
            buffer_minutes=10,
            window_hours=6,
            adapter=cap,
            now=ref_now,
        )
        await s.commit()
    assert all(not a["triggered_now"] for a in alerts_2)
    assert len(cap.deliveries) == 1


@pytest.mark.asyncio
async def test_travel_g4_input_bounds(client):
    assert (
        await client.post(
            "/v1/travel/trips",
            json={"title": "T" * 201, "destination": "Paris", "start_date": "2026-12-01"},
        )
    ).status_code == 422
    assert (
        await client.post(
            "/v1/travel/trips",
            json={"title": "Work Trip", "destination": "Paris", "start_date": "2026-12-01", "notes": "n" * 5001},
        )
    ).status_code == 422
