"""Seed one rich, realistic *past* meeting into the MedKodr workspace for demos.

Creates a completed meeting with a summary, a multi-speaker transcript (which drives
the speaking-contribution stats), AI-extracted decisions and action items - and also
pushes the decisions into the Decisions feed so they show up there too.

Idempotent: re-running replaces the seeded meeting and its decisions.

    python -m scripts.seed_demo_meeting
"""
from __future__ import annotations

import asyncio
import datetime as dt
import hashlib
import uuid

from sqlalchemy import select, delete

from app.core.database import AsyncSessionLocal
from app.models.content import Decision
from app.models.meeting import Meeting
from app.models.user import User
from app.models.workspace import Workspace, WorkspaceMember

WS_ID = uuid.UUID("b843a024-d8b9-4aed-b4fb-29cd92882366")
TITLE = "Sprint 5 Review & Planning"

# Multi-speaker transcript. Speaker word-counts vary, which is exactly what the
# Meetings screen turns into the speaking-contribution bars. Format is "Name: text".
TRANSCRIPT = """Trishan Wagle: Alright team, quick sprint 5 review then we plan sprint 6. Big wins this week - auth is fully done with Google and GitHub, and the dashboard AI briefing is live. Let's go around. Nischay, where are we on the workspace and settings side?
Nischay Maharjan: Workspace creation, the switcher and roles are all in. The one gap is the settings language selector - it saves the value but doesn't actually switch the app language yet. I'll wire it up this sprint, it's a small change.
Trishan Wagle: Good, that's important for the Nepali launch. Sandis, tasks and permissions?
Sandis Prajapati: Kanban, list and calendar views are done, drag and drop works. I'm a bit worried about permissions though - right now the UI hides buttons but a few task mutations aren't checked on the server. We should enforce every permission in the backend before we call it secure.
Trishan Wagle: Agreed, that's a hard requirement. Let's make server-side permission checks a blocker for the release. Abiral, chat and billing?
Abiral Shrestha: Chat is solid - channels, DMs, presence, typing, and the AI summarize button. On billing, the plan page and eSewa top-up work, I just need to finish billing history and the invoice PDF export.
Trishan Wagle: Nice. On payments - for the Nepal launch I think eSewa should be the primary provider, with Stripe as a fallback for international. Any objections?
Rabin Tamang: No objection. One small thing, the chat file-upload modal breaks a little on mobile, I'll patch it.
Nischay Maharjan: On the database question from last week - I've been running on Postgres and the relational integrity for workspaces, members and roles is much cleaner than the Mongo prototype. I'd vote we commit to Postgres.
Sandis Prajapati: Strong plus one for Postgres, the joins for roles and permissions are trivial.
Trishan Wagle: Decision made then - Postgres for the core data model, we drop the Mongo prototype. Last thing, AI Code runs generated code, so we should gate live execution behind the Pro plan for safety and cost. Everyone good? Great, let's ship.
"""

SUMMARY = (
    "The team reviewed Sprint 5 and planned Sprint 6. Authentication (email plus Google and "
    "GitHub) and the AI daily briefing shipped, and the tasks module now supports board, list "
    "and calendar views. Two priorities were raised for the release: wiring the workspace "
    "language selector so it actually switches the app locale, and enforcing every permission "
    "on the server rather than only hiding buttons in the UI. The team committed to PostgreSQL "
    "over the MongoDB prototype for cleaner relational integrity, chose eSewa as the primary "
    "payment provider for the Nepal launch with Stripe as an international fallback, and agreed "
    "to gate live AI Code execution behind the Pro plan. Remaining work includes billing history "
    "with invoice PDF export and a mobile fix for the chat file-upload modal."
)

DECISIONS = [
    {
        "title": "Adopt PostgreSQL for the core data model",
        "rationale": "Relational integrity for workspaces, members and roles is much cleaner than the MongoDB prototype, and role/permission joins are trivial.",
        "category": "Backend",
        "alternatives": ["MongoDB"],
        "excerpt": "Decision made then - Postgres for the core data model, we drop the Mongo prototype.",
        "by": "Trishan Wagle",
    },
    {
        "title": "Use eSewa as the primary payment provider for the Nepal launch",
        "rationale": "eSewa fits the Nepal market for launch; Stripe remains available as an international fallback.",
        "category": "Product",
        "alternatives": ["Stripe as primary"],
        "excerpt": "for the Nepal launch I think eSewa should be the primary provider, with Stripe as a fallback for international.",
        "by": "Trishan Wagle",
    },
    {
        "title": "Enforce all permissions on the server before release",
        "rationale": "Hiding buttons in the UI is not a security boundary; every task mutation must be checked server-side.",
        "category": "Security",
        "alternatives": ["UI-only checks"],
        "excerpt": "We should enforce every permission in the backend before we call it secure.",
        "by": "Sandis Prajapati",
    },
    {
        "title": "Gate live AI Code execution behind the Pro plan",
        "rationale": "Running generated code has safety and cost implications, so live execution is a paid capability.",
        "category": "Product",
        "alternatives": [],
        "excerpt": "we should gate live execution behind the Pro plan for safety and cost.",
        "by": "Trishan Wagle",
    },
]

