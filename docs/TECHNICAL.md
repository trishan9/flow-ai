# FlowAI — Technical Implementation

How FlowAI is actually built: the stack, the backend and frontend architecture, the AI layer, real-time
systems, code execution, automations, and integrations. This is the engineering reference (UX is covered
separately in `docs/ux/` and `docs/DESIGN-SYSTEM.md`).

---

## 1. High-level architecture

```
┌────────────────────────────┐        HTTPS / cookies         ┌────────────────────────────┐
│  Next.js 16 frontend       │  ───────────────────────────►  │  FastAPI backend           │
│  (App Router, React 19)    │   REST  /api/v1/*  +  SSE       │  (async Python)            │
│  - typed API clients       │  ◄───────────────────────────  │  - endpoints → services    │
│  - design system           │        WebSocket (chat)         │  - SQLAlchemy 2.0 (async)  │
└────────────────────────────┘                                 └──────────────┬─────────────┘
                                                                               │ asyncpg
        LiveKit (video)   e2b (code sandbox)   AI providers                    ▼
        Resend (email)    OAuth integrations   (OpenAI / Gemini / Anthropic)  PostgreSQL
```

- **Frontend** (`frontend/`): Next.js App Router app. Server components fetch initial data; client
  components handle interactivity. All backend calls go through typed clients in `lib/api/*`.
- **Backend** (`backend/`): FastAPI app, layered as **endpoints → services → models**, on async
  SQLAlchemy over PostgreSQL. Next rewrites `/api/*` to the backend (`next.config.ts`), so the browser
  talks to one origin.
- **External systems**: AI providers (OpenAI / Google Gemini / Anthropic), LiveKit (meeting video),
  e2b (sandboxed code execution), Resend (transactional email), and OAuth integrations
  (GitHub, Google Drive/Gmail/Calendar/Sheets, Notion).

---

## 2. Tech stack

### Frontend
- **Next.js 16.2.6** (a modified build — see `frontend/AGENTS.md`), **React 19.2.4**, **TypeScript**,
  **Turbopack**, **pnpm**.
- **Styling**: Tailwind v4 (`@tailwindcss/postcss`) + the FlowAI design system (`app/flowai-scope.css`,
  token-driven) + shadcn components built on **Base UI** (`@base-ui/react`); `class-variance-authority`,
  `clsx`, `tailwind-merge`.
- **Forms & validation**: `react-hook-form` + `zod` (`@hookform/resolvers`).
- **Rich editing**: **TipTap** (docs editor, chat composer — mentions, links, placeholders);
  **CodeMirror** / `@uiw/react-codemirror` + **Sandpack** (`@codesandbox/sandpack-react`) for the AI
  Code live editor/preview; **Prism** for read-only highlighting.
- **Visual builders**: **React Flow** (`@xyflow/react`) for the Automation canvas; **FullCalendar** for
  the calendar; **dnd-kit** for the task board.
- **Real-time**: **LiveKit** client + components (`@livekit/components-react`) for meetings.
- **AI output**: `react-markdown` + `remark-gfm`, sanitized with `dompurify`; `jspdf` for client-side PDF.
- **UI misc**: `lucide-react` (icons), `sonner` (toasts).
- **Tooling**: Storybook (`@storybook/react-vite`) + Vitest for component QA.

### Backend
- **FastAPI** (`fastapi[standard]`, Uvicorn), **Python async** throughout.
- **Data**: **SQLAlchemy 2.0** (async) + **asyncpg** → **PostgreSQL**; **Alembic** migrations;
  `pydantic-settings` for config.
- **Auth**: `pyjwt` (JWT), `passlib[bcrypt]` / `bcrypt` (password hashing).
- **AI SDKs**: `openai`, `google-genai`, `anthropic`.
- **Real-time / media**: `livekit-api`.
- **Code execution**: `e2b` (cloud sandboxes).
- **Scheduling**: `apscheduler` (automations).
- **Email**: `resend`.
- **Integrations**: `notion-client`, `gspread` (Sheets), Google/GitHub via `httpx` OAuth;
  `cryptography` to encrypt stored integration tokens.
