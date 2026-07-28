# Screenshot & Annotation Guide - Nielsen's 10 Heuristics (in depth)

A step-by-step capture guide for the [Nielsen evaluation](./02-Nielsen-Heuristics-Evaluation.md). Every
figure is **verified against the running app and source code** (see each **Evidence** line). For each
heuristic you get: exactly **where to go** (the click path from login), **what to capture**, and **which
elements to box in red** 🟥 - each with the label to write next to it.

---

## 0. Setup (once, before capturing)

1. **App running** (`localhost:3000`). **Log in as the owner** for full access:
   `localhost:3000` → **Sign in** → **Trishan Wagle** (`mailtotrishan@gmail.com`, your password) →
   land on **Home / Dashboard** - the **starting page** for most figures.
2. **Second browser** (for H1's "typing…" frame and, optionally, H5's viewer view): logged in as
   **Nischay** (`nischay@flowai.dev` / `Flowai2026!`), a **Member**.
3. **Consistency:** capture at **1280×800** (or 1440×900), **100% zoom**, **Light theme**, **English**.
4. **Warm up AI once** so nothing shows "thinking…".
5. **Annotation:** boxes are **red rectangles** 🟥; use **amber** 🟧 only for the honest-weakness figures
   at the end; arrows to point at a small affordance.
6. **File naming:** `figH1-flowai.png`, `figH3a-flowai.png`, …

> Per figure: **Navigate** = click path · **Capture** = what's on screen · **🟥 Red boxes** = numbered
> elements + the label for each · **Why** = the heuristic · **Evidence** = verified source.

---

## Figure H1 - Visibility of System Status (multi-part)
**Caption.** *FlowAI keeps users continuously informed: live connection + presence, "is typing…", loading skeletons, result toasts, and an unread count exposed to assistive tech.*
**Navigate.** Dashboard → **Chat** → open **#general**. For the *typing* frame, have **Browser B (Nischay)** type in the same channel. For *skeletons*, hard-reload the page and capture during first paint. For the *bell*, look at the top bar.
**Capture.** A) chat with the **Live** dot + "X is typing…". B) a **skeleton** during load. C) the top-bar **bell with its red unread count**.
**🟥 Red boxes.** (1) the **"Live"** indicator + dot, (2) **"X is typing…"**, (3) a **skeleton block**, (4) the **unread badge** on the bell → *"Every state visible: connection, presence, loading, unread."*
**Why.** The system should always keep users informed through timely feedback.
**Evidence.** `Chat.tsx` (presence/typing/reactions); `.skeleton` in `flowai-scope.css`; `Topbar.tsx` bell `aria-label="Notifications, N unread"`.

## Figure H2 - Match Between System & the Real World
**Caption.** *Real-world vocabulary (channels, direct messages, tasks, docs, decisions, members), `#` channels, and human dates ("2h ago") - users read the UI in their own language.*
**Navigate.** Any page (sidebar visible) - pair with Chat for the `#` channels and a human timestamp.
**Capture.** The sidebar + a channel list / a message timestamp.
**🟥 Red boxes.** (1) box the domain labels **Chat / Tasks / Docs / Decisions / Members**, (2) box a `#channel` and a **"2h ago"** date → *"Domain vocabulary + `#` channels + human dates."*
**Why.** Speak the users' language; follow real-world conventions.
**Evidence.** `Chat.tsx`, `Members.tsx`, `dashboard/page.tsx`.
**Extra beat.** The profile-menu link now reads **Settings** (was "Preferences"), matching the page it opens - a small match-to-the-real-world fix (`UserDropdown.tsx`).

## Figure H3 - User Control & Freedom (two-part)
**Caption.** *Every dialog offers clearly-marked exits (X, Cancel, backdrop, Esc), and destructive actions are cancellable before commit.*
**Navigate.** A: Chat/Members → click a person's **avatar** to open their **profile modal**. B: Members → member **⋮** → **Remove from workspace** to open the **confirm dialog**.
**Capture.** A) the profile modal. B) the confirm dialog.
**🟥 Red boxes.** A: box the **X** → *"Esc + backdrop click also close."* B: box the **Cancel** button → *"Destructive action cancellable before commit."*
**Why.** Users need obvious emergency exits - cancel/close/undo.
**Evidence.** `MemberProfileModal.tsx` (Esc + backdrop + X); `ConfirmDialog` in `modals.tsx`.

