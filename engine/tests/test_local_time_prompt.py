"""The AI is told the person's local time, so '9am' is saved as 9:00 where they live, not 9:00 UTC."""

import pytest


@pytest.mark.asyncio
async def test_prompt_carries_the_users_local_time(app):
    from steer.auth.models import User

    async with app.db.session_factory() as s:
        s.add(User(id="lagos-user", email="lagos@example.com", timezone="Africa/Lagos"))
        await s.commit()
    line = await app.runtime._local_time_line("lagos-user")
    assert "Africa/Lagos" in line and "+01:00" in line
    prompt = await app.runtime._system_prompt("lagos-user", "remind me at 9", "interactive")
    assert "local time" in prompt


@pytest.mark.asyncio
async def test_no_local_line_for_utc_or_unknown_users(app):
    assert await app.runtime._local_time_line("nobody-here") == ""
