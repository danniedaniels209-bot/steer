"""The database password can be given on its own and is encoded for the URL automatically."""
import importlib.util
import logging
from pathlib import Path

from sqlalchemy.engine import make_url

from steer.auth.config import AuthSettings
from steer.config import Settings

spec = importlib.util.spec_from_file_location("start_server", Path(__file__).resolve().parents[1] / "scripts" / "start_server.py")
start_server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(start_server)


def test_separate_password_with_symbols_round_trips():
    tricky = "a$b+c_d@e&f#g/h"
    out = start_server.database_url("postgresql://postgres.ref:[YOUR-DATABASE-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres", tricky)
    url = make_url(out)
    assert url.drivername == "postgresql+asyncpg"
    assert url.password == tricky
    assert url.host == "aws-1-eu-west-1.pooler.supabase.com" and url.port == 5432 and url.username == "postgres.ref"


def test_url_without_separate_password_is_unchanged_apart_from_driver():
    url = make_url(start_server.database_url("postgres://u:p@h:5432/db?sslmode=require"))
    assert url.drivername == "postgresql+asyncpg" and url.password == "p" and url.query.get("ssl") == "require"


def test_stray_newline_from_copy_paste_is_ignored(monkeypatch):
    seen = {}
    monkeypatch.setenv("STEER_DATABASE_URL", "postgresql://u:p@h:5432/postgres\n")
    monkeypatch.setattr("uvicorn.run", lambda *a, **k: seen.update(url=start_server.os.environ["STEER_DATABASE_URL"]))
    start_server.main()
    assert make_url(seen["url"]).database == "postgres"


def test_pasted_whole_line_prefix_and_placeholder_comments_are_cleaned_with_one_warning_never_value(monkeypatch, caplog):
    seen = {}
    monkeypatch.setenv("STEER_DATABASE_URL", "  STEER_DATABASE_URL=postgresql://u:placeholder@h:5432/postgres?sslmode=require \n")
    monkeypatch.setenv("STEER_DATABASE_PASSWORD", "STEER_DATABASE_PASSWORD=super-secret-db-pass-999\n")
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_TOKEN=123456:secret-tg-token-xyz\n")
    monkeypatch.setenv("STEER_UPDATES_PUBLIC_KEY", "# paste PEM public key here")
    monkeypatch.setattr(
        "uvicorn.run",
        lambda *a, **k: seen.update(
            url=start_server.os.environ.get("STEER_DATABASE_URL"),
            tg=start_server.os.environ.get("TELEGRAM_BOT_TOKEN"),
            pub=start_server.os.environ.get("STEER_UPDATES_PUBLIC_KEY"),
        ),
    )

    with caplog.at_level(logging.WARNING):
        start_server.main()

    url = make_url(seen["url"])
    assert url.drivername == "postgresql+asyncpg"
    assert url.password == "super-secret-db-pass-999"
    assert url.database == "postgres"
    assert seen["tg"] == "123456:secret-tg-token-xyz"
    assert seen["pub"] is None

    warnings = [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING]
    for setting_name in ("STEER_DATABASE_URL", "STEER_DATABASE_PASSWORD", "TELEGRAM_BOT_TOKEN", "STEER_UPDATES_PUBLIC_KEY"):
        matching = [m for m in warnings if setting_name in m]
        assert len(matching) == 1, f"Expected exactly 1 warning for {setting_name}, got {matching}"

    log_blob = "\n".join(warnings)
    for secret in ("super-secret-db-pass-999", "123456:secret-tg-token-xyz", "placeholder@h:5432", "paste PEM public key"):
        assert secret not in log_blob


def test_settings_cleans_pasted_prefix_whitespace_and_hash_placeholders(monkeypatch, caplog):
    monkeypatch.setenv("STEER_TELEGRAM_BOT_TOKEN", "STEER_TELEGRAM_BOT_TOKEN=bot-token-secret-777\n")
    monkeypatch.setenv("STEER_DATABASE_URL", "# postgresql://user:pass@host:5432/db")
    monkeypatch.setenv("STEER_JWT_SECRET", "  STEER_JWT_SECRET=jwt-secret-value-at-least-32-bytes  \n")

    with caplog.at_level(logging.WARNING):
        s = Settings()
        auth_s = AuthSettings()

    assert s.telegram_bot_token == "bot-token-secret-777"
    assert s.database_url == "sqlite+aiosqlite:///./steer.db"
    assert auth_s.jwt_secret == "jwt-secret-value-at-least-32-bytes"

    warnings = [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING]
    for setting_name in ("STEER_TELEGRAM_BOT_TOKEN", "STEER_DATABASE_URL", "STEER_JWT_SECRET"):
        matching = [m for m in warnings if setting_name in m]
        assert len(matching) == 1, f"Expected 1 warning for {setting_name}, got {matching}"

    log_blob = "\n".join(warnings)
    assert "bot-token-secret-777" not in log_blob
    assert "jwt-secret-value-at-least-32-bytes" not in log_blob
    assert "user:pass@host" not in log_blob
