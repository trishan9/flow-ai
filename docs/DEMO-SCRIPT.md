# FlowAI - Demo Walkthrough Script (≈ 10 min)

A timed, scene-by-scene narration for recording a product demo of FlowAI for the **User Experience
Design** module. It runs on the **MedKodr** workspace and shows the whole system - auth, multi-user
invite/join, roles & permissions, every important page, theming & localization - and closes with
~1 minute mapping the build to **Nielsen's heuristics** and the **Laws of UX**.

Format per scene: **[DO]** = what to click/show · **“Say”** = spoken narration. Times are cumulative.
Keep the pace brisk; the goal is coverage + the “why”, not exhaustive clicking.

---

## Before you record (setup - not on camera)

1. Backend + frontend running (`localhost:8000`, `localhost:3000`). MedKodr is already seeded, including
   the demo meeting **“Sprint 5 Review & Planning”** (re-seed if needed:
   `cd backend && uv run python -m scripts.seed_demo_meeting`).
2. Accounts (workspace **MedKodr**):
   - **Trishan Wagle - Owner** - `mailtotrishan@gmail.com` - *(your own password)*. This is your main
     presenter account.
   - **Members** (password **`Flowai2026!`** for all):
     - Nischay Maharjan - `nischay@flowai.dev`
     - Sandis Prajapati - `sandis@flowai.dev`
     - Abiral Shrestha - `abiral@flowai.dev`
     - Rabin Tamang - `rabin@flowai.dev`
3. Use **two browsers** (or a normal + incognito window): **Browser A** starts **logged out** (you open
   on the landing page and sign in as **Trishan / owner** on camera). **Browser B** is ready to log in as
   **Nischay (member)**. Start Browser A in **Light** theme, **English**.
4. Reset state so the roles demo is clean: make sure Nischay is a **Member** (not already Viewer) before
   you start - you'll change it live on camera.
