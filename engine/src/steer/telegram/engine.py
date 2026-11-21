"""TelegramEngine: long-polling worker, notification adapter registration, and clean token-optional startup."""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
from typing import Any

from steer.config import clean_env_value

from . import service
from .client import TelegramAPIError, TelegramClient

logger = logging.getLogger(__name__)


def _error_status_code(exc: BaseException) -> int | None:
    if isinstance(exc, TelegramAPIError) and isinstance(exc.status_code, int):
        return exc.status_code
    resp = getattr(exc, "response", None)
    code = getattr(resp, "status_code", None)
    return code if isinstance(code, int) else None


class TelegramEngine:
    """Manages Telegram Bot API client, long-polling loop, and notification delivery adapter."""

    INITIAL_BACKOFF_S: float = 2.0
    MAX_BACKOFF_S: float = 300.0

    def __init__(self, app: Any) -> None:
        self.app = app
        self.client: TelegramClient | None = None
        self._stop_event: asyncio.Event | None = None
        self._poll_task: asyncio.Task | None = None
        self._auth_failed: bool = False

    def resolve_token(self) -> str:
        raw_setting = getattr(self.app.settings, "telegram_bot_token", "") or ""
        if raw_setting:
            cleaned_setting = clean_env_value(
                "STEER_TELEGRAM_BOT_TOKEN",
                raw_setting,
                aliases=("TELEGRAM_BOT_TOKEN", "telegram_bot_token"),
            )
            if cleaned_setting != raw_setting:
                try:
                    self.app.settings.telegram_bot_token = cleaned_setting
                except Exception:
                    pass
            if cleaned_setting:
                return cleaned_setting
        return clean_env_value("TELEGRAM_BOT_TOKEN", os.environ.get("TELEGRAM_BOT_TOKEN", ""))

    def register_support_owner_channel(self) -> None:
        """Register Telegram as an owner escalation channel on the support engine, if loaded."""
        support = self.app.engines.get("support")
        if support is None or not hasattr(support, "register_owner_channel"):
            return

        async def _send_owner(target: str, text: str) -> str | None:
            client = self.ensure_client()
            if client is None:
                return None
            res = await client.send_message(str(target), text)
            if isinstance(res, dict) and res.get("message_id") is not None:
                return str(res["message_id"])
            return None

        support.register_owner_channel("telegram", _send_owner)

    def ensure_client(self) -> TelegramClient | None:
        self.register_support_owner_channel()
        if self.client is not None:
            return self.client
        if self._auth_failed:
            return None
        token = self.resolve_token()
        if not token:
            return None
        self.client = TelegramClient(token)
        return self.client

    async def poll_once(self, *, timeout: int = 20, limit: int = 50) -> list[dict[str, Any]]:
        client = self.ensure_client()
        if client is None:
            return []

        async with self.app.db.session_factory() as s:
            offset = await service.get_poll_offset(s)

        updates = await client.get_updates(offset=offset, timeout=timeout, limit=limit)
        results: list[dict[str, Any]] = []
        max_uid: int | None = None
        for upd in updates:
            uid = upd.get("update_id")
            if isinstance(uid, int):
                max_uid = uid if max_uid is None else max(max_uid, uid)
            try:
                res = await service.process_update(self.app, client, upd)
                results.append(res)
            except Exception as exc:
                logger.exception("Error handling Telegram update %s: %s", uid, exc)

        if max_uid is not None:
            async with self.app.db.session_factory() as s:
                await service.set_poll_offset(s, max_uid + 1)
                await s.commit()

        return results

    async def _wait_backoff(self, delay: float) -> None:
        if self._stop_event is None:
            return
        try:
            await asyncio.wait_for(self._stop_event.wait(), timeout=delay)
        except asyncio.TimeoutError:
            pass

    async def _poll_loop(self) -> None:
        assert self._stop_event is not None
        failures = 0
        while not self._stop_event.is_set():
            try:
                await self.poll_once(timeout=20)
                failures = 0
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                status_code = _error_status_code(exc)
                if status_code in (401, 404):
                    self._auth_failed = True
                    logger.warning(
                        "Telegram polling stopped: bot token rejected by Telegram (HTTP %s).",
                        status_code,
                    )
                    self._stop_event.set()
                    break
                delay = min(self.MAX_BACKOFF_S, self.INITIAL_BACKOFF_S * (2 ** failures))
                failures += 1
                logger.warning("Telegram poll error (retrying in %.1fs): %s", delay, type(exc).__name__)
                await self._wait_backoff(delay)

    async def start(self) -> None:
        self._auth_failed = False
        try:
            async with self.app.db.session_factory() as s:
                deactivated = await service.deactivate_unverified_links(s)
                if deactivated:
                    await s.commit()
                    logger.warning("Deactivated %s unverified legacy TelegramLink row(s).", deactivated)
        except Exception as exc:
            logger.debug("Skipping legacy TelegramLink check on startup: %s", exc)
        self.register_support_owner_channel()
        token = self.resolve_token()
        if not token and self.client is None:
            logger.info("Telegram bot token not set; long-polling worker idle.")
            return
        client = self.ensure_client()
        if client is None:
            logger.info("Telegram bot token not set; long-polling worker idle.")
            return
        if self._poll_task is not None and not self._poll_task.done():
            return
        self._stop_event = asyncio.Event()
        self._poll_task = asyncio.create_task(self._poll_loop(), name="steer-telegram-poll")

    async def stop(self) -> None:
        if self._stop_event is not None:
            self._stop_event.set()
        if self._poll_task is not None:
            self._poll_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._poll_task
            self._poll_task = None
        if self.client is not None:
            await self.client.aclose()


def build(app: Any) -> TelegramEngine:
    engine = TelegramEngine(app)
    app.engines["telegram"] = engine

    notif_engine = app.engines.get("notifications")
    if notif_engine is not None and hasattr(notif_engine, "set_adapter"):
        prev_adapter = getattr(notif_engine, "adapter", None)
        if not isinstance(prev_adapter, service.TelegramNotificationAdapter):
            notif_engine.set_adapter(
                service.TelegramNotificationAdapter(
                    app,
                    client_getter=engine.ensure_client,
                    inner=prev_adapter,
                )
            )

    return engine
