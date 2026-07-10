# Screenshot & Annotation Guide — Laws of UX (in depth)

A step-by-step capture guide for the [UX-Laws evaluation](./01-UX-Laws-Evaluation.md). Every figure
is **verified against the running app and the source code** (the **Evidence** line cites the real file).
For each figure you get: exactly **where to go** (the click path from login), **what to capture**, and
**which elements to box in red** 🟥 — each with the label to write next to it.

---

## 0. Setup (once, before capturing)

1. **App running** (`localhost:3000`). **Log in as the owner** so every screen is available:
   `localhost:3000` → **Sign in** → **Trishan Wagle** (`mailtotrishan@gmail.com`, your password) →
   you land on **Home / Dashboard** (`/w/…/dashboard`). This is the **starting page** for most figures.
2. **Consistency:** capture at **1280×800** (or 1440×900), **100% zoom**, **Light theme**, **English**
   (except Figure L1b, which is deliberately dark).
3. **Warm up AI once** (open the dashboard so the AI briefing has generated) so no figure shows a
   "thinking…" state. The seeded meeting **"Sprint 5 Review & Planning"** already has its AI summary.
4. **A second browser** (logged in as **Nischay** — `nischay@flowai.dev` / `Flowai2026!`) is only needed
   if you want a "typing…" frame in Figure H-style shots; the laws below don't require it.
5. **Annotation:** boxes are **red rectangles** 🟥. Reserve **amber** 🟧 only for the honest-limitation
   figures at the end. Use arrows to point at a small affordance.
6. **File naming:** `figL01-flowai.png`, `figL02a-flowai.png`, … so they stay ordered.

> Per figure: **Navigate** = click path · **Capture** = what's on screen · **🟥 Red boxes** = numbered
> elements + the label for each · **Why** = the mechanism · **Evidence** = verified source.

---

## Figure L1 — Aesthetic-Usability Effect
**Caption.** *One design-token layer gives every surface consistent elevation, spacing and typography, raising perceived usability and trust.*
**Navigate.** You're on **Dashboard**. Let the **AI briefing** + the **metric-tile row** fully load.
**Capture.** Full viewport (top of the dashboard).
**🟥 Red boxes.** (1) One box spanning the **briefing card + the 4 metric tiles** → *"Unified elevation, spacing & type from one token layer."*
**Why.** Polish is perceived as usability; because it lives in tokens, it's consistent by construction.
**Evidence.** `frontend/app/flowai-scope.css` (shadow/spacing/type tokens).

## Figure L1b — Aesthetic-Usability, dark theme (two-part)
**Caption.** *The same token layer drives a full dark theme — one palette override re-skins every surface, and the logo auto-inverts to white.*
**Navigate.** Profile menu (bottom-left) → **Appearance → Dark**. Part A: stay on Dashboard. Part B: click **Chat**.
**Capture.** A) dashboard in dark. B) chat in dark.
**🟥 Red boxes.** A: box the now-**white FlowAI logo** → *"Logo auto-inverts for contrast."* B: box the whole dark chat → *"One `data-theme` override re-skins every screen — no per-screen work."*
**Why.** A cohesive opt-in dark theme raises perceived quality; token indirection keeps it consistent.
**Evidence.** `app/flowai-scope.css` (dark block + `img[alt="FlowAI"]` invert), `lib/theme.tsx`.

## Figure L2 — Hick's Law (two-part)
**Caption.** *24 modules are chunked into three labelled groups, and a ⌘K palette replaces menu-hunting — both cut choices per decision.*
**Navigate.** A: on any page, sidebar expanded. B: press **⌘K** (Ctrl+K).
**Capture.** A) full sidebar. B) the open command palette.
**🟥 Red boxes.** A: three boxes on the group headers **WORKSPACE / AI TOOLS / SETTINGS** → *"24 modules → 3 scannable groups."* B: box the palette **search input** → *"Type-to-act replaces deep menus."*
**Why.** Decision time rises with the number/complexity of choices; grouping + one entry point keep options low.
**Evidence.** `Sidebar.tsx` (`SectionLabel` for `section.workspace/aiTools/settings`), `Topbar.tsx` ⌘K → `CommandPalette.tsx`.