5. So you can demo it live, make sure **Trishan's own sidebar is at its default** - Settings →
   Preferences → Sidebar → **Reset** (if the button is greyed out, it's already default).
6. Optional pre-opened tab: `/design-system`.
7. Quick sanity check before hitting record: open `localhost:3000` (landing loads), `/login` works,
   Trishan can sign in, and the AI briefing on the dashboard renders. If AI is slow, that's provider
   latency - trigger it a beat early.

> Tip: rehearse once. Trigger any AI action (briefing refresh, channel Summarize) a beat early so it has
> finished “thinking” when you cut to it.

---

## 0:00 - Cold open on the landing page (25 s)

**[DO]** Browser A (logged out) on `http://localhost:3000` - the **marketing landing page**. Scroll the
hero → a couple of feature cards → down to pricing, briefly. Tap the **light/dark toggle** in the nav
once to show it re-skins, then click **Sign in**.
**Say:** “This is **FlowAI** - an AI-native team workspace: chat, tasks, docs, meetings, decisions and a
whole AI suite in one place. I built the landing site, the app front end, the FastAPI backend and a full
design system. Everything, including this page, is themeable - light or dark. Let me take you inside, on
our **MedKodr** workspace, as a couple of different users with real roles and permissions.”

---

## 0:25 - Auth & first-run (40 s)

**[DO]** On the **login** page - **Continue with Google / GitHub**, then the email form. Click **Sign up**
to flash the signup screen, then back.
**Say:** “Clean auth with social and email options. A brand-new user is taken through **onboarding** -
naming their workspace and inviting teammates - so nobody ever lands on an empty screen.”

**[DO]** Log in as **Trishan Wagle** (owner). Land on the **Home dashboard**.
**Say:** “I’m logging in as Trishan, the **owner** of MedKodr.”

---

## 1:00 - Home dashboard (50 s)

**[DO]** On the dashboard. Let the **AI Morning Briefing** finish. Scroll through the stat tiles, Your
Day, Project pulse, Team workload, and the live Workspace activity feed.
**Say:** “The home dashboard opens with an **AI briefing** that summarizes overnight activity - tasks
awaiting me, pending decisions, today’s meetings - each with a one-click action. Below it: live metrics,
my day, project health, and a real-time activity feed. Every number here is a shortcut into the relevant
page.”

**[DO]** Click a stat tile (e.g. *Tasks in flight*) to show it navigates. **Glance at the browser tab.**
**Say:** “Notice that felt instant - the UI updates optimistically while the server confirms. And the
**browser tab title changes with the page**, so you always know where you are - a small but real
wayfinding detail.”

---

## 1:50 - Chat, meetings, calendar (60 s)

**[DO]** Open **Chat**. Show channels (`#general`, `#engineering`, `#design`), a **DM**, presence dots,
typing, and the rich composer. Send a message; use an **@mention** of a teammate. Click **Summarize** on
a channel.
**Say:** “Chat has channels and direct messages - familiar Slack-style conventions, so there’s nothing to
learn. Presence, typing indicators, @mentions, and an AI **Summarize** that condenses a busy channel into
a few bullets.”

**[DO]** Open **Meetings**, then click the past meeting **“Sprint 5 Review & Planning”**. Scroll through
its **AI summary**, the **Speaking contribution** bars (Trishan 43%, Nischay 23%, …), the **transcript**,
and the **Key decisions** + **Action items** panels. Then glance at **Calendar**.
**Say:** “Every meeting is transcribed and summarized by AI. Here's a past sprint review - FlowAI wrote
the summary, worked out who spoke how much, pulled out the decisions the team made and the action items,
each with an owner. Nobody took a single note. And it all lands on the shared calendar.”

> This meeting is pre-seeded and pre-summarized, so it loads instantly - your most reliable AI moment.
> Lean on it. (To re-seed if needed: `cd backend && uv run python -m scripts.seed_demo_meeting`.)

---

## 2:50 - Tasks, decisions, docs (60 s)

**[DO]** Open **Tasks**. Toggle **list / board**, open a task detail sheet (subtasks, priority, assignee).
**Say:** “Tasks work as a list or a Kanban board - drag to reorder, open any card for subtasks, priority
and assignees.”

**[DO]** Open **Decisions**. Point out the entries **sourced from that meeting** (e.g. “Adopt PostgreSQL…”,
“Use eSewa as the primary payment provider…”) with their meeting source tag.
**Say:** “**Decisions** is a first-class page - teams lose decisions in chat threads, so here they’re
tracked with an owner and a date. See these? FlowAI **extracted them straight from the meeting** we just
watched - the conversation became a decision automatically.”

**[DO]** Open **Docs** - open a doc, show the editor and the AI compose affordance.
**Say:** “Docs is a collaborative editor with AI writing assistance built in.”

---

## 3:50 - AI tools (rapid montage, 45 s)

**[DO]** Quickly visit **AI Code**, **AI Content**, **AI Design**, **Automation** (a few seconds each -
trigger a generation just before if you want it on screen).
**Say:** “Then the AI suite: **AI Code** pairs on programming, **AI Content** generates copy, **AI
Design** produces UI, and **Automation** wires up no-code workflows. The gradient you keep seeing marks
‘this is AI’ - one consistent signal across every module.”

**[DO]** Briefly flash **CRM / Invoicing / Files / Inbox**.
**Say:** “Plus CRM, invoicing, files and a unified inbox - it’s genuinely all-in-one.”

---

## 4:35 - Invite a teammate (35 s)

**[DO]** Open the profile menu → **Invite teammates** (or **Members → Invite**). In the **Invite modal**:
enter an email, **pick a role** (choose **Member** or **Viewer**), and show the generated **invite code +
shareable link** (`/join/<code>`). Copy the link.
**Say:** “As the owner I can invite people and choose their **role at invite time**. FlowAI gives me a
shareable **join link** or a code. Let me accept it as a new person.”

---

## 5:10 - Join as a second user (35 s)

**[DO]** In **Browser B** (logged out), paste the **join link**. Show the join screen - the workspace name
and the role they’ll get - accept, and they land in MedKodr. *(If your invite needs an existing account,
just log Browser B in as **Nischay** instead and narrate that they were invited earlier.)*
**Say:** “Second user, second browser. They see exactly what they’re joining, and as what role, accept,
and they’re in - no friction. Same workspace - but their experience is about to differ, because roles
matter.”

---

## 5:45 - Roles & permissions (70 s) ⭐

**[DO]** Back in **Browser A (Trishan / owner)**: **Settings → Members** and **Settings → Roles &
permissions**. Show the four roles - **Owner · Admin · Member · Viewer** - and the permission matrix.
**Say:** “Four roles. Owners and admins get everything; members create and collaborate; **viewers are
read-only**. And this isn’t just the UI - the **backend enforces every permission**, so hiding a button
is a courtesy, not the security boundary.”

**[DO]** In the **Members** table, use the inline role dropdown to change **Nischay → Viewer** (and, if you
like, promote another member to **Admin**). Show the optimistic update + the entry it writes to the
**activity feed**.
**Say:** “I can change roles right from the members table - it updates instantly and is logged in the
workspace activity feed for accountability. I’ve just made Nischay a viewer.”

**[DO]** Switch to **Browser B (Nischay)** and refresh. Open a page (e.g. Tasks or Settings) and show that
**create / edit / destructive actions are now disabled or hidden** (no ‘New task’, greyed delete).
**Say:** “Here’s the viewer’s reality: the same pages, but create and destructive actions are gone. The
interface adapts to who you are.”

**[DO]** (Optional) In Browser A trigger a **destructive confirm** - *Remove member* or *Delete
workspace* - to show the guard dialog, then **cancel**.
**Say:** “And destructive actions always ask first - error **prevention**, not just error messages.”

> After recording, set **Nischay back to Member** for a clean state next time.

---

## 6:55 - Analytics & admin (30 s)

**[DO]** As the owner, open **Analytics & insights** - show the **interactive charts** (toggle a metric,
hover the donut). If you have a superadmin account, flash the **/admin** platform panel.
**Say:** “Admins get analytics with interactive charts - usage, feature adoption, top users - plus a
separate platform admin panel for superadmins.”

---

## 7:25 - Personalization: theme, language & sidebar (55 s)

**[DO]** Open the **profile menu** (bottom-left). Use the **Appearance** control → **Dark**. Let the whole
app re-skin.
**Say:** “Now the parts I’m most proud of, UX-wise. **Dark mode** - one clear toggle, and the *entire* app
re-skins from a single palette. Even the logo - and the browser-tab favicon - flip to stay visible.”

**[DO]** In the same menu, switch **Language → नेपाली**. Show the nav/labels turn Nepali. Switch back to
English.
**Say:** “And **localization** - English or Nepali, applied live across the app.”

**[DO]** Go to **Settings → Preferences**. In the **Sidebar** card, **hide** a section (e.g. AI Tools) or
expand one and **hide an item** (e.g. Calendar), and **reorder** one - show the left sidebar update live.
**Say:** “Members can even make the workspace their own - reorder or hide sidebar sections, and the
individual items inside them. It's personal, saved per user, and nothing you hide is ever lost - it’s
still one ⌘K search away. Flexibility without the clutter.”

---

## 8:05 - The design system (35 s) ⭐

**[DO]** Navigate to **`/design-system`** (direct URL - deliberately not in any nav). Scroll: color
tokens, typography, buttons, badges, cards, overlays. Toggle its **light/dark** switch.
**Say:** “This is the backbone: a **living design system** at `/design-system`. Every colour, type size
and component is a real token - not a mockup. Because the whole app reads from these tokens, consistency
is *built in*, and theming was a one-file change. There’s also a Storybook catalogue and a written spec.”

---

## 8:40 - UX principles: heuristics & Laws of UX (50 s) ⭐ (module tie-in)

**Say (over a slow scroll / quick re-tour of the dashboard):**

“Finally, the UX thinking - this was designed against **Nielsen’s heuristics** and the **Laws of UX**, and
every claim is documented against the code.

**Nielsen -**
- **Visibility of system status**: live presence, typing dots, toasts, the AI ‘thinking’ state - and
  the **browser tab title updates per page** so you always know where you are.
- **Match with the real world**: real vocabulary - channels, DMs, decisions - and human dates like ‘2
  hours ago’.
- **Consistency & standards**: one token layer - that design system - so a green pill always means the
  same thing.
- **Error prevention**: confirm dialogs before anything destructive.
- **Help users recover from errors**: raw AI provider errors are rewritten into plain language.

**Laws of UX -**
- **Aesthetic–Usability Effect**: a polished, cohesive system earns trust.
- **Hick’s Law**: navigation is chunked into three small groups, not one long list, to cut choice
  overload.
- **Jakob’s Law**: I borrowed conventions from Slack, Notion and Linear so it feels instantly familiar.
- **Fitts’s Law**: primary actions are large and edge-anchored.
- **Doherty Threshold**: optimistic UI keeps everything under that ~400 ms ‘in-flow’ feel.

Every one maps to a real implementation in the code, written up in a full documentation suite.”

---

## 9:30 - Close (10 s)

**[DO]** Return to the dashboard.
**Say:** “That’s FlowAI: a complete, AI-native workspace with real roles and permissions, a themeable
localized interface, and a design system built on solid UX principles. Thanks for watching.”

---

## Appendix - “every important page” checklist

Tick these off while recording so nothing important is missed:

**Public:** Landing page (`/`) · Login · Signup · Onboarding · Join (`/join/<code>`) · `/design-system`
**Core workspace:** Dashboard/Home · Chat · Inbox · Meetings · Calendar · Tasks · Decisions · Files · Docs · Members
**AI tools:** AI Code · AI Content · AI Design · Automation
**Business:** CRM · Invoicing · Timesheet · Email · GitHub · Integrations · Billing
**Admin & settings:** Settings (General · Members · **Roles & permissions** · Integrations · AI · Security · Notifications · Billing) · Analytics · `/admin` (superadmin)
**System & profile:** Profile · **Dark mode** · **Language (EN/नेपाली)** · **Preferences → customizable sidebar** · **`/design-system`**

> If you’re tight on time, the ⭐ scenes (Roles & permissions, Design system, UX principles) are the ones
> to protect - they carry the most marks for a UX module. Trim the AI-tools montage and the business-page
> flashes first.
