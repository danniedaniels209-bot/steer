"""Native Python entry point: adapt hosting environment before importing the application."""
from __future__ import annotations

import os

from sqlalchemy.engine import make_url

from steer.config import clean_env_value, sanitize_environ


def database_url(value: str, password: str | None = None) -> str:
    cleaned_url = clean_env_value("STEER_DATABASE_URL", value, aliases=("DATABASE_URL",))
    if not cleaned_url:
        raise ValueError("STEER_DATABASE_URL cannot be empty")
    cleaned_password: str | None = None
    if password is not None:
        pw = clean_env_value("STEER_DATABASE_PASSWORD", password, aliases=("DATABASE_PASSWORD",))
        cleaned_password = pw or None
    url = make_url(cleaned_url)
    if cleaned_password:
        # STEER_DATABASE_PASSWORD is pasted as-is; symbols such as $ + @ & are encoded here, not by hand.
        url = url.set(password=cleaned_password)
    if url.drivername in {"postgres", "postgresql", "postgresql+asyncpg"}:
        query = dict(url.query)
        # asyncpg accepts ssl=, whereas hosting dashboards commonly supply sslmode=.
        if "sslmode" in query:
            query.setdefault("ssl", query.pop("sslmode"))
        url = url.set(drivername="postgresql+asyncpg", query=query)
    return url.render_as_string(hide_password=False)


def main() -> None:
    # Clean copy-pasted KEY=VALUE lines, placeholder # comments, and stray whitespace/newlines across env vars.
    sanitize_environ(os.environ)
    raw_url = clean_env_value("STEER_DATABASE_URL", os.environ.get("STEER_DATABASE_URL"), aliases=("DATABASE_URL",))
    raw_password = os.environ.pop("STEER_DATABASE_PASSWORD", None)
    if raw_url:
        os.environ["STEER_DATABASE_URL"] = database_url(raw_url, raw_password)
    else:
        os.environ.pop("STEER_DATABASE_URL", None)
    public_base = clean_env_value("STEER_PUBLIC_BASE_URL", os.environ.get("STEER_PUBLIC_BASE_URL"))
    render_host = clean_env_value("RENDER_EXTERNAL_HOSTNAME", os.environ.get("RENDER_EXTERNAL_HOSTNAME"))
    if not public_base and render_host:
        os.environ["STEER_PUBLIC_BASE_URL"] = "https://" + render_host.removeprefix("https://").removeprefix("http://").strip("/")
    port_raw = clean_env_value("PORT", os.environ.get("PORT"), default="8000")
    port = int(port_raw)
    if not 1 <= port <= 65535:
        raise ValueError("PORT must be between 1 and 65535")
    host = clean_env_value("HOST", os.environ.get("HOST"), default="127.0.0.1")
    import uvicorn

    # One worker: scheduler and in-memory rate limits currently belong to one process.
    uvicorn.run("steer.api.server:app", host=host, port=port, workers=1,
                proxy_headers=False, ws_max_size=65536)


if __name__ == "__main__":
    main()
