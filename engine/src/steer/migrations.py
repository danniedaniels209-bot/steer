"""Database schema upgrades, without extra dependencies. Runs at every server start, after create_all.

Why: create_all only creates MISSING TABLES. It never changes an existing table, so a column added to a model after
go-live would never reach the production database and the app would fail at run time.

What happens on start:
1. Additive auto-upgrade: for every existing table, any column the model has but the database lacks is added with
   ALTER TABLE ... ADD COLUMN, if that is safe (the column may be NULL, or it has a simple literal default).
2. Anything that is NOT safe to add automatically (a required column whose default is a function, like utcnow) stops
   the start with a clear message: write an explicit step in STEPS below.
3. Explicit steps (renames, type changes, data backfills) run once each, in order, and are recorded in schema_migrations.

Adding an explicit step:
    async def _0002_example(conn):            # conn is a SQLAlchemy AsyncConnection inside a transaction
        await conn.exec_driver_sql("UPDATE tasks SET priority = 'normal' WHERE priority IS NULL")
    STEPS.append(("0002_example", _0002_example))
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncConnection

log = logging.getLogger("steer.migrations")

Step = Callable[[AsyncConnection], Awaitable[None]]
STEPS: list[tuple[str, Step]] = []

_migrations = sa.Table(
    "schema_migrations", sa.MetaData(),
    sa.Column("version", sa.String(128), primary_key=True),
    sa.Column("applied_at", sa.DateTime(timezone=True), nullable=False),
)


class SchemaError(RuntimeError):
    pass


def _literal_default(col: sa.Column):
    d = col.default
    if d is None or not getattr(d, "is_scalar", False):
        return None, False
    value = d.arg
    if isinstance(value, (bool, int, float, str)):
        return value, True
    return None, False


def plan_additions(sync_conn, metadata: sa.MetaData) -> tuple[list[str], list[str]]:
    """(ALTER statements to run, problems that need a manual step)."""
    insp = sa.inspect(sync_conn)
    existing = set(insp.get_table_names())
    dialect = sync_conn.dialect
    statements, problems = [], []
    for table in metadata.sorted_tables:
        if table.name not in existing:
            continue  # create_all makes it
        have = {c["name"] for c in insp.get_columns(table.name)}
        for col in table.columns:
            if col.name in have:
                continue
            col_type = col.type.compile(dialect=dialect)
            value, has_literal = _literal_default(col)
            q = dialect.identifier_preparer
            sql = f"ALTER TABLE {q.quote(table.name)} ADD COLUMN {q.quote(col.name)} {col_type}"
            if has_literal:
                lit = sa.literal(value).compile(dialect=dialect, compile_kwargs={"literal_binds": True})
                sql += f" DEFAULT {lit}"
                if not col.nullable:
                    sql += " NOT NULL"
            elif not col.nullable and not col.primary_key:
                problems.append(f"{table.name}.{col.name} is required but has no simple default: add an explicit migration step")
                continue
            statements.append(sql)
    return statements, problems


async def upgrade(conn: AsyncConnection, metadata: sa.MetaData) -> list[str]:
    """Bring the database up to the models. Returns what was done (for logs and tests)."""
    done: list[str] = []
    statements, problems = await conn.run_sync(plan_additions, metadata)
    if problems:
        raise SchemaError("Database needs a manual migration before STEER can start:\n- " + "\n- ".join(problems))
    for sql in statements:
        await conn.exec_driver_sql(sql)
        done.append(sql)
        log.warning("schema upgrade: %s", sql)
    # create_all skips indexes on existing tables. Ensure the additive nearby phone mapping is indexed too.
    nearby_devices = metadata.tables.get("people_nearby_devices")
    if nearby_devices is not None and "install_id" in nearby_devices.c:
        for index in nearby_devices.indexes:
            if index.name == "ix_people_nearby_devices_install_id":
                await conn.run_sync(lambda c: index.create(c, checkfirst=True))
    await conn.run_sync(lambda c: _migrations.create(c, checkfirst=True))
    applied = {r[0] for r in (await conn.execute(sa.select(_migrations.c.version))).all()}
    for version, step in STEPS:
        if version in applied:
            continue
        await step(conn)
        await conn.execute(_migrations.insert().values(version=version, applied_at=datetime.now(timezone.utc)))
        done.append(version)
        log.warning("schema migration applied: %s", version)
    return done
