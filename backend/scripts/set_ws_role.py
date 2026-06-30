"""Set a user's role in a specific workspace (temporary QA helper).

Usage:
    python -m scripts.set_ws_role <email> <workspace_id> <role>
    e.g. python -m scripts.set_ws_role nischay@flowai.dev b843a024-... admin
"""
from __future__ import annotations

import asyncio
import sys
import uuid

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models.user import User
from app.models.workspace import WorkspaceMember


async def main() -> None:
    if len(sys.argv) < 4:
        print(__doc__)
        raise SystemExit(1)
    email = sys.argv[1].strip().lower()
    ws_id = uuid.UUID(sys.argv[2].strip())
    role = sys.argv[3].strip()

    async with AsyncSessionLocal() as db:
        user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if user is None:
            print(f"No user with email {email}")
            raise SystemExit(1)
        member = (
            await db.execute(
                select(WorkspaceMember).where(
                    WorkspaceMember.workspace_id == ws_id,
                    WorkspaceMember.user_id == user.id,
                )
            )
        ).scalar_one_or_none()
        if member is None:
            print(f"{email} is not a member of workspace {ws_id}")
            raise SystemExit(1)
        old = member.role
        member.role = role
        await db.commit()
        print(f"{email}: {old} -> {role} in workspace {ws_id}")


if __name__ == "__main__":
    asyncio.run(main())
