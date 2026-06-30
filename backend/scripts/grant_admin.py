"""Grant (or revoke) platform superadmin for a user by email.

Usage:
    python -m scripts.grant_admin someone@example.com          # grant
    python -m scripts.grant_admin someone@example.com --revoke # revoke
"""
from __future__ import annotations

import asyncio
import sys

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.user import User


async def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    revoke = "--revoke" in sys.argv
    if not args:
        print(__doc__)
        raise SystemExit(1)
    email = args[0].strip().lower()

    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if user is None:
            print(f"No user with email {email}")
            raise SystemExit(1)
        user.is_superadmin = not revoke
        await db.commit()
        state = "revoked from" if revoke else "granted to"
        print(f"Superadmin {state} {email}")


if __name__ == "__main__":
    asyncio.run(main())
