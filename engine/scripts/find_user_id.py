"""Find an account's ID by email, ON THE SERVER, so you can put it in STEER_ADMIN_USER_IDS.

Usage (from steer/engine, with the server's .env / STEER_DATABASE_URL):
    uv run python scripts/find_user_id.py --email you@example.com

Sign up in the app first with your own email, then run this, then set STEER_ADMIN_USER_IDS=<the id> and restart.
"""

from __future__ import annotations

import argparse
import asyncio

from sqlalchemy import func, select

from steer.config import get_settings
from steer.db import Database


async def main(email: str) -> int:
    from steer.auth.models import User

    db = Database(get_settings().database_url)
    async with db.session_factory() as s:
        user = await s.scalar(select(User).where(func.lower(User.email) == email.strip().lower()))
    await db.dispose()
    if user is None:
        print("No account with that email. Sign up in the app first.")
        return 1
    print(f"{user.id}    (created {user.created_at:%Y-%m-%d %H:%M})")
    print(f"Set on the server:  STEER_ADMIN_USER_IDS={user.id}")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--email", required=True)
    raise SystemExit(asyncio.run(main(ap.parse_args().email)))
