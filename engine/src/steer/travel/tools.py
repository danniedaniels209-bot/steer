"""Agent tools for the travel engine."""

from __future__ import annotations

from typing import Any

from steer.agent.tools import Permission, ToolContext, ToolInputError, ToolRegistry

from . import adapters, service


def register_tools(registry: ToolRegistry, app: Any) -> None:
    @registry.tool(
        "travel_trip_create",
        "Create a trip with destination, dates, weather forecast lookup, auto-generated packing list, and departure watch rule.",
        {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "destination": {"type": "string"},
                "start_date": {"type": "string", "description": "ISO date or timestamp (e.g. 2026-12-01)"},
                "end_date": {"type": "string"},
                "origin": {"type": "string"},
                "notes": {"type": "string"},
                "fetch_weather": {"type": "boolean"},
                "auto_packing": {"type": "boolean"},
            },
            "required": ["title", "destination", "start_date"],
        },
        permission=Permission.AUTO,
        engine="travel",
    )
    async def travel_trip_create(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        connectors = ctx.app.engines.get("connectors")
        try:
            return await service.create_trip(
                ctx.session,
                ctx.user_id,
                str(args.get("title") or ""),
                str(args.get("destination") or ""),
                str(args.get("start_date") or ""),
                end_date=args.get("end_date"),
                origin=args.get("origin"),
                notes=args.get("notes"),
                connectors=connectors,
                fetch_weather=bool(args.get("fetch_weather", True)),
                auto_packing=bool(args.get("auto_packing", True)),
            )
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "travel_trip_list",
        "List the user's trips or get full details (itinerary + packing list) for a specific trip_id.",
        {
            "type": "object",
            "properties": {
                "trip_id": {"type": "string"},
                "status": {"type": "string", "enum": ["planned", "active", "completed", "cancelled"]},
            },
        },
        permission=Permission.AUTO,
        engine="travel",
    )
    async def travel_trip_list(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        trip_id = str(args.get("trip_id") or "").strip()
        if trip_id:
            details = await service.get_trip_details(ctx.session, ctx.user_id, trip_id)
            if details is None:
                raise ToolInputError(f"Trip '{trip_id}' not found.")
            return details
        trips = await service.list_trips(ctx.session, ctx.user_id, status=args.get("status"))
        return {"trips": [t.to_dict() for t in trips], "count": len(trips)}

    @registry.tool(
        "travel_itinerary_add",
        "Add a flight, train, hotel, meeting, or activity to a trip itinerary and optionally mirror it to calendar.",
        {
            "type": "object",
            "properties": {
                "trip_id": {"type": "string"},
                "title": {"type": "string"},
                "starts_at": {"type": "string"},
                "ends_at": {"type": "string"},
                "category": {"type": "string", "enum": ["flight", "train", "lodging", "meeting", "transit", "activity"]},
                "location": {"type": "string"},
                "booking_ref": {"type": "string"},
                "notes": {"type": "string"},
                "sync_to_calendar": {"type": "boolean"},
            },
            "required": ["trip_id", "title", "starts_at"],
        },
        permission=Permission.AUTO,
        engine="travel",
    )
    async def travel_itinerary_add(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        try:
            item = await service.add_itinerary_item(
                ctx.session,
                ctx.user_id,
                str(args.get("trip_id") or ""),
                str(args.get("title") or ""),
                str(args.get("starts_at") or ""),
                ends_at=args.get("ends_at"),
                category=str(args.get("category") or "activity"),
                location=args.get("location"),
                booking_ref=args.get("booking_ref"),
                notes=args.get("notes"),
                sync_to_calendar=bool(args.get("sync_to_calendar", True)),
            )
            return {"item": item.to_dict()}
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "travel_packing_update",
        "Add an item to a trip's packing list or mark an existing packing item packed/unpacked.",
        {
            "type": "object",
            "properties": {
                "trip_id": {"type": "string"},
                "item_id": {"type": "string"},
                "name": {"type": "string"},
                "category": {"type": "string"},
                "quantity": {"type": "integer", "minimum": 1},
                "packed": {"type": "boolean"},
            },
        },
        permission=Permission.AUTO,
        engine="travel",
    )
    async def travel_packing_update(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        item_id = str(args.get("item_id") or "").strip()
        try:
            if item_id:
                item = await service.toggle_packing_item(
                    ctx.session, ctx.user_id, item_id, packed=bool(args.get("packed", True))
                )
                return {"item": item.to_dict()}
            trip_id = str(args.get("trip_id") or "").strip()
            name = str(args.get("name") or "").strip()
            if not trip_id or not name:
                raise ToolInputError("Provide either item_id or both trip_id and name.")
            item = await service.add_packing_item(
                ctx.session,
                ctx.user_id,
                trip_id,
                name,
                category=str(args.get("category") or "essentials"),
                quantity=int(args.get("quantity") or 1),
            )
            return {"item": item.to_dict()}
        except ValueError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "travel_route",
        "Estimate distance and travel time between two addresses or coordinates using OpenRouteService or deterministic fallback.",
        {
            "type": "object",
            "properties": {
                "origin": {"type": "string", "description": "Address/city name or 'lat,lon'"},
                "destination": {"type": "string", "description": "Address/city name or 'lat,lon'"},
                "profile": {"type": "string", "enum": ["driving-car", "foot-walking", "cycling-regular", "transit"]},
            },
            "required": ["origin", "destination"],
        },
        permission=Permission.AUTO,
        engine="travel",
    )
    async def travel_route(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        connectors = ctx.app.engines.get("connectors")
        try:
            return await adapters.compute_route(
                str(args.get("origin") or ""),
                str(args.get("destination") or ""),
                profile=str(args.get("profile") or "driving-car"),
                connectors=connectors,
            )
        except adapters.RouteError as exc:
            raise ToolInputError(str(exc)) from exc

    @registry.tool(
        "travel_leave_now_check",
        "Check upcoming calendar events with locations, estimate travel time, create watch rules, and fire 'leave now' alerts if due.",
        {
            "type": "object",
            "properties": {
                "origin": {"type": "string"},
                "buffer_minutes": {"type": "integer", "minimum": 0, "maximum": 120},
                "window_hours": {"type": "integer", "minimum": 1, "maximum": 48},
                "profile": {"type": "string"},
            },
        },
        permission=Permission.AUTO,
        engine="travel",
    )
    async def travel_leave_now_check(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
        notif_engine = ctx.app.engines.get("notifications")
        adapter = getattr(notif_engine, "adapter", None)
        connectors = ctx.app.engines.get("connectors")
        alerts = await service.check_calendar_leave_now(
            ctx.session,
            ctx.user_id,
            default_origin=args.get("origin"),
            buffer_minutes=int(args.get("buffer_minutes") or 10),
            window_hours=int(args.get("window_hours") or 6),
            profile=str(args.get("profile") or "driving-car"),
            connectors=connectors,
            adapter=adapter,
        )
        return {"alerts": alerts, "count": len(alerts)}
