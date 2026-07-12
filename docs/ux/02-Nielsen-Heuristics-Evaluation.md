# Nielsen's 10 Usability Heuristics - Evaluation Report (FlowAI)

Each heuristic: **Explanation · Implementation (file evidence) · Evaluation · Strengths · Weaknesses · Suggested improvements**. Evidence anchors are real files in this repo; component classes (`.card`, `.toast`, …) are defined in `frontend/app/flowai-scope.css`.

---

## H1 - Visibility of System Status
**Explanation.** The system should always keep users informed about what is going on, through timely feedback.

**Implementation.**
- **Live connection + presence** in chat: a "Live / …" indicator and a coloured dot reflect the WebSocket state; **typing indicators** show "X is typing…" - `frontend/components/flowai/screens/Chat.tsx`.
- **Loading skeletons** (`.skeleton`, with a reduced-motion guard) fill every fetch wait - `flowai-scope.css`, `Skeletons.tsx`.
- **Toasts** confirm results; **optimistic UI** reflects actions instantly; **unread badges** show counts; **health endpoint** surfaces `{status, db}` - `Members.tsx`, `Topbar.tsx`.
- The **notification bell** carries an accessible count: `aria-label="Notifications, N unread"` (`Topbar.tsx`).
- **Per-page browser-tab title.** Each route sets its own title via Next's **metadata API** (server pages `export const metadata = { title: 'Chat' }`; client pages get a tiny `layout.tsx`), composed with the root `"%s · FlowAI"` template - so with many tabs open a user always knows *which page and product* each tab is, not a row of identical "FlowAI" tabs. Server-rendered, so no flash (`app/layout.tsx`, per-route `page.tsx`/`layout.tsx`).

**Evaluation.** Strong. Every state - loading, live, typing, success, error, unread, and *which page you're on* - is visible.
**Strengths.** Real-time signals; no silent operations.
**Weaknesses.** Long AI generations rely on a "thinking" state rather than a progress percentage.
**Suggested improvements.** Streamed token output + progress for long AI tasks.

---

## H2 - Match Between System and the Real World
**Explanation.** Speak the users' language with familiar concepts; follow real-world conventions.

**Implementation.** Domain-real vocabulary - *channels, direct messages, tasks, docs, decisions, members, meetings*; `#`-prefixed channels; natural-language AI ("Ask follow-up"); dates shown as "Jun 20, 2026" not ISO; relative times ("2h ago") - `Chat.tsx`, `Members.tsx`, `dashboard/page.tsx`.

**Evaluation.** Strong. Terms map to users' existing mental model (see Jakob's Law).
**Strengths.** Zero jargon in primary flows.
**Weaknesses.** Some AI/credits terminology ("credits", "tokens") is product-specific.
**Suggested improvements.** Inline tooltip glossary for AI/billing terms.

---

## H3 - User Control and Freedom
**Explanation.** Users need clearly marked "emergency exits" - undo/redo, cancel, close.

**Implementation.**
- Every modal closes via an **X, a Cancel button, backdrop click, and Esc** - `MemberProfileModal.tsx` (Escape handler), `modals.tsx`, `Chat.tsx` modals.
- **Optimistic actions revert on failure** (a soft undo) - role toggle/reaction handlers in `Members.tsx`, `Chat.tsx`.
- The **mobile drawer** closes via backdrop, an explicit close button, and on route change - `AppShell.tsx`.
- **Destructive actions are confirmable and reversible up to commit** via `ConfirmDialog` with a Cancel - `modals.tsx`, `Members.tsx`.

**Evaluation.** Strong. Exits are consistent and always present.
**Strengths.** Multiple redundant exits (Jakob + Postel).
**Weaknesses.** No global multi-step undo history for content edits.
**Suggested improvements.** Undo toasts ("Member removed - Undo") for destructive actions.

---

## H4 - Consistency and Standards
**Explanation.** Users should not wonder whether different words/actions mean the same thing; follow platform and internal conventions.

