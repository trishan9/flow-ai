<div align="center">

# FlowAI

### The AI-native workspace for modern teams

**Chat · Tasks · Docs · Meetings · Decisions · and a full AI suite — unified in one intelligent workspace.**

Built with Next.js 16 + React 19 on the front end and FastAPI + PostgreSQL on the back end, with AI powered by OpenAI, Google Gemini and Anthropic.

</div>

---

## Table of contents

- [What is FlowAI](#what-is-flowai)
- [Why FlowAI](#why-flowai)
- [Features](#features)
- [How it works (architecture)](#how-it-works-architecture)
- [Tech stack](#tech-stack)
- [The AI layer](#the-ai-layer)
- [Roles & permissions](#roles--permissions)
- [Design & user experience](#design--user-experience)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts & commands](#scripts--commands)

---

## What is FlowAI

FlowAI is an **all-in-one team workspace** that replaces the handful of tools most teams juggle every
day — a chat app, a task board, a docs tool, a meetings tool, a knowledge base — and weaves **AI through
every one of them**. Instead of switching between six tabs, your team communicates, plans, writes,
decides and ships from a single, fast, beautifully consistent app.

Every morning FlowAI greets you with an **AI briefing** that summarizes what happened overnight and
what needs your attention. It **summarizes your busy channels**, **turns meetings into decisions and
action items**, **writes and reviews code**, **drafts docs and content**, and **automates the busywork**
— all inside your workspace, with your data.

In plain terms: it is what you would get if Slack, Notion, Linear, Asana and an AI assistant were built
as one product from day one.

## Why FlowAI

- **One app instead of six.** Communication, planning, knowledge and AI in a single workspace — no more
  context-switching or copy-pasting between tools.
- **AI that does the work, not just a chatbot.** AI is built into the dashboard, chat, docs, meetings,
  code and automations — not bolted on as a side panel.
- **Genuinely real-time.** Live chat presence and typing, live video meetings, and instant, optimistic
  UI that updates the moment you act.
- **Secure by construction.** Every permission is enforced on the server, third-party tokens are
  encrypted at rest, and AI-generated code runs in isolated sandboxes.
- **Polished and accessible.** A token-driven design system, full light/dark theming, English/Nepali
  localization, and accessibility baked in.

---

## Features

### Workspace & collaboration
- **Multi-workspace** with a quick workspace switcher and per-workspace membership.
- **Team chat** — channels and direct messages, live **presence** and **typing** indicators, threaded
  replies, message reactions, **@mentions**, a rich text composer, drag-and-drop **file uploads**, and
  one-click **AI channel summaries**.
- **Members management** — invite by email or shareable link, assign roles at invite time, change roles
  inline, and remove members (with confirmation and toasts).
- **Universal search** across tasks, docs, decisions, meetings and messages.
- **Notifications & activity feed** — an inbox of unread notifications and a live workspace activity log.

### Planning & execution
- **Tasks** in three views — **Kanban board**, **list/table**, and **calendar** — with drag-and-drop,
  priorities, story points, sprints, assignees, due dates, filters and a full **task detail** view with
  user-story description and acceptance criteria.
- **Projects** with create/read/update/delete and role-based access.
- **Calendar** — tasks and meetings on one shared, timezone-aware calendar.

### Knowledge & decisions
- **Docs** — a collaborative rich-text editor (headings, lists, to-dos, code, toggles) with a document
  tree, groups/pages hierarchy, and **AI edit** via @mention to rewrite or draft in place.
- **Decisions** — a dedicated feed of **AI-extracted decisions** from chats and meetings, each with an
  owner, date, tags and a link back to the source, plus a "log a decision" flow.

### Meetings
- **Live video meetings** (LiveKit) with a full room UI.
- **AI meeting intelligence** — automatic **summaries**, **action items**, extracted **decisions**, a
  timestamped **transcript**, and **speaking-time stats** per attendee.

### AI suite
- **AI Code** — a pair-programmer that writes and edits code and **runs it in an isolated sandbox**,
  with a live editor and preview.
- **AI Content** — generate blog posts, social and marketing copy with tone and length controls.
- **AI Design** — describe a screen and get high-fidelity UI suggestions.
- **Automations** — a visual, node-based workflow builder (triggers → actions) with a background
  execution engine and run logs.
- **AI Code Review** — FlowAI reviews pull requests and suggests fixes with severity levels.

### Business modules
- **CRM**, **Invoicing** (PDF export), **Timesheet**, and a **Files** manager.
- **Billing** — plans (Starter / Pro / Team), **AI credit** metering and limits, billing history with
  invoice downloads, and top-ups via **eSewa**, plus Stripe / Khalti / LemonSqueezy support.

### Insights & admin
- **Dashboard / Home** — a personalized greeting, **AI morning briefing**, stat tiles, "your day",
  project health ("project pulse"), team workload, and a live activity feed.
- **Analytics** — interactive charts for task trends, team contribution, workload balance and AI
  adoption.
- **Platform admin panel** for superadmins, with reports and audit logs.

### Integrations
GitHub, Slack, Notion, Figma, Linear, Jira, **Google Drive / Gmail / Calendar / Sheets**, Discord — plus
payment providers (eSewa, Stripe, Khalti). OAuth tokens are **encrypted at rest**.

### Accounts & onboarding
- Email/password auth, **Google** and **GitHub** OAuth, forgot/reset password, email verification.
- A guided **onboarding** flow (name your workspace, import your tools) so no one lands on an empty app.
- A public **marketing landing page** with a light/dark toggle, and a live **design-system reference**
  page.

### Personalization
- **Light / dark theme** across the entire app (one-file palette override), with a theme toggle.
- **Localization** — English and नेपाली (Nepali), switchable live and from workspace settings.
- **Profile** and per-user preferences (timezone, locale, notifications).

---

## How it works (architecture)

```
┌────────────────────────────┐        HTTPS / cookies         ┌────────────────────────────┐
│  Next.js 16 frontend       │  ───────────────────────────►  │  FastAPI backend           │
│  (App Router, React 19)    │   REST /api/v1/*  +  SSE        │  (async Python)            │
│  - typed API clients       │  ◄───────────────────────────  │  endpoints → services      │
│  - design-system tokens    │        WebSocket (chat)         │  SQLAlchemy 2.0 (async)    │
└────────────────────────────┘                                 └──────────────┬─────────────┘
                                                                               │ asyncpg
   LiveKit (video)   e2b (code sandbox)   AI providers                         ▼
   Resend (email)    OAuth integrations   (OpenAI / Gemini / Anthropic)   PostgreSQL
```

- The **frontend** (Next.js App Router) renders server components for initial data and client components
  for interactivity. All backend calls go through typed clients, and Next rewrites `/api/*` to the
  backend so the browser talks to a single origin.
- The **backend** is layered as **endpoints → services → models**: routers handle HTTP and validation,
  services hold the business logic and permission checks, and models are async SQLAlchemy ORM over
  PostgreSQL. Schema changes are versioned with Alembic migrations.
- **Authentication** issues short-lived **access** and longer-lived **refresh** JWTs as httpOnly
  cookies; the client refreshes transparently on expiry. Google/GitHub OAuth is supported. Sessions are
  tracked server-side so users can review and revoke them.
- **Authorization** is centralized and **enforced on the server** for every mutation — the UI only
  hides buttons for convenience, never as the security boundary.
- **Real-time**: chat runs over **WebSockets** (presence, typing, reactions); meetings use **LiveKit**;
  AI responses **stream token-by-token over Server-Sent Events** for a responsive feel.
- **AI-generated code executes in isolated e2b cloud sandboxes**, never on the app server.
- **Automations** run through a background workflow engine with time-based scheduling (APScheduler).

---

## Tech stack

**Frontend**

| Area | Choices |
|---|---|
| Framework | Next.js 16, React 19, TypeScript, Turbopack |
| Styling | Tailwind v4, shadcn on Base UI, a token-driven design system (CSS variables) |
| Editors | TipTap (docs/chat), CodeMirror + Sandpack (AI Code), Prism |
| Visual builders | React Flow (automations), FullCalendar, dnd-kit (task board) |
| Real-time & media | LiveKit client + components |
| Forms & data | react-hook-form + zod, typed fetch clients, SSE streaming |
| UI | lucide-react icons, sonner toasts, react-markdown + DOMPurify |
| Tooling | Storybook, Vitest + React Testing Library |

**Backend**

| Area | Choices |
|---|---|
| Framework | FastAPI (async, Uvicorn) |
| Data | SQLAlchemy 2.0 (async) + asyncpg → PostgreSQL, Alembic migrations |
| Auth | JWT (PyJWT) + bcrypt, httpOnly cookies, Google/GitHub OAuth |
| AI | OpenAI, Google Gemini, Anthropic SDKs |
| Real-time / media | LiveKit, WebSockets |
| Code execution | e2b cloud sandboxes |
| Scheduling | APScheduler (automations) |
| Email / uploads | Resend, Cloudinary |
| Integrations | Notion, Google Sheets (gspread), Google/GitHub via httpx OAuth |
| Payments | eSewa, Stripe, Khalti, LemonSqueezy |
| Documents | python-pptx (decks), reportlab (PDF) |
| Security | `cryptography` for encrypting integration tokens at rest |

---

## The AI layer

FlowAI's AI service is **provider-agnostic** — the same feature code runs on any configured model,
chosen at runtime by which API key is present:

- **OpenAI** is used when `OPENAI_API_KEY` is set (preferred),
- otherwise it falls back to **Google Gemini** (`gemini-2.5-flash` / `-lite`),
- with **Anthropic** also available.

Every AI feature — the morning briefing, chat summaries, doc editing, AI Code/Content/Design,
automation actions, decision extraction and meeting summaries — flows through this layer. Responses
**stream** to the UI, and raw provider errors (quota blobs, rate-limit dumps) are **rewritten into
plain-language messages** so users never see a stack trace. Usage is metered per workspace against plan
limits (surfaced as "AI credits").

---

## Roles & permissions

Four workspace roles, enforced server-side:

| Role | Can do |
|---|---|
| **Owner** | Everything, including transfer ownership and delete the workspace |
| **Admin** | Manage members, projects, settings and integrations |
| **Member** | Create and collaborate on tasks, docs, chat, meetings and decisions |
| **Viewer** | Read-only access — create and destructive actions are hidden/disabled |

Roles can be assigned at invite time and changed inline from the members table; changes are logged to
the workspace activity feed.

---

## Design & user experience

FlowAI is built on a **single design system** — one token layer (colors, typography, spacing,
elevation, motion) that every component reads from. Because nothing is hard-coded, the look stays
consistent by construction and **theming is a one-file change**. A live, browsable version of the whole
system ships at **`/design-system`**, and components are catalogued in **Storybook**.

- **Theming** — full **light and dark** modes across the app, driven by one palette override; the brand
  mark and favicon are theme-aware. A public landing page and the design-system page both have their own
  toggles.
- **Localization** — the interface is available in **English and Nepali**, switchable live.
- **Accessibility** — a skip-to-content link, semantic landmarks, keyboard focus rings on every
  interactive control, ARIA labels on icon buttons, `prefers-reduced-motion` support, and contrast-aware
  color tokens.
- **Responsive** — every screen adapts from wide desktop down to mobile; tables and toolbars scroll
  rather than break the layout.
- **Considered interactions** — optimistic UI for instant feedback (with the server as the source of
  truth), skeleton loading states, empty-state prompts, success/error toasts, confirm dialogs before
  destructive actions, and per-page browser-tab titles so you always know where you are.

The product was designed against established UX principles — **Nielsen's usability heuristics** (visible
system status, match to the real world, user control and freedom, consistency, error prevention and
recovery, recognition over recall, flexibility, minimalist design, help) and the **Laws of UX**
(Aesthetic-Usability, Hick's, Fitts's, Jakob's, Miller's/chunking, Doherty threshold). In practice that
shows up as chunked navigation, familiar Slack/Notion-style conventions, large edge-anchored primary
actions, plain-language AI error recovery, and a fast, in-flow feel throughout.

---

## Project structure

```
flow-ai/
├── frontend/                 # Next.js 16 app (App Router)
│   ├── app/                  # routes: (auth), w/[workspaceId]/*, onboarding, admin, design-system, ...
│   ├── components/           # layout, flowai screens, ui (shadcn), landing, auth, modals
│   ├── lib/                  # api clients, theme, i18n, data helpers
│   ├── contexts/             # current-user, permissions, workspace
│   └── .storybook/           # component catalogue
├── backend/                  # FastAPI app
│   ├── app/
│   │   ├── api/v1/endpoints/ # ~37 routers (auth, tasks, chat, ai, meetings, billing, admin, ...)
│   │   ├── services/         # business logic (ai/, permissions, livekit, sandbox, automations, ...)
│   │   ├── models/           # ~23 SQLAlchemy models
│   │   └── core/             # config, database, security, crypto, ratelimit
│   ├── migrations/           # Alembic
│   └── scripts/              # seed_demo, seed_my_workspace, grant_admin, set_ws_role
└── docs/                     # technical & product documentation
```

---

## Getting started

### Prerequisites
- **Node.js** 20+ and **pnpm**
- **Python** 3.13+ and **uv**
- **PostgreSQL** 14+
- (Optional, for full functionality) API keys — see [Environment variables](#environment-variables)

### 1. Backend

```bash
cd backend
cp .env.example .env          # then fill in DB_URL and any API keys you have
uv sync                       # install dependencies
uv run alembic upgrade head   # create the database schema
uv run python -m scripts.seed_demo   # (optional) seed demo workspace + users
uv run fastapi dev app/main.py       # run at http://localhost:8000
```

API docs (Swagger) are served at `http://localhost:8000/api/v1/docs`.

### 2. Frontend

```bash
cd frontend
cp .env.example .env.local     # set API_URL if the backend isn't on :8000
pnpm install
pnpm dev                       # run at http://localhost:3000
```

Open **http://localhost:3000** — you'll land on the marketing page; sign up or log in to enter the app.
If you seeded demo data, the seed script prints login credentials (all share one password).

### 3. Live video (optional)
Meetings use LiveKit. Set the `LIVEKIT_*` variables, or run the included helper (`start-livekit.ps1`) for
a local server.

---

## Environment variables

Set these in `backend/.env` (all optional keys degrade gracefully — a missing AI key simply reports AI
features as unavailable rather than crashing):

| Variable | Purpose |
|---|---|
| `DB_URL` | PostgreSQL connection string (**required**) |
| `SECRET_KEY`, `JWT_SECRET_KEY` | App + token signing secrets (**required**) |
| `OPENAI_API_KEY` | OpenAI (preferred AI provider) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google Gemini (default AI provider) |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Anthropic |
| `ELEVENLABS_API_KEY` | Voice features |
| `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` | OAuth login + integrations |
| `RESEND_API_KEY`, `EMAIL_FROM` | Transactional email |
| `CLOUDINARY_*` | Image/file uploads |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY/SECRET` | Video meetings |
| `E2B_API_KEY` | Sandboxed code execution |
| `STRIPE_SECRET_KEY`, `KHALTI_SECRET_KEY`, `LEMONSQUEEZY_*` | Billing / payments |
| `FRONTEND_URL`, `API_BASE_URL` | URLs for CORS, OAuth callbacks and links |

The frontend needs `API_URL` (backend origin) in `frontend/.env.local`.

---

## Scripts & commands

**Frontend** (`cd frontend`)

| Command | Description |
|---|---|
| `pnpm dev` | Run the app (Turbopack) |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm test` / `pnpm test:watch` | Unit tests (Vitest) |
| `pnpm storybook` / `pnpm build-storybook` | Component catalogue |

**Backend** (`cd backend`)

| Command | Description |
|---|---|
| `uv run fastapi dev app/main.py` | Run the API (reload) |
| `uv run alembic upgrade head` | Apply migrations |
| `uv run python -m scripts.seed_demo` | Seed a demo workspace with users and data |
| `uv run python -m scripts.grant_admin <email>` | Grant platform superadmin |

---

<div align="center">

**FlowAI** — bring your team's work together.

</div>
