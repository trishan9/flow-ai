"""Seed a fully-populated demo workspace with real, loginable users.

Run:  cd backend && uv run python -m scripts.seed_demo
Re-runnable: it deletes the prior demo users/workspace first.

Login credentials are printed at the end (same password for all demo users).
"""
from __future__ import annotations

import asyncio
import datetime as dt
import random
import uuid

from sqlalchemy import delete, select

from app.core.database import AsyncSessionLocal
from app.models.chat import Channel, Message
from app.models.content import Decision, Document
from app.models.meeting import Meeting
from app.models.notification import Activity, Notification
from app.models.task import Task
from app.models.usage import UsageEvent
from app.models.user import User
from app.models.workspace import Project, Workspace, WorkspaceMember
from app.services.auth.password import hash_password

PASSWORD = "Flowai2026!"
WS_SLUG = "acme-labs"

PEOPLE = [
    ("Aarav Sharma", "aarav@flowai.dev", "owner"),
    ("Sita Gurung", "sita@flowai.dev", "admin"),
    ("Bikash Thapa", "bikash@flowai.dev", "member"),
    ("Priya Rai", "priya@flowai.dev", "member"),
    ("Rohan K.C.", "rohan@flowai.dev", "member"),
]

now = dt.datetime.now(dt.timezone.utc)
ago = lambda **k: now - dt.timedelta(**k)


