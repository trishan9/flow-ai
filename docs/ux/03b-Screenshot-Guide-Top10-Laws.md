# Screenshot & Annotation Guide — Applying the Top 10 Laws of UX (§8)

A focused capture guide for report section **8 (Applying the Laws of UX)** — only the ten laws below,
numbered to match. Each figure is **verified against the running app and source code** (the **Evidence**
line cites the real file). For each: exactly **where to go** (the click path from login), **what to
capture**, and **which elements to box in red** 🟥, each with the label to write next to it.

| § | Law |
|---|---|
| 8.1 | Jakob's Law |
| 8.2 | Hick's Law |
| 8.3 | Fitts's Law |
| 8.4 | Miller's Law |
| 8.5 | Law of Proximity |
| 8.6 | Law of Common Region |
| 8.7 | Von Restorff Effect |
| 8.8 | Doherty Threshold |
| 8.9 | Tesler's Law |
| 8.10 | Aesthetic-Usability Effect |

---

## 0. Setup (once, before capturing)

1. **App running** (`localhost:3000`). **Log in as the owner** so every screen is available:
   `localhost:3000` → **Sign in** → **Trishan Wagle** (`mailtotrishan@gmail.com`, your password) →
   land on **Home / Dashboard** (`/w/…/dashboard`) — the **starting page** for most figures.
2. **Consistency:** capture at **1280×800** (or 1440×900), **100% zoom**, **Light theme**, **English**.
3. **Warm up AI once** (open the dashboard so the briefing has generated) so nothing shows "thinking…".
4. **Annotation:** boxes are **red rectangles** 🟥; arrows point at a small affordance. `WS` = your
   workspace id in the URL.
5. **File naming:** `fig8-1-flowai.png`, `fig8-2-flowai.png`, …

> Per figure: **Navigate** = click path · **Capture** = what's on screen · **🟥 Red boxes** = numbered
> elements + the label for each · **Why** = the mechanism · **Evidence** = verified source.

---

## 8.1 — Applying Jakob's Law
**Caption.** *FlowAI's chat mirrors the Slack model — channels, DMs, `#` headers, presence, typing, reactions, threads — so users transfer existing habits with near-zero learning.*
**Navigate.** Dashboard → **Chat** (sidebar) → open **#general**. Hover a message so its action row appears.
**Capture.** Full chat: channel list (left) + message thread (centre) + composer (bottom).
**🟥 Red boxes.**
1. The **Channels** list (#general, #engineering, #design) → *"Channels — the familiar Slack model."*
2. The **Direct Messages** section → *"DMs, exactly where users expect them."*
3. The **`#channel` header** with the **Live** presence dot → *"Presence + live status."*
4. A **message's reactions / thread** affordance → *"Reactions & threads — nothing to relearn."*

**Why.** Users spend most of their time in other products and expect yours to work the same way; familiar conventions remove relearning.
**Evidence.** `frontend/components/flowai/screens/Chat.tsx`.

---

## 8.2 — Applying Hick's Law (two-part)
**Caption.** *24 modules are chunked into three labelled groups, and a ⌘K command palette replaces menu-hunting — both cut the number of choices per decision.*
**Navigate.** A: any workspace page, sidebar expanded. B: press **⌘K** (Ctrl+K) to open the command palette.
**Capture.** A) the full sidebar. B) the open palette.
**🟥 Red boxes.**
1. *(A)* Three boxes on the group headers **WORKSPACE / AI TOOLS / SETTINGS** → *"24 modules → 3 scannable groups."*
2. *(B)* The palette **search input** → *"Type-to-act replaces deep menus — one decision, not many."*

**Why.** Decision time rises with the number and complexity of choices; grouping + a single entry point keep per-decision options low.
**Evidence.** `Sidebar.tsx` (`SectionLabel` for `section.workspace/aiTools/settings`); `Topbar.tsx` global ⌘K → `CommandPalette.tsx`.

---

## 8.3 — Applying Fitts's Law
**Caption.** *Dashboard metric tiles are whole-card click targets (not just the number), with a hover lift and keyboard support — maximising target size for faster, lower-error acquisition.*
**Navigate.** Dashboard → **hover** the **"Tasks in flight"** tile until it lifts and the **↗** arrow appears.
**Capture.** The metric-tile row, with one tile hover-lifted.
**🟥 Red boxes.**
1. The **entire tile**, edge to edge → *"Whole card is the target, not just the number."*
2. Arrow → the **↗ hover cue** → *"Hover feedback + keyboard focusable."*

**Why.** Acquisition time falls as target size grows and distance shrinks; enlarging the target from a number to the full card is a measurable speed/error win.
**Evidence.** `dashboard/page.tsx` `StatCard` — `role="button"`, `tabIndex`, Enter/Space handler, `.card-interactive`, `onClick`.

---

## 8.4 — Applying Miller's Law
**Caption.** *The dashboard is chunked into ~6 bounded regions instead of a wall of data, keeping content within working-memory limits (7 ± 2).*
**Navigate.** Dashboard → scroll so all regions are visible (stitch two shots if needed).
**Capture.** The full dashboard.
**🟥 Red boxes.**
1. Outline and **number 1–6** the regions: **briefing · metric tiles · your day · project pulse · team workload/activity · recent** → *"Chunked into ~6 regions (≈7±2), not one dense wall."*