## Figure L3 — Fitts's Law
**Caption.** *Dashboard metric tiles are whole-card click targets with a hover lift and keyboard support — maximising target size.*
**Navigate.** Dashboard → **hover** the **"Tasks in flight"** tile until it lifts and the ↗ arrow shows.
**Capture.** The metric-tile row (with one tile hover-lifted).
**🟥 Red boxes.** (1) The **entire tile** edge-to-edge → *"Whole card is the target, not just the number."* (2) arrow → the **↗ cue** → *"Hover + keyboard focusable."*
**Why.** Acquisition time falls as target size grows; a full card beats a small number.
**Evidence.** `dashboard/page.tsx` `StatCard` — `role="button"`, `tabIndex`, `.card-interactive`, `onClick`.

## Figure L4 — Jakob's Law
**Caption.** *Chat mirrors the Slack model — channels, DMs, `#` headers, presence, typing, reactions, threads — so habits transfer.*
**Navigate.** Dashboard → **Chat** → open **#general**.
**Capture.** Full chat (channel list + thread + composer).
**🟥 Red boxes.** (1) the **Channels** list, (2) the **Direct Messages** section, (3) the **`#channel` header** with presence/Live, (4) a **message's reactions/thread** → *"Slack-equivalent model → habits transfer, near-zero learning."*
**Why.** Users expect your product to work like the others they know.
**Evidence.** `Chat.tsx`.

## Figure L5 — Tesler's Law / Conservation of Complexity (two-part)
**Caption.** *The system absorbs irreducible complexity: AI synthesises workspace state into a briefing, and raw provider errors become one plain sentence.*
**Navigate.** A: Dashboard — the **AI briefing** card. B: trigger an AI error (exhaust the Gemini quota or set an invalid key) → use an AI action (briefing **Refresh**, or chat **Summarize**).
**Capture.** A) the briefing. B) the resulting friendly toast/message.
**🟥 Red boxes.** A: box the briefing body → *"System synthesises workspace state for the user."* B: box the message → *"Raw RESOURCE_EXHAUSTED JSON → one plain sentence (`humanize_ai_error`)."*
**Why.** Complexity is conserved — put it on the system, not the user.
**Evidence.** briefing in `dashboard/page.tsx`; `humanize_ai_error` in `backend/app/services/ai/gemini.py`.

## Figure L6 — Miller's Law & Chunking
**Caption.** *The dashboard is chunked into ~6 bounded regions rather than a wall of data.*
**Navigate.** Dashboard → scroll to see all regions (stitch two shots if needed).
**Capture.** The full dashboard.
**🟥 Red boxes.** Outline and **number 1–6** the regions (briefing · metrics · your day · project pulse · workload/activity · recent) → *"Chunked into ~6 regions (≈7±2)."*
**Why.** Working memory holds ~7±2 items; chunking extends effective capacity.
**Evidence.** `dashboard/page.tsx` (`.card`-per-region grid).

## Figure L7 — Law of Proximity
**Caption.** *A member's avatar, name, email and role chips sit tight together while rows are separated — proximity signals grouping.*
**Navigate.** Dashboard → **Members** (or **Settings → Members**).
**Capture.** Two member rows.
**🟥 Red boxes.** (1) a tight box around **one member's avatar+name+email+chips** → *"Grouped by proximity."* (2) a small box on the **gap between rows** → *"Rows separated — no heavy borders needed."*
**Why.** Objects placed near each other are perceived as related.
**Evidence.** `Members.tsx` member-row layout.

## Figure L8 — Law of Similarity
**Caption.** *Every status/role indicator shares one pill+dot "badge" form, so same-looking things read as the same kind of thing.*
**Navigate.** Members (a member with several role chips is ideal).
**Capture.** Rows showing role chips / status badges.
**🟥 Red boxes.** Two boxes around **two same-type chips** → *"Same visual form = same category (one badge family)."*
**Why.** Elements sharing visual characteristics are perceived as related.
**Evidence.** `.badge` family in `flowai-scope.css`; chips in `Members.tsx` / `MemberProfileModal.tsx`.

## Figure L9 — Law of Common Region
**Caption.** *Each `.card` (border + soft shadow) forms a bounded region that reads as one unit.*
**Navigate.** Dashboard.
**Capture.** One card (e.g. **"Project pulse"**).
**🟥 Red boxes.** (1) trace the **card boundary** → *"Shared boundary groups content into one region."*
**Why.** Elements within a common boundary are perceived as a group.
**Evidence.** `.card` in `flowai-scope.css`; used per-region in `dashboard/page.tsx`.