- **Documents**: `python-pptx` (decks), `reportlab` (PDFs).

---

## 3. Backend architecture

Layered, with a clear request lifecycle:

```
HTTP request
  → api/v1/endpoints/<domain>.py     (routing, request/response schemas, auth dependency)
    → app/services/<domain>.py       (business logic, permission checks, external calls)
      → app/models/<domain>.py       (SQLAlchemy ORM) → PostgreSQL (async session)
```

- **`app/core/`** — cross-cutting infrastructure:
  - `config.py` — typed settings from env (DB URL, provider keys, OAuth secrets, LiveKit, e2b…).
  - `database.py` — async engine + `AsyncSessionLocal`; sessions injected per request.
  - `dependencies.py` — FastAPI dependencies (current user, current workspace, DB session).
  - `security.py` / `crypto.py` — JWT issue/verify; Fernet/AES encryption for integration tokens.
  - `ratelimit.py`, `exceptions.py`, `logging.py`.
- **`app/api/v1/endpoints/`** — ~37 routers, one per domain (auth, workspaces, tasks, chat, ai, aicode,
  meetings, billing, integrations, admin, health, …).
- **`app/services/`** — the logic: `permissions.py`, `ai/` (see §5), `livekit.py`, `sandbox.py`,
  `automation_runner.py` + `automation_scheduler.py`, `gdrive.py`/`gmail.py`/`gcalendar.py`/`github.py`,
  `billing/`, `notify.py`, `uploads.py`, `pptx_export.py`, `limits.py`.
- **`app/models/`** — ~23 ORM modules (user, session, workspace, role, task, chat, meeting, calendar,
  file, notification, content, codegen, design, automation, crm, invoice, billing, timesheet, usage,
  drive, email, integration, platform).
- **Migrations**: Alembic (`backend/migrations/`, `alembic.ini`). Schema changes are versioned, not
  auto-synced.

---

## 4. Authentication & authorization

**Authentication.**
- Email/password (bcrypt) **and** OAuth (Google, GitHub) via `endpoints/oauth.py`.
- On login the server issues a short-lived **access JWT** and a longer-lived **refresh JWT**, set as
  **httpOnly cookies** (`flowai_access`, `flowai_refresh`). The frontend never handles raw tokens.
- The `frontend/proxy.ts` edge middleware gates routes: logged-out users hitting a protected path are
  redirected to `/login?redirect=…`; a valid *refresh* cookie counts as "logged in" so sessions don't
  bounce mid-life. `/legal` and `/design-system` are allow-listed as open.
- The frontend `lib/api/http.ts` client sends cookies, and transparently refreshes the access token on
  401 using the refresh cookie.
- Sessions are tracked server-side (`models/session.py`) so users can list and revoke active sessions.

**Authorization (roles & permissions).**
- Four workspace roles: **owner · admin · member · viewer**.
- `services/permissions.py` is the single source of truth. Owners/admins receive the full permission
  set; members and viewers get scoped subsets. **Every mutation checks permissions server-side** — the
  UI hiding a button is convenience, not the security boundary.
- The frontend mirrors this in `contexts/permissions.tsx` purely to adapt the UI (hide/disable actions);
  it never grants access.

---

## 5. The AI layer

`app/services/ai/` is **provider-agnostic**, so the same feature code runs on any configured model.

- **Providers**: **OpenAI** (`openai`), **Google Gemini** (`google-genai`), and **Anthropic**
  (`anthropic`). Selection is runtime, key-driven: **OpenAI is preferred when `OPENAI_API_KEY` is set**,
  otherwise it falls back to **Gemini** (`gemini-2.5-flash` / `gemini-2.5-flash-lite`, configurable via
  `GEMINI_MODEL`). `client.py` builds the client; `gemini.py` exposes `ai_active()` / `openai_active()`
  and the active model.