**Implementation.** A **single design-token source of truth**: colours/spacing/elevation/motion in `flowai-scope.css`, consumed via `var(--token)` across the app after a repo-wide sweep (dashboard, Top bar, profile modal, Profile screen, ~25 components). One component vocabulary (`.btn`, `.card`, `.badge`, `.menu`, `.modal`, `.toast`, `.tabs`, `.segment`). Consistent placement of kebab menus, primary CTAs, and role pills.

**Evaluation.** Strong. Same intent → same token/component everywhere; theming is now a one-file change.
**Strengths.** Consistency by construction, not discipline.
**Weaknesses.** A few intentional semantic literals (role/brand colours) remain outside tokens by design.
**Suggested improvements.** Semantic role/status tokens; a lint rule banning ad-hoc hex in app code.

---

## H5 - Error Prevention
**Explanation.** Prevent problems before they occur; confirm risky, irreversible actions.

**Implementation.**
- **Confirmation dialogs** gate destructive actions (remove member, delete role) with explicit consequence text - `ConfirmDialog` in `modals.tsx`, used in `Members.tsx`, `settings/RolesSettings.tsx`.
- **Permission gating** hides actions a user can't perform (and the server still enforces) - `contexts/permissions.tsx`, `usePermissions`.
- **Input constraints/normalisation**: channel names normalised, form validation via zod on auth flows - `Chat.tsx`, `app/(auth)/*`.
- **Owner row is non-editable/removable**, preventing lockout - `Members.tsx`.

**Evaluation.** Strong. High-blast-radius actions are guarded client- and server-side.
**Strengths.** Defence in depth (UI + server enforcement).
**Weaknesses.** Some forms validate on submit rather than inline-as-you-type.
**Suggested improvements.** Inline field validation with positive confirmation.

---

## H6 - Recognition Rather Than Recall
**Explanation.** Minimise memory load by making objects, actions, and options visible.

**Implementation.** Persistent labelled sidebar; **command palette** lists commands to recognise; **@-mention** and role dropdowns present options; **recent decisions/docs** and **"Your day"** keep context visible; avatars + names instead of raw IDs - `Sidebar.tsx`, `CommandPalette.tsx`, `Chat.tsx`, `dashboard/page.tsx`.

**Evaluation.** Strong. Users select from what's shown, not from memory.
**Strengths.** Options are always visible or one keystroke away.
**Weaknesses.** Keyboard shortcuts themselves must be recalled (mitigated by tooltips/`aria-keyshortcuts`).
**Suggested improvements.** A "?" shortcuts cheat-sheet overlay.

---

## H7 - Flexibility and Efficiency of Use
**Explanation.** Accelerators - unseen by novices - speed up experts; let users tailor frequent actions.

**Implementation.** **⌘K command palette**, **⌘B** sidebar toggle (`AppShell.tsx`), **deep links** (`?new=1`, `?invite=1`, `?channel=`), collapsible sidebar with a persisted preference, keyboard Enter/Space on custom controls (dashboard tiles), and `aria-keyshortcuts` on the search - serving both novices (visible buttons) and experts (keys). **Personalization** also fits here: an Appearance (Light/Dark) and Language (English/नेपाली) segmented control in the profile menu, both persisted, let users tailor the environment to their preference; the theme choice is available at the point of use rather than buried (`UserDropdown.tsx`, `lib/theme.tsx`, `lib/i18n.tsx`). A **customizable sidebar** goes further - in **Settings → Preferences** each member can **reorder or hide the nav sections** (Workspace / AI Tools / Settings) **and the individual items inside each section** (Home, Chat, Tasks, …). It's a *personal, per-user* preference (stored per user id, applied live), so power users can strip the rail down to exactly what they use without affecting teammates. Hidden sections and items stay reachable via ⌘K and the profile menu, so nothing becomes unreachable (`lib/sidebar-layout.tsx`, `lib/sidebar-nav.tsx`, `Sidebar.tsx`, `settings/PreferencesSettings.tsx`).

