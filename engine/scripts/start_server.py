"""Native Python entry point: adapt hosting environment before importing the application."""
from __future__ import annotations

import os

from sqlalchemy.engine import make_url


def database_url(value: str) -> str:
    url = make_url(value)
    if url.drivername in {"postgres", "postgresql", "postgresql+asyncpg"}:
        query = dict(url.query)
        # asyncpg accepts ssl=, whereas hosting dashboards commonly supply sslmode=.
        if "sslmode" in query:
            query.setdefault("ssl", query.pop("sslmode"))
        url = url.set(drivername="postgresql+asyncpg", query=query)
    return url.render_as_string(hide_password=False)


def main() -> None:
    raw_url = os.environ.get("STEER_DATABASE_URL")
    if raw_url:
        os.environ["STEER_DATABASE_URL"] = database_url(raw_url)
    if not os.environ.get("STEER_PUBLIC_BASE_URL") and os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
        os.environ["STEER_PUBLIC_BASE_URL"] = "https://" + os.environ["RENDER_EXTERNAL_HOSTNAME"]
    port = int(os.environ.get("PORT", "8000"))
    if not 1 <= port <= 65535:
        raise ValueError("PORT must be between 1 and 65535")
    import uvicorn

    # One worker: scheduler and in-memory rate limits currently belong to one process.
    uvicorn.run("steer.api.server:app", host=os.environ.get("HOST", "127.0.0.1"), port=port, workers=1,
                proxy_headers=False, ws_max_size=65536)


if __name__ == "__main__":
    main()
