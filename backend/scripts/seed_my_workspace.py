"""Fill Trishan's real workspace ("AI") with demo members + data.

Additive and re-runnable: existing rows are never deleted; each item is only
created if a same-named one isn't already there. The demo users are real,
loginable accounts (password Flowai2026!) so chat/mentions/DMs can be tested
from two browsers at once.

Run:  cd backend && uv run python -m scripts.seed_my_workspace
"""
from __future__ import annotations

import asyncio
import datetime as dt
import random
import uuid

from sqlalchemy import select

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

OWNER_EMAIL = "mailtotrishan@gmail.com"
PASSWORD = "Flowai2026!"

PEOPLE = [
    ("Nischay Maharjan", "nischay@flowai.dev", "member"),
    ("Sandis Prajapati", "sandis@flowai.dev", "member"),
    ("Abiral Shrestha", "abiral@flowai.dev", "member"),
    ("Rabin Tamang", "rabin@flowai.dev", "member"),
]

now = dt.datetime.now(dt.timezone.utc)
ago = lambda **k: now - dt.timedelta(**k)  # noqa: E731


def mention(user: User) -> str:
    return f'<span class="chat-mention" data-mention-id="{user.id}">@{user.name}</span>'


async def main() -> None:
    async with AsyncSessionLocal() as db:
        owner = (await db.execute(select(User).where(User.email == OWNER_EMAIL))).scalar_one_or_none()
        if owner is None:
            print(f"No user {OWNER_EMAIL} - sign up first.")
            return
        ws = (await db.execute(
            select(Workspace).join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .where(WorkspaceMember.user_id == owner.id, WorkspaceMember.role == "owner")
            .order_by(Workspace.created_at)
        )).scalars().first()
        if ws is None:
            print("You don't own a workspace yet - create one in the app first.")
            return
        print(f"Seeding into workspace {ws.name!r} ({ws.id}) owned by {owner.email}")

        # Pro plan so the extra seats/projects don't trip the free-plan limits.
        if ws.plan == "free":
            ws.plan = "pro"
            print("  plan: free → pro (so 6 members fit the seat limit)")

        # ── Demo users exist + are members ──
        members: dict[str, User] = {}
        for name, email, role in PEOPLE:
            u = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
            if u is None:
                u = User(email=email, name=name, password_hash=hash_password(PASSWORD), is_verified=True)
                db.add(u)
                await db.flush()
                print(f"  user created: {email}")
            members[email] = u
            existing = (await db.execute(select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == ws.id, WorkspaceMember.user_id == u.id
            ))).scalar_one_or_none()
            if existing is None:
                db.add(WorkspaceMember(workspace_id=ws.id, user_id=u.id, role=role))
                print(f"  member added: {name} ({role})")
        await db.flush()
        team = [owner, *members.values()]

        # ── Projects ──
        have_projects = {p.name for p in (await db.execute(
            select(Project).where(Project.workspace_id == ws.id))).scalars().all()}
        projects: list[Project] = list((await db.execute(
            select(Project).where(Project.workspace_id == ws.id))).scalars().all())
        for name, color in [("FlowAI Web", "#6366f1"), ("Mobile App", "#0ea5e9"), ("Design System", "#f59e0b")]:
            if name not in have_projects:
                p = Project(name=name, color=color, workspace_id=ws.id, created_by=owner.id)
                db.add(p)
                projects.append(p)
        await db.flush()

        # ── Tasks ──
        have_tasks = {t.name for t in (await db.execute(
            select(Task).where(Task.workspace_id == ws.id))).scalars().all()}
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
            ("Optimize dashboard queries", "in_progress", "Medium", 3, 0, 5),
        ]
        added_tasks = 0
        for i, (name, status, prio, pts, proj_i, assignee_i) in enumerate(task_specs):
            if name in have_tasks:
                continue
            db.add(Task(
                name=name, status=status, priority=prio, story_points=pts,
                sprint="Sprint 12" if i % 2 else "Sprint 13",
                workspace_id=ws.id, project_id=projects[proj_i % len(projects)].id,
                assignee_id=team[assignee_i % len(team)].id, reporter_id=owner.id,
                due_date=(now + dt.timedelta(days=random.randint(-3, 14))).date(),
            ))
            added_tasks += 1
        await db.flush()

        # ── Decisions ──
        have_dec = {d.title for d in (await db.execute(
            select(Decision).where(Decision.workspace_id == ws.id))).scalars().all()}
        for i, (title, cat, status, rationale) in enumerate([
            ("Adopt LiveKit for video calls", "Infrastructure", "approved",
             "Self-hosted LiveKit gives us real WebRTC without per-minute costs."),
            ("Use Gemini 2.5 Flash as the default model", "AI", "approved",
             "Best quota/quality trade-off for our workloads."),
            ("Move billing to a monthly credit model", "Product", "proposed",
             "Simpler for customers than per-request pricing."),
            ("Standardize on shadcn/ui components", "Engineering", "needs-review",
             "Consistent design system across every screen."),
        ]):
            if title in have_dec:
                continue
            db.add(Decision(
                title=title, category=cat, status=status, rationale=rationale, summary=rationale,
                workspace_id=ws.id, author_id=team[i % len(team)].id,
                source={"kind": "meeting", "name": "Weekly sync"},
            ))
        await db.flush()

        # ── Docs ──
        have_docs = {d.title for d in (await db.execute(
            select(Document).where(Document.workspace_id == ws.id))).scalars().all()}
        def blocks(lines: list[str]) -> dict:
            return {"blocks": [{"id": uuid.uuid4().hex[:8], "type": "p", "text": t} for t in lines]}
        for i, (title, icon, lines) in enumerate([
            ("Product Roadmap Q3", "🗺️", ["Q3 goals: ship analytics, mobile beta, and Slack.",
             "Focus areas: performance, real-time collaboration.", "Owner: Trishan"]),
            ("Engineering Onboarding", "📘", ["Welcome to the team!", "Backend: FastAPI + Postgres.",
             "Frontend: Next.js. Run pnpm dev to start."]),
            ("API Design Principles", "⚙️", ["REST over the /api/v1 prefix.",
             "Every mutation is idempotent where possible.", "Auth via httpOnly cookies."]),
        ]):
            if title in have_docs:
                continue
            db.add(Document(title=title, icon=icon, content=blocks(lines),
                            position=i, workspace_id=ws.id, author_id=team[i % len(team)].id))
        await db.flush()

        # ── Chat: channels + a conversation that really mentions Trishan ──
        have_channels = {c.name: c for c in (await db.execute(
            select(Channel).where(Channel.workspace_id == ws.id, Channel.kind == "channel"))).scalars().all()}
        channels: dict[str, Channel] = dict(have_channels)
        for cname in ["general", "engineering", "design", "random"]:
            if cname not in channels:
                ch = Channel(name=cname, workspace_id=ws.id, kind="channel")
                db.add(ch)
                channels[cname] = ch
        await db.flush()

        nischay, sandis, abiral, rabin = (members[e] for e in
                                          ["nischay@flowai.dev", "sandis@flowai.dev", "abiral@flowai.dev", "rabin@flowai.dev"])
        convo = [
            ("general", nischay, f"<p>Welcome {mention(owner)} - the workspace is live! 🎉</p>", 300),
            ("general", sandis, "<p>Morning all. Standup notes are in the doc.</p>", 240),
            ("engineering", sandis, "<p>The token refresh race is fixed - PR is up.</p>", 180),
            ("engineering", abiral, f"<p>Nice! {mention(owner)} can you review after lunch?</p>", 170),
            ("engineering", nischay, "<p>Let's ship it once CI is green.</p>", 160),
            ("design", rabin, "<p>New analytics mockups are in Figma.</p>", 120),
            ("design", abiral, "<p>These look great 🔥</p>", 118),
            ("random", nischay, "<p>Coffee run - anyone want anything? ☕</p>", 60),
            ("general", nischay, "<p>Reminder: sprint review Friday 2pm.</p>", 30),
        ]
        # Seed each channel's conversation only if THAT channel is still empty
        # (a message in some other channel shouldn't block the welcome convo).
        empty: set[str] = set()
        for cname, ch in channels.items():
            has = (await db.execute(select(Message).where(Message.channel_id == ch.id).limit(1))).scalars().first()
            if has is None:
                empty.add(cname)
        seeded_msgs = 0
        for cname, sender, html, mins in convo:
            if cname not in empty:
                continue
            m = Message(content=html, channel_id=channels[cname].id, sender_id=sender.id, reactions={})
            m.created_at = ago(minutes=mins)
            db.add(m)
            seeded_msgs += 1
        if seeded_msgs:
            print(f"  chat conversation seeded ({seeded_msgs} messages, with real @mentions of you)")
        await db.flush()

        # ── Meetings ──
        have_meet = {m.title for m in (await db.execute(
            select(Meeting).where(Meeting.workspace_id == ws.id))).scalars().all()}
        if "Weekly Sprint Review" not in have_meet:
            db.add(Meeting(
                title="Weekly Sprint Review", agenda="1. Demo\n2. Blockers\n3. Next sprint",
                scheduled_at=ago(days=1), status="completed", room_name=f"ai-{uuid.uuid4().hex[:8]}",
                transcript=("Trishan: Let's review the sprint. Nischay: Billing tests are done and passing. "
                            "Sandis: The refresh race is fixed. Trishan: Decision - we ship the analytics "
                            "dashboard this week. Abiral: I'll own the mobile responsiveness pass."),
                duration_seconds=1820,
                summary="Billing tests pass and the token-refresh race is fixed. The team agreed to ship "
                        "the analytics dashboard this week; Abiral owns mobile responsiveness.",
                action_items=[{"task": "Ship analytics dashboard", "assignee": "Trishan", "priority": "High"},
                              {"task": "Mobile responsiveness pass", "assignee": "Abiral", "priority": "Medium"}],
                decisions=[{"title": "Ship analytics dashboard this week", "category": "Product", "rationale": "It's ready."}],
                attendees=["Trishan Wagle", "Nischay Maharjan", "Sandis Prajapati", "Abiral Shrestha"],
                workspace_id=ws.id, created_by=owner.id,
            ))
        if "Design Review - Analytics" not in have_meet:
            db.add(Meeting(
                title="Design Review - Analytics", agenda="Walk through the new dashboard",
                scheduled_at=now + dt.timedelta(days=2), status="upcoming", room_name=f"ai-{uuid.uuid4().hex[:8]}",
                attendees=["Rabin Tamang", "Abiral Shrestha", "Trishan Wagle"], workspace_id=ws.id, created_by=owner.id,
            ))
        await db.flush()

        # ── Notifications for Trishan ──
        have_notifs = (await db.execute(select(Notification).where(
            Notification.workspace_id == ws.id, Notification.user_id == owner.id).limit(1))).scalars().first()
        if have_notifs is None:
            for ntype, title, body, actor, read, mins in [
                ("mention", "Nischay mentioned you in #general", "Welcome - the workspace is live! 🎉", nischay, False, 300),
                ("mention", "Abiral mentioned you in #engineering", "Can you review after lunch?", abiral, False, 170),
                ("assignment", "Nischay assigned you a task", "Ship the new onboarding flow", nischay, False, 30),
                ("system", "Rabin joined the workspace", None, None, True, 400),
            ]:
                n = Notification(type=ntype, title=title, body=body, is_read=read,
                                 workspace_id=ws.id, user_id=owner.id,
                                 actor_id=actor.id if actor else None)
                n.created_at = ago(minutes=mins)
                db.add(n)
            print("  inbox notifications seeded")

        # ── Activity + usage ──
        have_act = (await db.execute(select(Activity).where(
            Activity.workspace_id == ws.id).limit(1))).scalars().first()
        if have_act is None:
            for verb, otype, summary, actor in [
                ("created_task", "task", "created task “Ship the new onboarding flow”", owner),
                ("summarized_meeting", "meeting", "AI summarized “Weekly Sprint Review”", nischay),
                ("logged_decision", "decision", "logged decision “Adopt LiveKit for video calls”", sandis),
            ]:
                a = Activity(verb=verb, object_type=otype, summary=summary, workspace_id=ws.id,
                             actor_id=actor.id, meta={"actor_name": actor.name})
                a.created_at = ago(minutes=random.randint(20, 400))
                db.add(a)

        have_usage = (await db.execute(select(UsageEvent).where(
            UsageEvent.workspace_id == ws.id).limit(1))).scalars().first()
        if have_usage is None:
            feats = ["ai_code", "ai_content", "ai_docs", "meeting_summary", "briefing"]
            for d in range(20):
                for _ in range(random.randint(1, 4)):
                    ev = UsageEvent(workspace_id=ws.id, user_id=random.choice(team).id,
                                    feature=random.choice(feats), credits=random.randint(1, 5),
                                    tokens=random.randint(120, 1400))
                    ev.created_at = ago(days=d, hours=random.randint(0, 20))
                    db.add(ev)
            print("  20 days of usage seeded (analytics/billing)")

        await db.commit()

    print(f"\n✅ Done. Your workspace {ws.name!r} now has {len(PEOPLE) + 1} members and full data.")
    print(f"Teammate logins (all password {PASSWORD}): " + ", ".join(e for _, e, _ in PEOPLE))
    print(f"Added: {added_tasks} tasks (plus decisions/docs/chat/meetings/notifications where missing).")


if __name__ == "__main__":
    asyncio.run(main())