**Evaluation.** Strong. Dual-track novice/expert paths, plus real per-user customization of the workspace shell.
**Strengths.** Real accelerators discoverable via tooltips; a personalizable layout that respects each member's workflow.
**Weaknesses.** No user-configurable keyboard shortcuts yet.
**Suggested improvements.** Customisable shortcuts + saved views; drag-to-reorder for the sidebar sections.

---

## H8 - Aesthetic and Minimalist Design
**Explanation.** Interfaces should not contain irrelevant or rarely needed information competing with the relevant.

**Implementation.** Minimal shell (rail + content); progressive disclosure of rare actions into menus; restrained palette + whitespace + a refined elevation scale; the vital-few surfaced on the dashboard, the long tail one click away - `AppShell.tsx`, `flowai-scope.css`, `dashboard/page.tsx`.

**Evaluation.** Strong (see Aesthetic-Usability, Prägnanz, Pareto).
**Strengths.** Calm default surface.
**Weaknesses.** Analytics-dense screens are necessarily busier.
**Suggested improvements.** Progressive disclosure on analytics.

---

## H9 - Help Users Recognise, Diagnose, and Recover from Errors
**Explanation.** Error messages in plain language, precisely indicating the problem and constructively suggesting a solution - no raw codes.

**Implementation.**
- **`humanize_ai_error`** (`backend/app/services/ai/gemini.py`) is the centrepiece: raw provider blobs (e.g. a multi-hundred-character `RESOURCE_EXHAUSTED` quota JSON) become one actionable sentence - *"FlowAI is over its usage limit right now. Please try again in a minute."* - wired through chat AI, streaming, and generate/edit/voice/email endpoints (`ai.py`, `chat.py`).
- **Error toasts** state what failed ("Could not update role") and actions **auto-revert**; failed loads show **Retry** buttons; forms show **field-level errors**; empty/error states use `.empty-state` guidance - `Members.tsx`, `Chat.tsx`.

**Evaluation.** Strong. This heuristic was actively improved: users never see raw error JSON.
**Strengths.** Centralised, classified, plain-language errors with recovery.
**Weaknesses.** Some diagnostics are intentionally generalised (no error code shown to end users).
**Suggested improvements.** Optional "details/copy diagnostic" for support cases.

---

## H10 - Help and Documentation
**Explanation.** Provide help that's easy to search, task-focused, concrete, and not too large.

**Implementation.** A **Help menu** in the Top bar (`Topbar.tsx`), **tooltips** (`title` + `aria-label`) on icon controls, **inline empty-state guidance**, and this **UX documentation suite** (including a non-technical [feature guide](./08-Feature-Guide-Nontechnical.md)) - `Topbar.tsx`, `flowai-scope.css`.

**Evaluation.** Good. In-context help exists; formal docs now accompany it.
**Strengths.** Help is proximate to the task.
**Weaknesses.** No in-app searchable help centre yet.
**Suggested improvements.** Embed the feature guide as an in-app, searchable help panel.

---

## Heuristic scorecard (self-assessed, evidence-backed)

| Heuristic | Rating | Primary evidence |
|-----------|--------|------------------|
| H1 Visibility of status | ★★★★★ | live/typing/skeletons/toasts - `Chat.tsx` |
| H2 Match real world | ★★★★★ | domain vocabulary - `Chat.tsx` |
| H3 Control & freedom | ★★★★☆ | Esc/cancel/revert - `MemberProfileModal.tsx` |
| H4 Consistency | ★★★★★ | token single-source - `flowai-scope.css` |
| H5 Error prevention | ★★★★☆ | `ConfirmDialog` + permissions |
| H6 Recognition | ★★★★★ | palette + sidebar - `CommandPalette.tsx` |
| H7 Flexibility | ★★★★☆ | ⌘K/⌘B/deep links - `AppShell.tsx` |
| H8 Minimalist | ★★★★★ | shell + tokens |
| H9 Error recovery | ★★★★★ | `humanize_ai_error` - `gemini.py` |
| H10 Help & docs | ★★★★☆ | Help menu + this suite |

Ratings are self-assessed against the cited evidence and should be validated with moderated usability testing (procedure in the [technical doc](./07-Technical-UX-Implementation.md)).
