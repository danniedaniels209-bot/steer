"""The database password can be given on its own and is encoded for the URL automatically."""
import importlib.util
from pathlib import Path

from sqlalchemy.engine import make_url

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