async def main() -> None:
    async with AsyncSessionLocal() as db:
        emails = [e for _, e, _ in PEOPLE]

        # ── Clean up any prior seed run ──
        old_users = (await db.execute(select(User).where(User.email.in_(emails)))).scalars().all()
        old_ids = [u.id for u in old_users]
        old_ws = (await db.execute(select(Workspace).where(Workspace.slug == WS_SLUG))).scalars().all()
        for ws in old_ws:
            await db.delete(ws)  # cascades to members/tasks/channels/etc.
        await db.flush()
        if old_ids:
            await db.execute(delete(User).where(User.id.in_(old_ids)))
        await db.flush()

        # ── Users ──
        users: dict[str, User] = {}
        for name, email, _ in PEOPLE:
            u = User(email=email, name=name, password_hash=hash_password(PASSWORD), is_verified=True)
            db.add(u)
            users[email] = u
        await db.flush()
        owner = users["aarav@flowai.dev"]
        owner.is_superadmin = True  # demo owner can open the /admin panel

        # ── Workspace + members ──
        ws = Workspace(
            name="Acme Labs", slug=WS_SLUG, color="#15803d", icon="A", icon_kind="letter",
            plan="pro", owner_id=owner.id, invite_code="ACME24",
        )
        db.add(ws)
        await db.flush()
        for name, email, role in PEOPLE:
            db.add(WorkspaceMember(workspace_id=ws.id, user_id=users[email].id, role=role))
        await db.flush()
        member_list = [users[e] for _, e, _ in PEOPLE]

        # ── Projects ──
        projects = [
            Project(name="FlowAI Web", color="#6366f1", workspace_id=ws.id, created_by=owner.id),
            Project(name="Mobile App", color="#0ea5e9", workspace_id=ws.id, created_by=owner.id),
            Project(name="Design System", color="#f59e0b", workspace_id=ws.id, created_by=owner.id),
        ]
        for p in projects:
            db.add(p)
        await db.flush()

        # ── Tasks (across statuses, assignees, sprints) ──
        task_specs = [
            ("Ship the new onboarding flow", "todo", "High", 5, 0, 0),
            ("Fix token refresh race condition", "in_progress", "Urgent", 3, 0, 1),
            ("Design the analytics dashboard", "in_review", "Medium", 8, 2, 3),
            ("Add Slack notifications", "todo", "Low", 2, 1, 2),
            ("Write E2E tests for billing", "in_progress", "High", 5, 0, 4),
            ("Migrate to CodeMirror editor", "done", "Medium", 3, 0, 0),
            ("Set up Google Drive sync", "done", "Medium", 5, 1, 1),
            ("Improve mobile responsiveness", "todo", "Medium", 3, 1, 3),
            ("Add meeting transcription", "in_review", "High", 8, 2, 2),
            ("Optimize dashboard queries", "in_progress", "Medium", 3, 0, 4),
        ]
        for i, (name, status, prio, pts, proj_i, assignee_i) in enumerate(task_specs):
            db.add(Task(
                name=name, status=status, priority=prio, story_points=pts,
                sprint="Sprint 12" if i % 2 else "Sprint 13",
                workspace_id=ws.id, project_id=projects[proj_i].id,
                assignee_id=member_list[assignee_i].id, reporter_id=owner.id,
                due_date=(now + dt.timedelta(days=random.randint(-3, 14))).date(),
            ))
        await db.flush()

        # ── Decisions ──
        decisions = [
            ("Adopt LiveKit for video calls", "Infrastructure", "approved",
             "Self-hosted LiveKit gives us real WebRTC without per-minute costs."),
            ("Use Gemini 2.5 Flash as the default model", "AI", "approved",
             "Best quota/quality trade-off for our workloads."),
            ("Move billing to a monthly credit model", "Product", "proposed",
             "Simpler for customers than per-request pricing."),
            ("Standardize on shadcn/ui components", "Engineering", "needs-review",
             "Consistent design system across every screen."),
        ]
        for i, (title, cat, status, rationale) in enumerate(decisions):
            db.add(Decision(
                title=title, category=cat, status=status, rationale=rationale,
                summary=rationale, workspace_id=ws.id, author_id=member_list[i % len(member_list)].id,
                source={"kind": "meeting", "name": "Weekly sync"},
            ))
        await db.flush()

        # ── Docs ──
        def doc_blocks(lines):
            return {"blocks": [{"id": uuid.uuid4().hex[:8], "type": "p", "text": t} for t in lines]}
        docs = [
            ("Product Roadmap Q3", "🗺️", ["Q3 goals: ship analytics, mobile beta, and Slack.",
             "Focus areas: performance, real-time collaboration.", "Owner: Aarav"]),
            ("Engineering Onboarding", "📘", ["Welcome to Acme Labs!", "Backend: FastAPI + Postgres.",
             "Frontend: Next.js. Run pnpm dev to start."]),
            ("API Design Principles", "⚙️", ["REST over the /api/v1 prefix.",
             "Every mutation is idempotent where possible.", "Auth via httpOnly cookies."]),
        ]
        for i, (title, icon, lines) in enumerate(docs):
            db.add(Document(title=title, icon=icon, content=doc_blocks(lines),
                            position=i, workspace_id=ws.id, author_id=member_list[i % len(member_list)].id))
        await db.flush()

        # ── Chat: channels + messages ──
        channels = {}
        for cname in ["general", "engineering", "design", "random"]:
            ch = Channel(name=cname, workspace_id=ws.id, kind="channel")
            db.add(ch)
            channels[cname] = ch
        await db.flush()
        convo = [
            ("general", "aarav@flowai.dev", "Morning team! Standup in 10 minutes.", 240),
            ("general", "sita@flowai.dev", "On my way. Finished the billing tests last night.", 235),
            ("engineering", "bikash@flowai.dev", "The token refresh race is fixed - PR is up.", 180),
            ("engineering", "priya@flowai.dev", "Nice! Reviewing now.", 175),
            ("engineering", "aarav@flowai.dev", "Let's ship it after CI is green.", 170),
            ("design", "rohan@flowai.dev", "New analytics mockups are in Figma.", 120),
            ("design", "priya@flowai.dev", "These look great 🔥", 118),
            ("random", "sita@flowai.dev", "Coffee run - anyone want anything? ☕", 60),
            ("general", "aarav@flowai.dev", "Reminder: sprint review Friday 2pm.", 30),
        ]
        for cname, email, text, mins in convo:
            m = Message(content=text, channel_id=channels[cname].id, sender_id=users[email].id, reactions={})
            m.created_at = ago(minutes=mins)
            db.add(m)
        await db.flush()

        # ── Meetings ──
        transcript = (
            "Aarav: Let's review the sprint. Sita: Billing tests are done and passing. "
            "Bikash: The refresh race is fixed. Aarav: Decision - we ship the analytics dashboard this week. "
            "Priya: I'll own the mobile responsiveness pass."
        )
        db.add(Meeting(
            title="Weekly Sprint Review", agenda="1. Demo\n2. Blockers\n3. Next sprint",
            scheduled_at=ago(days=1), status="completed", room_name="flowai-demo1",
            transcript=transcript, duration_seconds=1820,
            summary="The team confirmed billing tests pass and the token-refresh race is fixed. "
                    "They agreed to ship the analytics dashboard this week; Priya owns mobile responsiveness.",
            action_items=[{"task": "Ship analytics dashboard", "assignee": "Aarav", "priority": "High"},
                          {"task": "Mobile responsiveness pass", "assignee": "Priya", "priority": "Medium"}],
            decisions=[{"title": "Ship analytics dashboard this week", "category": "Product", "rationale": "It's ready."}],
            attendees=["Aarav Sharma", "Sita Gurung", "Bikash Thapa", "Priya Rai"],
            workspace_id=ws.id, created_by=owner.id,
        ))
        db.add(Meeting(
            title="Design Review - Analytics", agenda="Walk through the new dashboard",
            scheduled_at=now + dt.timedelta(days=2), status="upcoming", room_name="flowai-demo2",
            attendees=["Rohan K.C.", "Priya Rai", "Aarav Sharma"], workspace_id=ws.id, created_by=owner.id,
        ))
        await db.flush()

        # ── Notifications (for the owner) ──
        notifs = [
            ("assignment", "Sita assigned you a task", "Write E2E tests for billing", False, 30),
            ("mention", "Bikash mentioned you in #engineering", "Let's ship it after CI is green.", False, 170),
            ("dm", "Priya sent you a message", "Reviewing the PR now.", True, 175),
            ("system", "Rohan joined Acme Labs", None, True, 300),
        ]
        for ntype, title, body, read, mins in notifs:
            n = Notification(type=ntype, title=title, body=body, is_read=read,
                             workspace_id=ws.id, user_id=owner.id,
                             actor_id=member_list[1].id if ntype != "system" else None)
            n.created_at = ago(minutes=mins)
            db.add(n)

        # ── Activity feed ──
        acts = [
            ("created_task", "task", "created task “Ship the new onboarding flow”", owner),
            ("summarized_meeting", "meeting", "AI summarized “Weekly Sprint Review”", member_list[1]),
            ("created_decision", "decision", "logged decision “Adopt LiveKit for video calls”", member_list[2]),
            ("linked_drive_file", "drive_link", "linked “Q3 Roadmap” from Google Drive", member_list[3]),
        ]
        for verb, otype, summary, actor in acts:
            a = Activity(verb=verb, object_type=otype, summary=summary, workspace_id=ws.id,
                         actor_id=actor.id, meta={"actor_name": actor.name})
            a.created_at = ago(minutes=random.randint(20, 400))
            db.add(a)

        # ── Usage events (so analytics/billing show real data) ──
        features = ["ai_code", "ai_content", "ai_docs", "ai_design", "meeting_summary", "briefing"]
        for d in range(20):
            for _ in range(random.randint(1, 4)):
                feat = random.choice(features)
                ev = UsageEvent(
                    workspace_id=ws.id, user_id=random.choice(member_list).id,
                    feature=feat, credits=random.randint(1, 5), tokens=random.randint(120, 1400),
                )
                ev.created_at = ago(days=d, hours=random.randint(0, 20))
                db.add(ev)

        await db.commit()

    print("\n✅ Seeded demo workspace 'Acme Labs' (pro plan).\n")
    print("Log in at http://localhost:3000/login with any of these - password is the same for all:\n")
    print(f"  Password:  {PASSWORD}\n")
    for name, email, role in PEOPLE:
        print(f"  {role:6s}  {email:20s}  ({name})")
    print("\nOwner (full access): aarav@flowai.dev")
    print("The workspace has projects, tasks, decisions, docs, chat, meetings, notifications and 20 days of AI usage.\n")


if __name__ == "__main__":
    asyncio.run(main())