- **Streaming**: responses stream token-by-token over **Server-Sent Events**; the frontend consumes them
  via `lib/api/stream.ts` (used by chat, AI Content, briefings) for a responsive, in-flow feel.
- **Error humanization**: `humanize_ai_error` converts raw provider errors (quota JSON blobs, rate-limit
  dumps) into one plain-language sentence, so users never see a stack trace or a 500-line quota object.
- **Feature services**:
  - `gemini.py` — the general completion/stream entrypoint (briefings, chat answers, summaries, content).
  - `code_agent.py` — the AI Code pair-programmer (generate/edit code, run in a sandbox — see §7).
  - `decision_extractor.py` — pulls structured **decisions** out of chat/meeting text.
  - `voice.py` — voice/TTS features.
- **Where AI shows up**: the dashboard **Morning Briefing**, chat **Summarize** + AI replies, AI Code, AI
  Content, AI Design, decision extraction, and meeting summaries — each hitting `endpoints/ai.py`,
  `aicode.py`, `design.py`, `dashboard.py`, or `meetings.py`.
- **Usage & limits**: `models/usage.py` + `services/limits.py` meter AI usage per workspace against plan
  limits (surfaced on the dashboard as "AI credits").

---

## 6. Real-time systems

- **Chat** (`endpoints/chat.py`): a **WebSocket** per channel/DM delivers messages, presence, typing
  indicators and reactions live. The frontend builds an authenticated `wss://…/chat/<id>?token=…` URL
  (`lib/api/chat.ts`) and renders with the TipTap composer; messages are Markdown, sanitized on render.
- **Meetings** (`endpoints/meetings.py` + `services/livekit.py`): **LiveKit** provides the video/audio
  room. The backend mints a scoped LiveKit access token per participant; the frontend joins with
  `@livekit/components-react`. Past meetings are transcribed and AI-summarized, with action items
  extracted.
- **Notifications / activity**: unread notifications (`notifications.py`) and the workspace activity feed
  (`activity.py`) keep the dashboard and inbox current; the frontend polls on an interval.

---

## 7. Code execution (AI Code)

- **e2b sandboxes** (`services/sandbox.py`, `endpoints/aicode.py`): AI-generated code runs in an
  **isolated cloud sandbox**, never on the app server. The backend spins up a sandbox, executes the code,
  and streams stdout/stderr/results back.
- The frontend AI Code screen pairs a **CodeMirror** editor (JS/Python language modes) with a **Sandpack**
  live preview, and a chat-driven `code_agent` that can propose and apply edits.

---

## 8. Automations

- **Builder**: a visual **React Flow** (`@xyflow/react`) canvas where users wire triggers → actions.
- **Execution**: `services/automation_runner.py` executes a workflow; `automation_scheduler.py` uses
  **APScheduler** to run time-based triggers. Definitions persist in `models/automation.py`
  (`endpoints/automations.py`).

---

## 9. Integrations

- **OAuth connect flows** for **GitHub, Google Drive, Gmail, Google Calendar** (`services/github.py`,
  `gdrive.py`, `gmail.py`, `gcalendar.py`; `endpoints/oauth.py`, `integrations.py`), plus **Notion**
  (`notion-client`) and **Google Sheets** (`gspread`).
- **Token security**: access/refresh tokens for connected accounts are **encrypted at rest** with
  `cryptography` via `core/crypto.py` (`models/integration.py`), not stored in plaintext.
- **Billing**: `services/billing/` + `models/billing.py` / `invoice.py` handle plans, usage-based limits,
  and invoices; invoices export to PDF (`reportlab`). Decks/exports use `python-pptx`.

---

## 10. Feature modules (endpoint ↔ screen)