## Figure L10 — Law of Uniform Connectedness
**Caption.** *A nav item binds icon + label + count into one connected, full-width target with an active accent bar.*
**Navigate.** Any page; note the **active** (highlighted) nav item, e.g. **Home**.
**Capture.** The sidebar.
**🟥 Red boxes.** (1) box **one nav row** (icon+label+count) → *"Icon+label+count connected as one target."* (2) arrow → the **green active accent bar**.
**Why.** Visually connected elements read as more related than merely nearby ones.
**Evidence.** `.nav-item` in `flowai-scope.css`; `SidebarItem` in `Sidebar.tsx`.

## Figure L11 — Law of Prägnanz (Simplicity)
**Caption.** *Screens reduce to simple, legible forms — one accent colour, generous whitespace, minimal borders.*
**Navigate.** Dashboard → **Meetings** (or **Docs**) — ideally a lighter-content view; or use an **empty state**.
**Capture.** The page.
**🟥 Red boxes.** (1) box a **whitespace region** and (2) the **single green accent** → *"Simplest legible form."*
**Why.** People perceive complex layouts in their simplest possible form.
**Evidence.** token palette + whitespace in `flowai-scope.css`.

## Figure L12 — Choice Overload
**Caption.** *Rare and destructive actions are progressively disclosed behind a kebab menu, keeping the default surface lean.*
**Navigate.** Members → click a member row's **⋮** menu.
**Capture.** The open row menu.
**🟥 Red boxes.** (1) box the **menu** → *"Rare/destructive actions disclosed on demand, not always-on."*
**Why.** Too many always-visible options reduce satisfaction and decision likelihood.
**Evidence.** `Dropdown`/`MenuItem` row menus in `Members.tsx`, `Chat.tsx`.

## Figure L13 — Cognitive Load / Recognition over Recall
**Caption.** *The AI briefing and "recent/your-day" panels surface what needs attention, so users recognise their state instead of recalling it.*
**Navigate.** Dashboard.
**Capture.** The briefing + **"Your day"** + **Recent/activity** areas.
**🟥 Red boxes.** (1) box the briefing + your-day → *"System surfaces attention items — recognise, don't recall."*
**Why.** Recognising presented options costs less than recalling them.
**Evidence.** `dashboard/page.tsx`.

## Figure L14 — Selective Attention / Von Restorff
**Caption.** *Salience is rationed — one green primary CTA, an AI-gradient for AI actions, and a red unread badge — so the eye lands on what differs.*
**Navigate.** Any page; make sure the bell shows an **unread count** (Inbox has one by default).
**Capture.** The top bar.
**🟥 Red boxes.** (1) the green **"New task"** button, (2) the **red unread badge** on the bell → *"One primary + one alert cue → instantly found."*
**Why.** Attention is finite and drawn to the item that differs (isolation effect).
**Evidence.** `.btn-primary`, `.btn-ai`/`--ai-grad`, notification badge in `Topbar.tsx`.

## Figure L15 — Goal-Gradient & Zeigarnik
**Caption.** *Progress toward completion stays visible — project bars, credits used, seat usage — motivating action and keeping open work salient.*
**Navigate.** A: Dashboard **"Project pulse"** (progress bars, "1/5 done", %). B: **Members** — the seat-usage meter (if shown).
**Capture.** A) the project progress bars. B) the "Seats used X / Y" meter.
**🟥 Red boxes.** box the **progress bars / meter** → *"Visible progress toward done → motivation + recall of open work."*
**Why.** Motivation rises nearer a goal; unfinished tasks stay salient.
**Evidence.** project pulse in `dashboard/page.tsx`; seat meter in `Members.tsx`.

## Figure L16 — Peak-End Rule
**Caption.** *Key actions end on a positive confirmation toast, shaping overall sentiment.*
**Navigate.** As owner: Members → change a member's role (or any save action).
**Capture.** The **success toast** (bottom-right).
**🟥 Red boxes.** (1) box the toast → *"Positive confirmation ends the interaction on a high."*
**Why.** Experiences are judged by their peak and their end.
**Evidence.** `useToast`/sonner success toasts (`Members.tsx`, etc.).