**Why.** Working memory holds ~7±2 items; chunking related items into groups extends effective capacity.
**Evidence.** `dashboard/page.tsx` (`.card`-per-region grid).

---

## 8.5 — Applying the Law of Proximity
**Caption.** *A member's avatar, name, email and role chips sit tightly together while rows are separated — proximity communicates grouping without heavy borders.*
**Navigate.** Dashboard → **Members** (sidebar) — or **Settings → Members**.
**Capture.** Two member rows.
**🟥 Red boxes.**
1. A tight box around **one member's avatar + name + email + role chips** → *"Related fields grouped by proximity."*
2. A small box on the **gap between two rows** → *"Whitespace separates rows — no heavy dividers needed."*

**Why.** Objects placed near one another are perceived as related; spacing alone communicates structure.
**Evidence.** `Members.tsx` member-row layout.

---

## 8.6 — Applying the Law of Common Region
**Caption.** *Each `.card` (border + soft shadow) forms a bounded region that reads as one unit of meaning.*
**Navigate.** Dashboard.
**Capture.** One card — e.g. **"Project pulse"**.
**🟥 Red boxes.**
1. Trace the **card boundary** → *"A shared border/shadow groups its contents into one region."*

**Why.** Elements enclosed within a common boundary are perceived as a single group, even without proximity or similarity cues.
**Evidence.** `.card` in `flowai-scope.css`; used per-region in `dashboard/page.tsx`.

---

## 8.7 — Applying the Von Restorff Effect (Isolation)
**Caption.** *Salience is rationed to a single green primary CTA, an AI-gradient for AI actions, and a red unread badge — so the eye lands on what differs.*
**Navigate.** Any page; make sure the bell shows an **unread count** (Inbox carries one by default).
**Capture.** The top bar (contains the green **New task** button and the bell).
**🟥 Red boxes.**
1. The green **"New task"** button → *"One primary action — the only green."*
2. The **red unread badge** on the bell → *"One alert cue — immediately found."*

**Why.** Attention is finite and drawn to the item that differs; rationing salience makes the important thing pop.
**Evidence.** `.btn-primary`, `.btn-ai` / `--ai-grad`, notification badge in `Topbar.tsx`.

---

## 8.8 — Applying the Doherty Threshold (two-part)
**Caption.** *Perceived response stays under ~400 ms — skeleton loaders fill fetch waits, and role/reaction toggles apply optimistically (instant).*
**Navigate.** A: hard-reload a data screen (e.g. **Members**) and capture during first paint. B: toggle a **reaction** (Chat) or **role chip** (Members) and capture the instant change.
**Capture.** A) the skeleton state. B) the immediate post-toggle state.
**🟥 Red boxes.**
1. *(A)* A **skeleton block** → *"Skeletons keep waits legible — perceived progress."*
2. *(B)* The changed control → *"Optimistic UI = instant feedback, no spinner wait."*

**Why.** Below ~400 ms of perceived latency, users stay in flow; skeletons + optimistic updates preserve that feel even when the network isn't instant.
**Evidence.** `.skeleton` in `flowai-scope.css`; optimistic handlers in `Members.tsx` / `Chat.tsx`.

---

## 8.9 — Applying Tesler's Law (Conservation of Complexity, two-part)
**Caption.** *The system absorbs irreducible complexity: AI synthesises workspace state into a briefing, and raw provider errors are converted into one plain sentence.*
**Navigate.** A: Dashboard — the **AI Morning Briefing** card (let it finish). B: trigger an AI error (exhaust the Gemini free-tier quota, or set an invalid `GEMINI_API_KEY`) → run an AI action (briefing **Refresh**, or chat **Summarize**).
**Capture.** A) the briefing card. B) the resulting friendly toast/message.
**🟥 Red boxes.**
1. *(A)* The **briefing body** → *"System does the synthesis work, not the user."*
2. *(B)* The **error message** → *"Raw RESOURCE_EXHAUSTED JSON → one plain sentence (`humanize_ai_error`)."*

**Why.** Every process has irreducible complexity — either the system absorbs it or the user does; FlowAI puts it on the system.
**Evidence.** briefing in `dashboard/page.tsx`; `humanize_ai_error` in `backend/app/services/ai/gemini.py`.

---

## 8.10 — Applying the Aesthetic-Usability Effect
**Caption.** *One design-token layer gives every surface consistent elevation, spacing and typography, raising perceived usability and trust.*
**Navigate.** Dashboard — let the **AI briefing** and the **metric-tile row** fully load.
**Capture.** The top of the dashboard (full width).
**🟥 Red boxes.**
1. One box spanning the **briefing card + the metric tiles** → *"Unified elevation, spacing & type from one token layer (`flowai-scope.css`)."*

*(Optional second frame — dark theme:)* Profile menu → **Appearance → Dark**; recapture. 🟥 box the now-**white logo** → *"The same tokens drive a cohesive dark theme; the logo auto-inverts."*

**Why.** Users perceive aesthetically pleasing, consistent designs as more usable and forgive minor issues; because polish lives in tokens, it's consistent by construction.
**Evidence.** `frontend/app/flowai-scope.css` (shadow/spacing/type tokens; dark block); `lib/theme.tsx`.

---

*For all 22 laws (superset of these ten) use [03-Screenshot-Guide-UX-Laws.md](./03-Screenshot-Guide-UX-Laws.md).*
