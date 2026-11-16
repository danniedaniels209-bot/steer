"""Idempotent migration for provider keys saved before priority was introduced.

Run with the server stopped: uv run python scripts/migrate_provider_priority.py
Uses STEER_DATABASE_URL from the normal application settings. Does not read secrets.
"""
import asyncio

from sqlalchemy import inspect, text

from steer.config import Settings
from steer.db import Database


async def migrate(database):
    async with database.engine.begin() as connection:
        columns = await connection.run_sync(lambda conn: (
            {column["name"] for column in inspect(conn).get_columns("provider_keys")}
            if inspect(conn).has_table("provider_keys") else None))
        if columns is None or "priority" in columns:
            return False
        await connection.execute(text("ALTER TABLE provider_keys ADD COLUMN priority INTEGER NOT NULL DEFAULT 100"))
        return True


async def main():
    database = Database(Settings().database_url)
    try:
        print("Provider priority column added." if await migrate(database) else "No migration needed.")
    finally:
        await database.dispose()


if __name__ == "__main__":
    asyncio.run(main())