## Figure H4 - Consistency & Standards (two-part)
**Caption.** *One token/component system means the same intent renders identically across screens.*
**Navigate.** A: **Members**. B: **Dashboard**. Place side by side.
**Capture.** Both screens.
**🟥 Red boxes.** In **both** shots, box the identical **`.btn-primary`**, a **`.card`**, and a **`.badge`** → *"One design system → identical patterns everywhere."*
**Why.** Users shouldn't wonder whether different looks mean the same thing.
**Evidence.** `flowai-scope.css` tokens/classes; repo-wide `var(--token)` adoption. A live catalogue is at **`/design-system`**.

## Figure H5 - Error Prevention ⭐
**Caption.** *Irreversible actions are gated by a confirmation that states the consequence, and unavailable actions are hidden - and server-enforced.*
**Navigate.** A: as owner, Members → member **⋮** → **Remove from workspace** → the confirm dialog. B (optional): in **Browser B (Nischay as Viewer)** open **Tasks** to show a **missing "New task"**.
**Capture.** A) the confirmation with its consequence sentence. B) the viewer's Tasks without a create button.
**🟥 Red boxes.** A: box the **consequence text** + the **Cancel/Remove** buttons → *"Consequence stated; confirmation required."* B: box the **empty spot where "New task" would be** → *"Server-enforced - the viewer can't create."*
**Why.** Prevent problems before they occur; confirm risky, irreversible actions.
**Evidence.** `ConfirmDialog` (`Members.tsx`, `RolesSettings.tsx`); permission gating via `usePermissions` (`contexts/permissions.tsx`), enforced in `backend/app/services/permissions.py`.

## Figure H6 - Recognition Rather Than Recall (two-part)
**Caption.** *Options are shown, not remembered - a persistent labelled sidebar plus a ⌘K palette that lists commands to recognise.*
**Navigate.** A: any page (sidebar visible). B: press **⌘K**.
**Capture.** A) the sidebar. B) the palette listing commands.
**🟥 Red boxes.** A: box the **labelled nav** → *"Options always visible."* B: box the **palette's listed commands** → *"Recognise, don't recall."*
**Why.** Minimise memory load by making objects, actions, and options visible.
**Evidence.** `Sidebar.tsx`; `CommandPalette.tsx` via `Topbar.tsx` ⌘K.

## Figure H7 - Flexibility & Efficiency of Use (three-part)
**Caption.** *Accelerators serve experts without burdening novices - ⌘K palette, ⌘B rail toggle, deep links - plus personalization: theme, language, and a customizable sidebar.*
**Navigate.** A: press **⌘K**. B: press **⌘B** (collapse the rail). C: **Settings → Preferences** - the Appearance/Language controls **and** the **Sidebar** card (reorder/hide sections + items).
**Capture.** A) the palette. B) the collapsed rail. C) the Preferences page (or hide a section and show the sidebar update).
**🟥 Red boxes.** A/B: box the **palette** and the **collapsed rail** → *"Keyboard accelerators for experts + visible buttons for novices."* C: box the **Sidebar Shown/Hidden toggles + reorder arrows** → *"Per-user customizable sidebar - flexibility without novice burden."*
**Why.** Accelerators, unseen by novices, speed up experts; letting users tailor the workspace is flexibility.
**Evidence.** `Topbar.tsx` (⌘K), `AppShell.tsx` (⌘B), deep links (`?new=1`…), `UserDropdown.tsx`, `settings/PreferencesSettings.tsx`, `lib/sidebar-layout.tsx`.

