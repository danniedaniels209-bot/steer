"""External calendar adapter interfaces, Google Calendar adapter, and Microsoft Graph skeleton."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Protocol
from urllib.parse import quote

import httpx

from steer.calendar.credentials import is_encrypted_token, open_calendar_token
from steer.calendar.models import ExternalCalendarAccount
from steer.db import new_id


def _bearer_token(account: ExternalCalendarAccount) -> str:
    raw = account.access_token
    if is_encrypted_token(raw):
        return open_calendar_token(
            raw,
            user_id=account.user_id,
            account_id=account.id,
            field="access_token",
        )
    return raw


def _parse_iso_dt(value: str | None, *, fallback: datetime | None = None) -> tuple[datetime, bool]:
    """Parse an ISO datetime or YYYY-MM-DD date string, returning (utc_dt, is_all_day)."""
    if not value:
        if fallback is not None:
            return fallback, False
        raise ValueError("Missing calendar timestamp")
    clean = value.strip()
    if len(clean) == 10 and clean[4] == "-" and clean[7] == "-":
        dt = datetime.strptime(clean, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return dt, True
    dt = datetime.fromisoformat(clean.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc), False


class ExternalCalendarAdapter(Protocol):
    """Protocol implemented by external calendar providers."""

    provider: str

    async def list_events(
        self,
        account: ExternalCalendarAccount,
        *,
        time_min: datetime,
        time_max: datetime,
    ) -> list[dict[str, Any]]:
        ...

    async def create_event(
        self,
        account: ExternalCalendarAccount,
        event: dict[str, Any],
    ) -> dict[str, Any]:
        ...

    async def watch_calendar(
        self,
        account: ExternalCalendarAccount,
        *,
        webhook_url: str,
        channel_id: str | None = None,
    ) -> dict[str, Any]:
        ...


class GoogleCalendarAdapter:
    """Google Calendar REST v3 adapter using user-stored OAuth Bearer tokens."""

    provider = "google"
    base_url = "https://www.googleapis.com/calendar/v3"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    def _headers(self, account: ExternalCalendarAccount) -> dict[str, str]:
        return {"Authorization": f"Bearer {_bearer_token(account)}"}

    async def list_events(
        self,
        account: ExternalCalendarAccount,
        *,
        time_min: datetime,
        time_max: datetime,
    ) -> list[dict[str, Any]]:
        cal_id = quote(account.calendar_id or "primary", safe="")
        url = f"{self.base_url}/calendars/{cal_id}/events"
        params = {
            "timeMin": time_min.astimezone(timezone.utc).isoformat(),
            "timeMax": time_max.astimezone(timezone.utc).isoformat(),
            "singleEvents": "true",
            "orderBy": "startTime",
        }
        if self._client is not None:
            resp = await self._client.get(url, headers=self._headers(account), params=params)
        else:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(url, headers=self._headers(account), params=params)
        resp.raise_for_status()
        payload = resp.json()

        normalized: list[dict[str, Any]] = []
        for item in payload.get("items", []):
            start_obj = item.get("start") or {}
            end_obj = item.get("end") or {}
            start_dt, all_day = _parse_iso_dt(start_obj.get("dateTime") or start_obj.get("date"))
            end_dt, _ = _parse_iso_dt(
                end_obj.get("dateTime") or end_obj.get("date"),
                fallback=start_dt + timedelta(hours=1),
            )
            normalized.append(
                {
                    "external_event_id": item.get("id"),
                    "calendar_id": account.calendar_id or "primary",
                    "title": item.get("summary") or "(No title)",
                    "description": item.get("description"),
                    "location": item.get("location"),
                    "starts_at": start_dt,
                    "ends_at": end_dt,
                    "all_day": all_day,
                    "timezone": start_obj.get("timeZone") or "UTC",
                    "status": "cancelled" if item.get("status") == "cancelled" else "confirmed",
                    "busy": item.get("transparency") != "transparent",
                }
            )
        return normalized

    async def create_event(
        self,
        account: ExternalCalendarAccount,
        event: dict[str, Any],
    ) -> dict[str, Any]:
        cal_id = quote(account.calendar_id or "primary", safe="")
        url = f"{self.base_url}/calendars/{cal_id}/events"
        starts_at: datetime = event["starts_at"]
        ends_at: datetime = event["ends_at"]
        tz_name = str(event.get("timezone") or "UTC")

        if event.get("all_day"):
            start_body: dict[str, str] = {"date": starts_at.date().isoformat()}
            end_body: dict[str, str] = {"date": ends_at.date().isoformat()}
        else:
            start_body = {"dateTime": starts_at.astimezone(timezone.utc).isoformat(), "timeZone": tz_name}
            end_body = {"dateTime": ends_at.astimezone(timezone.utc).isoformat(), "timeZone": tz_name}

        body: dict[str, Any] = {
            "summary": event["title"],
            "start": start_body,
            "end": end_body,
        }
        if event.get("description"):
            body["description"] = event["description"]
        if event.get("location"):
            body["location"] = event["location"]

        if self._client is not None:
            resp = await self._client.post(url, headers=self._headers(account), json=body)
        else:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=self._headers(account), json=body)
        resp.raise_for_status()
        return resp.json()

    async def watch_calendar(
        self,
        account: ExternalCalendarAccount,
        *,
        webhook_url: str,
        channel_id: str | None = None,
    ) -> dict[str, Any]:
        """Push watch stub calling Google Calendar events.watch."""
        cal_id = quote(account.calendar_id or "primary", safe="")
        url = f"{self.base_url}/calendars/{cal_id}/events/watch"
        cid = channel_id or f"steer-{new_id()}"
        body = {
            "id": cid,
            "type": "web_hook",
            "address": webhook_url,
        }
        if self._client is not None:
            resp = await self._client.post(url, headers=self._headers(account), json=body)
        else:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=self._headers(account), json=body)
        resp.raise_for_status()
        data = resp.json()
        return {
            "provider": self.provider,
            "channel_id": data.get("id") or cid,
            "resource_id": data.get("resourceId"),
            "expiration": data.get("expiration"),
        }


class MicrosoftGraphCalendarAdapter:
    """Microsoft Graph Calendar adapter skeleton targeting /me/calendarView and /me/events."""

    provider = "microsoft"
    base_url = "https://graph.microsoft.com/v1.0"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    def _headers(self, account: ExternalCalendarAccount) -> dict[str, str]:
        return {"Authorization": f"Bearer {_bearer_token(account)}"}

    async def list_events(
        self,
        account: ExternalCalendarAccount,
        *,
        time_min: datetime,
        time_max: datetime,
    ) -> list[dict[str, Any]]:
        url = f"{self.base_url}/me/calendarView"
        params = {
            "startDateTime": time_min.astimezone(timezone.utc).isoformat(),
            "endDateTime": time_max.astimezone(timezone.utc).isoformat(),
        }
        if self._client is not None:
            resp = await self._client.get(url, headers=self._headers(account), params=params)
        else:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(url, headers=self._headers(account), params=params)
        resp.raise_for_status()
        payload = resp.json()
        normalized: list[dict[str, Any]] = []
        for item in payload.get("value", []):
            start_obj = item.get("start") or {}
            end_obj = item.get("end") or {}
            start_dt, _ = _parse_iso_dt(start_obj.get("dateTime"))
            end_dt, _ = _parse_iso_dt(end_obj.get("dateTime"), fallback=start_dt + timedelta(hours=1))
            loc = item.get("location") or {}
            normalized.append(
                {
                    "external_event_id": item.get("id"),
                    "calendar_id": account.calendar_id or "primary",
                    "title": item.get("subject") or "(No title)",
                    "description": (item.get("bodyPreview") or None),
                    "location": loc.get("displayName") if isinstance(loc, dict) else None,
                    "starts_at": start_dt,
                    "ends_at": end_dt,
                    "all_day": bool(item.get("isAllDay", False)),
                    "timezone": start_obj.get("timeZone") or "UTC",
                    "status": "cancelled" if item.get("isCancelled") else "confirmed",
                    "busy": item.get("showAs") != "free",
                }
            )
        return normalized

    async def create_event(
        self,
        account: ExternalCalendarAccount,
        event: dict[str, Any],
    ) -> dict[str, Any]:
        url = f"{self.base_url}/me/events"
        tz_name = str(event.get("timezone") or "UTC")
        body: dict[str, Any] = {
            "subject": event["title"],
            "start": {"dateTime": event["starts_at"].astimezone(timezone.utc).isoformat(), "timeZone": tz_name},
            "end": {"dateTime": event["ends_at"].astimezone(timezone.utc).isoformat(), "timeZone": tz_name},
            "isAllDay": bool(event.get("all_day", False)),
        }
        if event.get("location"):
            body["location"] = {"displayName": event["location"]}
        if event.get("description"):
            body["body"] = {"contentType": "text", "content": event["description"]}
        if self._client is not None:
            resp = await self._client.post(url, headers=self._headers(account), json=body)
        else:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=self._headers(account), json=body)
        resp.raise_for_status()
        return resp.json()

    async def watch_calendar(
        self,
        account: ExternalCalendarAccount,
        *,
        webhook_url: str,
        channel_id: str | None = None,
    ) -> dict[str, Any]:
        """Create a Microsoft Graph change notification subscription via /subscriptions."""
        url = f"{self.base_url}/subscriptions"
        cid = channel_id or f"steer-ms-{new_id()}"
        expiration = (datetime.now(timezone.utc) + timedelta(days=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
        body = {
            "changeType": "created,updated,deleted",
            "notificationUrl": webhook_url,
            "resource": "/me/events",
            "expirationDateTime": expiration,
            "clientState": cid,
        }
        if self._client is not None:
            resp = await self._client.post(url, headers=self._headers(account), json=body)
        else:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=self._headers(account), json=body)
        resp.raise_for_status()
        data = resp.json()
        return {
            "provider": self.provider,
            "subscription_id": data.get("id") or cid,
            "channel_id": data.get("clientState") or cid,
            "resource": data.get("resource") or "/me/events",
            "notification_url": data.get("notificationUrl") or webhook_url,
            "expiration": data.get("expirationDateTime") or expiration,
        }
