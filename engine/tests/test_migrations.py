"""Schema upgrades: new columns reach an existing database; unsafe ones stop the start with a clear message."""

import pytest
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import create_async_engine

from steer import migrations


@pytest.mark.asyncio
async def test_new_columns_are_added_to_an_existing_table(tmp_path):
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'old.db'}")
    old = sa.MetaData()
    sa.Table("things", old, sa.Column("id", sa.String(32), primary_key=True), sa.Column("name", sa.String(50)))
    async with engine.begin() as conn:
        await conn.run_sync(old.create_all)
        await conn.exec_driver_sql("INSERT INTO things (id, name) VALUES ('a', 'first')")

    new = sa.MetaData()
    sa.Table("things", new, sa.Column("id", sa.String(32), primary_key=True), sa.Column("name", sa.String(50)),
             sa.Column("note", sa.Text, nullable=True), sa.Column("count", sa.Integer, nullable=False, default=0),
             sa.Column("active", sa.Boolean, nullable=False, default=True))
    async with engine.begin() as conn:
        done = await migrations.upgrade(conn, new)
    assert len(done) == 3
    async with engine.connect() as conn:
        row = (await conn.exec_driver_sql("SELECT id, note, count, active FROM things")).one()
    assert row == ("a", None, 0, 1)  # existing row got the defaults
    async with engine.begin() as conn:
        assert await migrations.upgrade(conn, new) == []  # nothing to do the second time
    await engine.dispose()


@pytest.mark.asyncio
async def test_unsafe_column_stops_the_start(tmp_path):
    from datetime import datetime, timezone

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'old.db'}")
    old = sa.MetaData()
    sa.Table("things", old, sa.Column("id", sa.String(32), primary_key=True))
    async with engine.begin() as conn:
        await conn.run_sync(old.create_all)
    new = sa.MetaData()
    sa.Table("things", new, sa.Column("id", sa.String(32), primary_key=True),
             sa.Column("made_at", sa.DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)))
    with pytest.raises(migrations.SchemaError, match="things.made_at"):
        async with engine.begin() as conn:
            await migrations.upgrade(conn, new)
    await engine.dispose()


@pytest.mark.asyncio
async def test_explicit_steps_run_once(tmp_path, monkeypatch):
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'db.db'}")
    calls = []

    async def step(conn):
        calls.append(1)

    monkeypatch.setattr(migrations, "STEPS", [("0002_test", step)])
    for _ in range(2):
        async with engine.begin() as conn:
            await migrations.upgrade(conn, sa.MetaData())
    assert calls == [1]
    await engine.dispose()


@pytest.mark.asyncio
async def test_real_app_schema_has_no_drift(app):
    """A freshly created database matches every model, so a start never needs surprise ALTERs."""
    from steer.db import Base

    async with app.db.engine.begin() as conn:
        statements, problems = await conn.run_sync(migrations.plan_additions, Base.metadata)
    assert statements == [] and problems == []


@pytest.mark.asyncio
async def test_existing_nearby_devices_get_install_column_and_index(tmp_path):
    from steer.people.models import NearbyDevice

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'nearby.db'}")
    metadata = sa.MetaData()
    NearbyDevice.__table__.to_metadata(metadata)
    async with engine.begin() as conn:
        await conn.exec_driver_sql("CREATE TABLE people_nearby_devices (id VARCHAR(32) PRIMARY KEY, user_id VARCHAR(64), sign_key VARCHAR(44), box_key VARCHAR(44), revoked_at DATETIME, created_at DATETIME)")
        await conn.exec_driver_sql("INSERT INTO people_nearby_devices (id, user_id) VALUES ('legacy', 'u1')")
        await migrations.upgrade(conn, metadata)
        assert (await conn.exec_driver_sql("SELECT install_id FROM people_nearby_devices WHERE id='legacy'")).scalar() is None
        indexes = await conn.run_sync(lambda c: sa.inspect(c).get_indexes('people_nearby_devices'))
        assert any(index['column_names'] == ['install_id'] for index in indexes)
        assert await migrations.upgrade(conn, metadata) == []
    await engine.dispose()