## Figure H8 - Aesthetic & Minimalist Design
**Caption.** *The default surface shows only what's relevant; rare actions hide in menus and whitespace leads the layout.*
**Navigate.** Dashboard, or a low-density screen (a fresh **Docs** list / **Meetings**).
**Capture.** The page.
**🟥 Red boxes.** (1) box a **whitespace-led region** and (2) point at a **kebab menu** that hides rare actions → *"Only relevant elements; rare actions in menus; whitespace-led."*
**Why.** Irrelevant information competes with the relevant and should be removed.
**Evidence.** minimal shell (`AppShell.tsx`); progressive disclosure (row menus); tokens (`flowai-scope.css`).

## Figure H9 - Help Users Recognise, Diagnose & Recover From Errors ⭐
**Caption.** *Raw provider error blobs are replaced by one plain-language, classified sentence, and failed loads offer Retry - users never see raw JSON.*
**Navigate.** Trigger an AI error (exhaust the Gemini free-tier quota, or set an invalid `GEMINI_API_KEY`) → use an AI action (chat **Summarize**, or briefing **Refresh**). Optionally scroll to an **older raw-error** message still in chat for a before/after.
**Capture.** The friendly error toast/message (and the old raw one for contrast).
**🟥 Red boxes.** (1) box the **plain-language message** → *"Raw RESOURCE_EXHAUSTED JSON → 'FlowAI is over its usage limit right now. Please try again in a minute.' (`humanize_ai_error`)."* If using contrast: 🟧 box the old raw blob → *"Before"*, 🟥 the new one → *"After."*
**Why.** Error messages should be plain-language, precise, and constructive - no raw codes.
**Evidence.** `humanize_ai_error` in `backend/app/services/ai/gemini.py` (wired through `ai.py`/`chat.py`); error toasts + Retry in `Members.tsx`/`Chat.tsx`.

## Figure H10 - Help & Documentation
**Caption.** *In-context help sits in the top bar, icon controls carry tooltips/labels, and a formal docs suite backs it up.*
**Navigate.** Top bar → click the **?** Help control.
**Capture.** The open Help menu (and hover an icon button to show its tooltip).
**🟥 Red boxes.** (1) box the **Help trigger + menu** → *"In-context help."* (2) box a **tooltip/`aria-label`** on an icon button → *"Every icon control is labelled."*
**Why.** Provide task-focused, easy-to-search help.
**Evidence.** `HelpMenu` in `Topbar.tsx`; `title`/`aria-label` on icon buttons; the `docs/` suite.

---

## Heuristic → figure map

| Heuristic | Figure(s) | Verified evidence |
|---|---|---|
| H1 Visibility of status | H1 (4-part) | `Chat.tsx`, `.skeleton`, `Topbar.tsx` bell |
| H2 Match real world | H2 | `Chat.tsx`, `Members.tsx`, `UserDropdown.tsx` |
| H3 Control & freedom | H3 (a,b) | `MemberProfileModal.tsx`, `modals.tsx` |
| H4 Consistency | H4 (a,b) | `flowai-scope.css`, `/design-system` |
| H5 Error prevention | H5 (a,b) | `ConfirmDialog`, `permissions.py` |
| H6 Recognition | H6 (a,b) | `Sidebar.tsx`, `CommandPalette.tsx` |
| H7 Flexibility | H7 (a,b,c) | `Topbar.tsx`, `AppShell.tsx`, `PreferencesSettings.tsx` |
| H8 Minimalist | H8 | `AppShell.tsx`, tokens |
| H9 Error recovery | H9 | `gemini.py` `humanize_ai_error` |
| H10 Help & docs | H10 | `Topbar.tsx`, `docs/` |

## Honest-weakness figures (🟧 amber - include for rigour)
- **H3:** note **"no global multi-step undo yet"** beside the cancel figure.
- **H5:** capture a **submit-time validation** form → 🟧 *"Some forms validate on submit, not inline."*
- **H10:** 🟧 *"No in-app searchable help centre yet - docs live in the repo."*
- **H1:** capture the **"FlowAI is thinking…"** state → 🟧 *"No progress % for long AI tasks."*

Every non-amber figure corresponds to a verified implementation cited on its **Evidence** line.
