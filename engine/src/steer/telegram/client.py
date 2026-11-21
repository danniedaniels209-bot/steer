"""Async Telegram Bot API client using httpx."""

from __future__ import annotations

from typing import Any

import httpx


class TelegramAPIError(RuntimeError):
    """Raised when the Telegram Bot API returns an HTTP or ok=false error."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


MAX_TELEGRAM_MEDIA_BYTES = 25 * 1024 * 1024


def chunk_telegram_text(text: str, *, limit: int = 4000) -> list[str]:
    clean = (text or "").strip()
    if not clean:
        return ["(empty response)"]
    if len(clean) <= limit:
        return [clean]
    chunks: list[str] = []
    start = 0
    while start < len(clean):
        end = min(len(clean), start + limit)
        if end < len(clean):
            split_at = clean.rfind("\n", start + limit // 2, end)
            if split_at == -1:
                split_at = clean.rfind(" ", start + limit // 2, end)
            if split_at > start:
                end = split_at
        chunks.append(clean[start:end].strip())
        start = end
    return [c for c in chunks if c]


class TelegramClient:
    """Thin async wrapper around the free Telegram Bot HTTP API."""

    def __init__(
        self,
        bot_token: str,
        *,
        base_url: str = "https://api.telegram.org",
        http_client: httpx.AsyncClient | None = None,
        timeout: float = 35.0,
    ) -> None:
        token = bot_token.strip()
        if not token:
            raise ValueError("Telegram bot token cannot be empty.")
        self.bot_token = token
        self.base_url = base_url.rstrip("/")
        self._external_client = http_client
        self._own_client: httpx.AsyncClient | None = None
        self.timeout = timeout

    def _client(self) -> httpx.AsyncClient:
        if self._external_client is not None:
            return self._external_client
        if self._own_client is None or self._own_client.is_closed:
            self._own_client = httpx.AsyncClient(timeout=self.timeout)
        return self._own_client

    async def aclose(self) -> None:
        if self._own_client is not None and not self._own_client.is_closed:
            await self._own_client.aclose()
            self._own_client = None

    async def _call(self, method: str, payload: dict[str, Any] | None = None) -> Any:
        url = f"{self.base_url}/bot{self.bot_token}/{method}"
        resp = await self._client().post(url, json=payload or {})
        resp.raise_for_status()
        data = resp.json()
        if not isinstance(data, dict) or not data.get("ok"):
            desc = data.get("description") if isinstance(data, dict) else "unknown error"
            code = data.get("error_code") if isinstance(data, dict) and isinstance(data.get("error_code"), int) else None
            raise TelegramAPIError(f"Telegram API {method} failed: {desc}", status_code=code)
        return data.get("result")

    async def get_updates(
        self,
        *,
        offset: int | None = None,
        timeout: int = 20,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        payload: dict[str, Any] = {
            "timeout": timeout,
            "limit": limit,
            "allowed_updates": ["message", "callback_query"],
        }
        if offset is not None:
            payload["offset"] = offset
        res = await self._call("getUpdates", payload)
        return list(res) if isinstance(res, list) else []

    async def send_message(
        self,
        chat_id: str | int,
        text: str,
        *,
        reply_markup: dict[str, Any] | None = None,
        parse_mode: str | None = None,
    ) -> dict[str, Any]:
        chunks = chunk_telegram_text(text)
        last_result: dict[str, Any] = {}
        for idx, chunk in enumerate(chunks):
            payload: dict[str, Any] = {"chat_id": chat_id, "text": chunk}
            if parse_mode:
                payload["parse_mode"] = parse_mode
            if reply_markup is not None and idx == len(chunks) - 1:
                payload["reply_markup"] = reply_markup
            res = await self._call("sendMessage", payload)
            if isinstance(res, dict):
                last_result = res
        return last_result

    async def edit_message_reply_markup(
        self,
        chat_id: str | int,
        message_id: int,
        *,
        reply_markup: dict[str, Any] | None = None,
    ) -> Any:
        payload: dict[str, Any] = {"chat_id": chat_id, "message_id": message_id}
        if reply_markup is not None:
            payload["reply_markup"] = reply_markup
        return await self._call("editMessageReplyMarkup", payload)

    async def answer_callback_query(
        self,
        callback_query_id: str,
        *,
        text: str | None = None,
        show_alert: bool = False,
    ) -> Any:
        payload: dict[str, Any] = {"callback_query_id": callback_query_id, "show_alert": show_alert}
        if text:
            payload["text"] = text[:200]
        return await self._call("answerCallbackQuery", payload)

    async def get_file(self, file_id: str) -> dict[str, Any]:
        res = await self._call("getFile", {"file_id": file_id})
        return res if isinstance(res, dict) else {}

    async def download_file(self, file_path: str, *, max_bytes: int = MAX_TELEGRAM_MEDIA_BYTES) -> bytes:
        clean = str(file_path or "").lstrip("/")
        if not clean:
            raise ValueError("Missing Telegram file_path.")
        url = f"{self.base_url}/file/bot{self.bot_token}/{clean}"
        chunks = bytearray()
        async with self._client().stream("GET", url) as resp:
            resp.raise_for_status()
            raw_len = resp.headers.get("content-length")
            if raw_len is not None:
                try:
                    size_hdr = int(raw_len)
                except ValueError:
                    size_hdr = None
                if size_hdr is not None and size_hdr > max_bytes:
                    raise ValueError(f"Telegram media file exceeds {max_bytes} byte limit.")
            async for chunk in resp.aiter_bytes():
                if len(chunks) + len(chunk) > max_bytes:
                    raise ValueError(f"Telegram media file exceeds {max_bytes} byte limit.")
                chunks.extend(chunk)
        return bytes(chunks)