## Figure L17 — Doherty Threshold / Flow (two-part)
**Caption.** *Perceived response stays under ~400 ms — skeletons fill fetch waits, and toggles apply optimistically (instant).*
**Navigate.** A: hard-reload a data screen (e.g. Members) and capture during first paint. B: toggle a reaction/role and capture the instant change.
**Capture.** A) skeleton state. B) the immediate post-toggle state.
**🟥 Red boxes.** A: box a **skeleton block** → *"Skeletons keep waits legible."* B: box the changed control → *"Optimistic UI = instant feedback."*
**Why.** Below ~400 ms users stay in flow; skeletons + optimism preserve that.
**Evidence.** `.skeleton` in `flowai-scope.css`; optimistic handlers in `Members.tsx`/`Chat.tsx`.

## Figure L18 — Serial Position Effect
**Caption.** *The most-used module (Home) is first; configuration (Settings/Billing) is last — matching primacy/recency memory.*
**Navigate.** Any page; full-height sidebar.
**Capture.** The sidebar top-to-bottom.
**🟥 Red boxes.** (1) box **Home** (top) and (2) **Settings/Billing** (bottom) → *"Primacy/recency: most-used first, config last."*
**Why.** People best remember the first and last items in a series.
**Evidence.** nav order in `lib/sidebar-nav.tsx` (Workspace starts Home; Settings ends Settings).

## Figure L19 — Postel's Law (Robustness)
**Caption.** *The UI is liberal in what it accepts — any provider-error shape becomes a safe message, and dead photo URLs fall back to initials.*
**Navigate.** A: reuse the humanised-error frame (Figure L5B). B: find an avatar rendered as **initials** (a member without a photo, e.g. "NM").
**Capture.** A) the friendly error. B) an initials avatar.
**🟥 Red boxes.** box the error and the initials avatar → *"Accepts any error/dead-URL input and degrades gracefully."*
**Why.** Be liberal in what you accept, conservative in what you send.
**Evidence.** `humanize_ai_error` (`gemini.py`); `Avatar` `onError` → initials in `primitives.tsx`.

## Figure L20 — Paradox of the Active User
**Caption.** *Value arrives with zero setup (the AI briefing), and empty screens give inline guidance instead of a manual.*
**Navigate.** A: Dashboard (briefing already useful). B: open a filter with no results (Tasks) to hit an **empty state**.
**Capture.** A) the useful briefing. B) the empty state with its CTA.
**🟥 Red boxes.** box the briefing and the empty-state prompt → *"Immediate value + inline guidance — no manual required."*
**Why.** Users skip docs and act immediately, so value must be reachable without setup.
**Evidence.** briefing (`dashboard/page.tsx`); empty states in `Tasks.tsx`, `Chat.tsx`.

## Figure L21 — Occam's Razor / Pareto
**Caption.** *The dashboard foregrounds the high-frequency ~20% (tasks, meetings, decisions, credits, your day); the long tail is one nav click away.*
**Navigate.** Dashboard.
**Capture.** The metric row + **"Your day"**.
**🟥 Red boxes.** (1) box the **metric row** → *"The vital ~20% foregrounded; everything else one click away."*
**Why.** ~80% of use comes from ~20% of features; prefer the simplest surface.
**Evidence.** `dashboard/page.tsx`; minimal shell in `AppShell.tsx`.

## Figure L22 — Mental Model
**Caption.** *The URL structure (`/w/WS/tasks`) mirrors the nav model, so navigation is predictable.*
**Navigate.** Click **Tasks**; make the **browser address bar** visible.
**Capture.** The address bar (`/w/WS/tasks`) next to the highlighted **Tasks** nav item.
**🟥 Red boxes.** (1) arrow from the **highlighted nav item** to the **matching URL** → *"URL mirrors the nav model → predictable."*
**Why.** Users act on their internalised model; matching it prevents errors.
**Evidence.** routes `frontend/app/w/[workspaceId]/*`; nav in `lib/sidebar-nav.tsx`.

---

## Honest-limitation figures (🟧 amber — include for rigour)
- **Fitts trade-off:** capture a dense table's small **⋮** kebab target → 🟧 *"Some secondary targets stay small."*
- **Validation timing:** capture a form that validates **on submit** → 🟧 *"Some forms validate on submit, not inline."*
- **AI latency:** capture the **"FlowAI is thinking…"** state → 🟧 *"First AI generation is provider-bound (seconds) — Doherty limit."*

Every non-amber figure corresponds to a verified implementation cited on its **Evidence** line.
