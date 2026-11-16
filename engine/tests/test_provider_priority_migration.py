import runpy
from pathlib import Path

from sqlalchemy import text
from steer.db import Database


async def test_provider_priority_migration_preserves_legacy_and_is_idempotent(tmp_path):
    database = Database(f"sqlite+aiosqlite:///{tmp_path / 'legacy.db'}")
    migrate = runpy.run_path(str(Path(__file__).parents[1] / "scripts/migrate_provider_priority.py"))["migrate"]
    try:
        async with database.engine.begin() as connection:
            await connection.execute(text("CREATE TABLE provider_keys (id TEXT PRIMARY KEY, secret_ciphertext TEXT)"))
            await connection.execute(text("INSERT INTO provider_keys VALUES ('old', 'encrypted-data')"))
        assert await migrate(database) is True
        assert await migrate(database) is False
        async with database.engine.connect() as connection:
            assert (await connection.execute(text("SELECT id, secret_ciphertext, priority FROM provider_keys"))).one() == (
                "old", "encrypted-data", 100)
    finally:
        await database.dispose()