ACTION_ITEMS = [
    {"task": "Wire the Settings language selector to switch the app locale", "assignee": "Nischay Maharjan", "priority": "High"},
    {"task": "Add server-side permission checks on all task mutations", "assignee": "Sandis Prajapati", "priority": "High"},
    {"task": "Finish billing history and invoice PDF export", "assignee": "Abiral Shrestha", "priority": "Medium"},
    {"task": "Fix the chat file-upload modal on mobile", "assignee": "Rabin Tamang", "priority": "Low"},
    {"task": "Record the Sprint 5 demo video", "assignee": "Trishan Wagle", "priority": "Medium"},
]

ATTENDEES = ["Trishan Wagle", "Nischay Maharjan", "Sandis Prajapati", "Abiral Shrestha", "Rabin Tamang"]


async def main() -> None:
    async with AsyncSessionLocal() as db:
        ws = (await db.execute(select(Workspace).where(Workspace.id == WS_ID))).scalar_one_or_none()
        if ws is None:
            print(f"Workspace {WS_ID} not found - is MedKodr seeded?")
            raise SystemExit(1)

        # Map member names -> user id so decisions can be attributed.
        members = (
            await db.execute(
                select(User).join(WorkspaceMember, WorkspaceMember.user_id == User.id).where(WorkspaceMember.workspace_id == WS_ID)
            )
        ).scalars().all()
        by_name = {u.name: u.id for u in members}
        owner_id = by_name.get("Trishan Wagle") or (members[0].id if members else None)

        # Idempotent: remove any prior seed of this meeting + its decisions.
        old = (await db.execute(select(Meeting).where(Meeting.workspace_id == WS_ID, Meeting.title == TITLE))).scalars().all()
        for m in old:
            await db.execute(delete(Decision).where(Decision.workspace_id == WS_ID, Decision.dedupe_key.like(f"seedmeet:{m.id}:%")))
            await db.delete(m)
        await db.flush()

        scheduled = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2, hours=3)
        meeting = Meeting(
            title=TITLE,
            sprint="Sprint 5",
            agenda="Sprint 5 review, sprint 6 planning, database and payments decisions.",
            scheduled_at=scheduled,
            room_name=f"medkodr-{uuid.uuid4().hex[:8]}",
            transcript=TRANSCRIPT.strip(),
            summary=SUMMARY,
            duration_seconds=34 * 60,
            status="completed",
            recurrence="weekly",
            action_items=ACTION_ITEMS,
            decisions=[{"title": d["title"], "rationale": d["rationale"]} for d in DECISIONS],
            attendees=ATTENDEES,
            workspace_id=WS_ID,
            created_by=owner_id,
        )
        db.add(meeting)
        await db.flush()  # get meeting.id

        # Push the extracted decisions into the Decisions feed, sourced from this meeting.
        for d in DECISIONS:
            key = f"seedmeet:{meeting.id}:" + hashlib.sha1(d["title"].encode()).hexdigest()[:12]
            db.add(
                Decision(
                    title=d["title"],
                    summary=d["rationale"],
                    category=d["category"],
                    status="approved",
                    source={"kind": "meeting", "name": TITLE, "id": str(meeting.id), "url": f"/meetings"},
                    rationale=d["rationale"],
                    excerpt=d["excerpt"],
                    alternatives=d["alternatives"],
                    confidence=0.94,
                    dedupe_key=key,
                    decided_by=by_name.get(d["by"]) or owner_id,
                    workspace_id=WS_ID,
                )
            )

        await db.commit()
        print(f"Seeded meeting '{TITLE}' (id={meeting.id}) with {len(DECISIONS)} decisions and {len(ACTION_ITEMS)} action items.")
        print("  - Meetings page: open the completed meeting to see summary, transcript, speaking stats, decisions & actions.")
        print("  - Decisions page: the 4 decisions appear, sourced from the meeting.")


if __name__ == "__main__":
    asyncio.run(main())