| Domain | Backend endpoint | Frontend screen | Notes |
|---|---|---|---|
| Auth | `auth`, `oauth`, `password` | login / signup / onboarding | JWT cookies, OAuth |
| Workspaces & members | `workspaces`, `people`, `roles` | Members, Settings | roles/permissions |
| Tasks | `tasks`, `projects` | Tasks (list + dnd board) | dnd-kit |
| Chat | `chat` (WS) | Chat | TipTap, presence, AI summarize |
| Meetings | `meetings` | Meetings | LiveKit + AI summaries |
| Calendar | `calendar` | Calendar | FullCalendar |
| Docs | `docs` | Docs | TipTap + AI compose |
| Decisions | `decisions` | Decisions | AI decision extraction |
| AI tools | `ai`, `aicode`, `design`, `automations` | AI Code / Content / Design / Automation | providers §5, e2b §7, React Flow §8 |
| Business | `crm`, `invoices`, `billing`, `timesheet`, `email` | CRM / Invoicing / Billing / Timesheet / Email | |
| Files | `files`, `uploads` | Files | |
| Insights | `dashboard`, `analytics`, `activity`, `notifications` | Home, Analytics, Inbox | |
| Platform admin | `admin`, `admin_reports`, `platform` | `/admin` | superadmin only |
| Ops | `health` | — | liveness + DB check |

---

## 11. Frontend architecture

- **Routing**: Next.js **App Router**. Workspace screens live under `app/w/[workspaceId]/<route>/`; a
  server `layout.tsx` guards auth and loads the workspace. Standalone routes: `(auth)/*`, `onboarding`,
  `join/[code]`, `admin`, `legal`, `design-system`.
- **Data layer**: one typed client per domain in `lib/api/*` over a shared `http.ts` fetch wrapper
  (credentialed, auto-refresh on 401) and `stream.ts` for SSE. Server components fetch initial data;
  client components mutate and revalidate.
- **State**: React context for cross-cutting state — `current-user`, `permissions`, `workspace-context`,
  plus theme (`lib/theme.tsx`) and i18n (`lib/i18n.tsx`) providers.
- **Design system**: token-driven CSS under `.flowai-scope` (`app/flowai-scope.css`) with shadcn/Base UI
  primitives bridged in; documented in `docs/DESIGN-SYSTEM.md` and browsable at `/design-system`.
- **Wayfinding**: per-page browser-tab titles via Next's metadata API — each route exports a `title`
  (server `page.tsx`, or a one-line server `layout.tsx` for client pages) composed with the root
  `"%s · FlowAI"` template, so tabs read "Chat · FlowAI", "Tasks · FlowAI". The favicon (`app/icon.svg`)
  is theme-aware (white on dark tab bars).

---

## 12. Dev, build & test

- **Frontend**: `pnpm dev` (Turbopack), `pnpm build` / `pnpm start`, `pnpm storybook` /
  `pnpm build-storybook`, `pnpm test` (Vitest + React Testing Library).
- **Backend**: run with Uvicorn (`fastapi[standard]`); dependencies and scripts via **uv**
  (`uv run python -m scripts.<name>` — e.g. `seed_demo`, `seed_my_workspace`, `grant_admin`,
  `set_ws_role`). Schema via `alembic upgrade head`.
- **Config**: environment-driven (`app/core/config.py` / `backend/.env.example`) — DB URL, provider API
  keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`), OAuth client secrets, LiveKit keys, e2b
  key, Resend key. Missing optional keys degrade gracefully (e.g. no AI key → AI features report
  unavailable rather than crash).

---

## 13. Notable engineering decisions

- **Provider-agnostic AI** — one interface over OpenAI/Gemini/Anthropic, key-driven at runtime, so the
  app isn't locked to a vendor and degrades gracefully when a key is absent.
- **Server-enforced permissions + optimistic UI** — snappy interactions without trusting the client.
- **Token-driven design system** — theming (light/dark) is a one-file palette override; see
  `docs/DESIGN-SYSTEM.md`.
- **Isolated code execution** — AI-generated code runs in e2b sandboxes, never in-process.
- **Encrypted integration tokens** — third-party OAuth tokens are encrypted at rest.
- **Streaming everywhere it matters** — SSE for AI output, WebSocket for chat, LiveKit for meetings.
