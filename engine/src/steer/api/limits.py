"""Server-wide request size cap (pure ASGI, so it also covers streamed/chunked uploads).

Any request body larger than STEER_MAX_BODY_MB (default 40 MB) is refused with 413 before it is fully read into memory.
Individual routes keep their own smaller limits (audio, images, documents).
"""

from __future__ import annotations

import json
import os


class BodyTooLarge(Exception):
    pass


class BodySizeLimit:
    def __init__(self, app, max_bytes: int | None = None) -> None:
        self.app = app
        self.max_bytes = max_bytes or int(float(os.environ.get("STEER_MAX_BODY_MB", "40")) * 1024 * 1024)

    async def _reject(self, send, limit: int) -> None:
        body = json.dumps({"detail": f"That upload is too big (limit {limit // (1024 * 1024)} MB)."}).encode()
        await send({"type": "http.response.start", "status": 413,
                    "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        max_bytes = self.max_bytes
        for name, value in scope.get("headers", []):
            if name == b"content-length":
                try:
                    if int(value) > max_bytes:
                        return await self._reject(send, max_bytes)
                except ValueError:
                    return await self._reject(send, max_bytes)
        seen = 0
        started = False

        async def limited_receive():
            nonlocal seen
            message = await receive()
            if message["type"] == "http.request":
                seen += len(message.get("body", b""))
                if seen > max_bytes:
                    raise BodyTooLarge()
            return message

        async def tracking_send(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except BodyTooLarge:
            if not started:
                await self._reject(send, max_bytes)
