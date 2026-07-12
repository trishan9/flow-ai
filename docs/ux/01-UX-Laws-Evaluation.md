# UX Laws Evaluation Report - FlowAI

Each law follows one structure: **Definition · Why it applies to FlowAI · Implementation (with file evidence) · Evaluation · Limitations · Future improvements**. Laws are applied where they add genuine value; three laws that do **not** meaningfully apply to FlowAI are documented as such at the end (§ "Deliberately not forced") rather than being retrofitted.

Legend for evidence anchors: `path` = file in this repo; class names (e.g. `.card`) live in `frontend/app/flowai-scope.css`.

---

## 1. Aesthetic-Usability Effect
**Definition.** Users perceive aesthetically pleasing designs as more usable and forgive minor issues.

**Why it applies.** FlowAI is a daily-driver workspace; perceived polish drives trust and adoption in a crowded market.

**Implementation.**
- A single, refined token layer: layered elevation scale (`--shadow-sm/-/md/lg`), spacing scale (`--space-1…10`), shared easing (`--ease`), crisper text via `-webkit-font-smoothing: antialiased` + `text-rendering: optimizeLegibility` - all in `frontend/app/flowai-scope.css`.
- Consistent radii, a restrained green/AI-gradient palette, and uniform `.card`/`.btn`/`.badge` components applied across screens.
- **A full dark theme** (shipped) - the token indirection paid off: dark mode is a one-file palette override under `html[data-theme="dark"] .flowai-scope`, a warm green-tinted near-black verified across dashboard, chat, meetings and settings. The brand mark auto-inverts to white so it stays legible. See tech doc §10.

**Evaluation.** Strong. The visual system reads as one product, not assembled screens. Because polish lives in tokens/classes, quality is consistent by construction rather than per-screen effort - and the same indirection made dark mode tractable without a rewrite.

**Limitations.** Aesthetics can mask a usability flaw in testing; must be paired with task-based evaluation (see § Nielsen doc).

**Future.** Motion-design polish on key transitions; theme-aware imagery/illustration.

---

## 2. Hick's Law
**Definition.** Decision time grows with the number and complexity of choices.

**Why it applies.** FlowAI has ~24 modules; exposing all at once would paralyse users.

**Implementation.**
- The left rail is **chunked into three labelled groups** - *Workspace*, *AI Tools*, *Settings* - in `frontend/components/layout/Sidebar.tsx`, so users scan a short list per intent rather than 24 flat items.
- A **⌘K command palette** (`frontend/components/layout/CommandPalette.tsx`, opened from the Top bar search) replaces deep menu hunting with a single type-to-act entry point.
- The base-role selector offers exactly **3 choices** (Admin/Member/Viewer) in `frontend/components/flowai/screens/Members.tsx`, not an open matrix.

**Evaluation.** Strong. Grouping + palette keep per-decision options low even as total features grow.

**Limitations.** Power users with 24 modules still scroll the rail; a "pinned/frequent" section would cut this further.

**Future.** Personalised/most-used nav ordering; palette recents.

---

## 3. Fitts's Law
**Definition.** Time to acquire a target is a function of its distance and size - bigger, closer targets are faster.

**Why it applies.** Dashboards and lists are click-dense; small targets slow every session.

**Implementation.**
- **Whole-card click targets**: the four dashboard metric tiles are fully clickable (not just a small link), with keyboard support and a hover lift - `StatCard` in `frontend/app/w/[workspaceId]/dashboard/page.tsx` (`role="button"`, `tabIndex`, Enter/Space handler, `.card-interactive`).
- Comfortable control sizes in the token layer: `.btn` 32px, `.btn-lg` 40px, `.btn-icon` 32×32, `.input` 36px - large enough for fast, reliable acquisition.
- Primary CTA (**New task**) is anchored top-right of the Top bar, a stable, easily-acquired corner region - `frontend/components/layout/Topbar.tsx`.

**Evaluation.** Strong on primary surfaces. Enlarging the click target from "the number" to "the whole tile" is a measurable acquisition win.

**Limitations.** Some dense tables still use small kebab menus; row-level hit areas could grow.

**Future.** Increase row hit-targets in tables; edge-anchor more primary actions.

---

## 4. Jakob's Law
**Definition.** Users spend most of their time on other products and expect yours to work the same way.

**Why it applies.** FlowAI's audience already lives in Slack/Notion/Linear; matching their models lowers the learning curve to near-zero.

**Implementation.**
- **Slack model** for chat: a channels list + Direct Messages section, `#`-prefixed channels, presence ("Live"), typing indicators, emoji reactions, threads - `frontend/components/flowai/screens/Chat.tsx`.
- **Notion model** for docs; **Linear/Jira model** for the task board (status columns, priorities, story points).
- **Discord/Slack model** for role management: click an avatar → profile popout → toggle roles as coloured chips - `frontend/components/flowai/MemberProfileModal.tsx`.

**Evaluation.** Strong. Familiar metaphors mean the product needs little onboarding for its core loops.

**Limitations.** Matching conventions can inherit their flaws; deliberate differentiation is covered in the competitor doc.

**Future.** Preserve conventions while differentiating on the AI layer.

---

## 5. Tesler's Law (Conservation of Complexity)
**Definition.** Every system has irreducible complexity; the question is who absorbs it - the system or the user.

**Why it applies.** Team coordination and AI failure modes are inherently complex; FlowAI should absorb that, not push it onto users.

**Implementation.**
- **AI absorbs synthesis**: the Home "AI briefing" turns raw workspace state into a prioritised summary, and channel **Summarize** condenses long threads - `dashboard/page.tsx`, `Chat.tsx`.
- **The system absorbs error complexity**: `humanize_ai_error` (`backend/app/services/ai/gemini.py`) converts raw provider error blobs (quota JSON, stack detail) into one plain sentence, wired through every AI endpoint (`backend/app/api/v1/endpoints/ai.py`, `chat.py`).
- **Optimistic updates** absorb latency: role toggles and reactions apply instantly and reconcile on the server (`Members.tsx`, `Chat.tsx`).

**Evaluation.** Strong. The user is shielded from provider internals and network latency.

**Limitations.** Absorbing complexity can hide useful detail (e.g., which quota was hit); a "details" affordance could expose it on demand.

**Future.** Optional expandable error detail for admins.

---

## 6. Miller's Law & Chunking
**Definition.** Working memory holds ~7±2 items; chunking related items into groups extends effective capacity.

**Why it applies.** Navigation and dashboards present many items; ungrouped, they overflow working memory.

**Implementation.**
- Sidebar **chunked into 3 named sections** (`Sidebar.tsx`), each a scannable group.
- The dashboard is **chunked into regions** - briefing, metric row, "Your day", "Project pulse", charts, recent items - via a `.card`-per-region grid in `dashboard/page.tsx`.
- Numeric values use tabular figures (`.tnum`) so multi-digit metrics chunk cleanly.

**Evaluation.** Strong. Users hold "sections", not 24 links.

**Limitations.** Some individual screens still present long flat lists (e.g., a busy tasks backlog).

**Future.** Group long lists by sprint/assignee by default.

---

## 7. Law of Proximity
**Definition.** Objects near each other are perceived as related.

**Why it applies.** Forms and cards must communicate grouping without heavy borders.

**Implementation.** `.card-pad` (20px) groups a card's contents; `.field` uses a 6px label→input gap vs. larger inter-field gaps; the member row groups avatar+name+email+role chips tightly while separating rows - `flowai-scope.css`, `Members.tsx`.

**Evaluation.** Strong; grouping is legible with minimal chrome.

**Limitations.** A few dense toolbars crowd unrelated controls.

**Future.** Add spacing tokens to toolbars.

---

## 8. Law of Similarity
**Definition.** Elements sharing visual characteristics are perceived as related/of a kind.

**Why it applies.** FlowAI has many status/role/type indicators; consistent styling tells users "these are the same kind of thing".

**Implementation.** One `.badge` family with semantic modifiers (`badge-success/warning/danger/info/violet/ai`) used everywhere for statuses; role chips share a pill+dot form across the profile modal and Members table - `flowai-scope.css`, `MemberProfileModal.tsx`, `Members.tsx`.

**Evaluation.** Strong; a green pill always means the same category of thing.

**Limitations.** Semantic colours must stay WCAG-legible on all backgrounds (checked; see a11y doc).

**Documented in Storybook.** `Foundations/Colors` renders every semantic token as a live swatch (and doubles as a dark-mode check), and `Primitives/Badge` + `shadcn UI/Badge` show the badge family; the colour contract is now visible design-system reference, not just code. **Future.** A lint rule to prevent ad-hoc accent colours (see technical doc §9).

---

## 9. Law of Common Region
**Definition.** Elements within a shared boundary are perceived as a group.

**Why it applies.** Dashboards and settings need visual separation of concerns.

**Implementation.** The `.card` (border + `--shadow-sm`) defines a common region per concern; the AI briefing sits in its own dark gradient region; the Top bar and sidebar are bounded surfaces - `flowai-scope.css`, `dashboard/page.tsx`.

**Evaluation.** Strong. Each region reads as one unit.

**Limitations.** Overuse of cards can fragment a page; balanced with whitespace.

**Future.** Nested-region guidance in the design system.

---

## 10. Law of Uniform Connectedness
**Definition.** Visually connected elements are perceived as more related than merely proximate ones.

**Why it applies.** Compound controls (icon+label+count) must read as one actionable unit.

**Implementation.** `.nav-item` binds icon + label + count into one full-width, single-hover target with an active-state accent bar; role chips connect a colour dot to the role name inside one pill - `flowai-scope.css`.

**Evaluation.** Strong; the whole nav row is one target (also a Fitts's win).

**Limitations.** None material.

**Future.** -

---

## 11. Law of Prägnanz (Simplicity)
**Definition.** People perceive ambiguous/complex images in their simplest form.

**Why it applies.** A workspace should feel calm, not busy.

**Implementation.** Restrained palette, generous whitespace, minimal borders (relying on shadow + region), one accent colour + one AI gradient - `flowai-scope.css`.

**Evaluation.** Strong; the UI reduces to simple, legible shapes.

**Limitations.** Data-dense screens (analytics) resist simplification.

**Future.** Progressive disclosure on dense analytics.

---

## 12. Choice Overload
**Definition.** Too many options reduce satisfaction and the likelihood of deciding.

**Why it applies.** Feature-rich tools risk overwhelming users at every step.

**Implementation.** Progressive disclosure everywhere: actions hide behind kebab/dropdown menus (`Dropdown`/`MenuItem`), the palette replaces exposing all commands, the base role is a 3-item choice, and destructive/rare actions are tucked into "more" menus - `Members.tsx`, `Chat.tsx`, `CommandPalette.tsx`.

**Evaluation.** Strong; the default surface stays lean.

**Limitations.** Hiding actions trades discoverability for calm (mitigated by consistent kebab placement - Jakob's Law).

**Future.** First-run coach marks for hidden actions (see Paradox of the Active User).

---

## 13. Cognitive Load, Working Memory & Recognition-over-Recall
**Definition.** Minimise the mental effort required; prefer recognising options to recalling them.

**Why it applies.** Coordination work is context-heavy; the UI should offload memory.

**Implementation.**
- **AI briefing** surfaces "what needs your attention" so users don't recall it - `dashboard/page.tsx`.
- **Persistent sidebar + workspace switcher** keep navigation recognisable, not recalled - `Sidebar.tsx`.
- **Recent decisions / recent docs / "Your day"** put prior context one glance away - `dashboard/page.tsx`.
- **@-mention autocomplete** and command palette let users recognise names/commands rather than remember them - `Chat.tsx`, `CommandPalette.tsx`.

**Evaluation.** Strong. The system remembers so the user doesn't have to.

**Limitations.** Briefing quality depends on AI availability (falls back to labelled template output when quota is exhausted - designed, not broken).

**Future.** Cross-session "pick up where you left off".

---

## 14. Selective Attention & Von Restorff Effect (Isolation)
**Definition.** People notice the item that differs; attention is finite and drawn to salient cues.

**Why it applies.** Users must find the primary action and unread state fast.

**Implementation.** A single high-salience **green primary CTA** (`.btn-primary`), a distinct **AI gradient** reserved for AI actions (`.btn-ai`, `--ai-grad`), a **red unread badge** on the notifications bell, and **red destructive** styling (`.btn-danger`) - so the eye lands on the one thing that differs - `flowai-scope.css`, `Topbar.tsx`.

**Evaluation.** Strong. Salience is rationed, so it works.

**Limitations.** If every screen added its own accent, isolation would erode - governed by the token contract.

**Future.** Lint rule to prevent ad-hoc accent colours (see technical doc).

---

## 15. Goal-Gradient Effect & Zeigarnik Effect
**Definition.** Motivation increases nearer a goal; unfinished tasks stay salient in memory.

**Why it applies.** Productivity tools should pull users toward completion.

**Implementation.** **Progress bars** on projects ("1/5 done", %), **seat-usage** progress on Members, credits-used meters, and **"Your day"** listing open items with done-state toggles keep unfinished work visible and show proximity to done - `dashboard/page.tsx`, `Members.tsx`.

**Evaluation.** Strong; progress is visible and motivating.

**Limitations.** Progress framing must avoid pressure/anxiety (Parkinson's caution).

**Future.** Streaks/celebratory end states (Peak-End).

---

## 16. Peak-End Rule
**Definition.** Experiences are judged by their most intense point and their end.

**Why it applies.** Repeated micro-interactions shape overall sentiment.

**Implementation.** Success **toasts** confirm the end of key actions ("Role updated", "Assigned Developer") via `sonner`/`useToast`; the AI briefing is a deliberate "peak" moment on entry - `Members.tsx`, `providers.tsx`.

**Evaluation.** Good. Positive ends are reinforced.

**Limitations.** Ends of long flows (e.g., meeting wrap-up) could be more celebratory.

**Future.** Delightful completion states for meetings/onboarding.

---

## 17. Doherty Threshold & Flow
**Definition.** Below ~400ms of system response, users stay productive and "in flow".

**Why it applies.** Perceived latency breaks concentration.

**Implementation.** **Optimistic UI** for role toggles/reactions gives sub-frame feedback; **skeleton loaders** (`.skeleton`) fill perceived wait during fetches; **keyboard shortcuts** (⌘K palette, ⌘B rail toggle in `AppShell.tsx`) keep hands on keys; warm route responses are ~0.4s in dev.

**Evaluation.** Strong on interaction latency; skeletons keep waits legible.

**Limitations.** First AI generation is provider-bound (seconds); mitigated with a visible "thinking" state.

**Future.** Stream AI output token-by-token in more surfaces (already used in `stream_text`).

---

## 18. Serial Position Effect
**Definition.** People best remember the first and last items in a series.

**Why it applies.** Nav and menus have primacy/recency hotspots.

**Implementation.** Sidebar places **Home first** and **Settings/Billing last**; the most-used modules sit at the top of the *Workspace* group; menus put the primary action first and destructive actions last (and visually separated) - `Sidebar.tsx`, `Members.tsx`.

**Evaluation.** Good; ordering matches importance.

**Limitations.** Middle items get least attention (accepted trade-off).

**Future.** Data-driven ordering.

---

## 19. Postel's Law (Robustness)
**Definition.** Be liberal in what you accept, conservative in what you send.

**Why it applies.** Inputs and AI/provider responses vary widely.

**Implementation.** `humanize_ai_error` accepts *any* provider exception shape and classifies it (quota/auth/timeout/network/unknown) into a safe message; forms validate leniently and normalise (e.g., channel names lowercased/hyphenated in `Chat.tsx`); avatar components fall back to initials when a photo URL is dead (`Avatar` in `primitives.tsx`).

**Evaluation.** Strong; the UI degrades gracefully on bad input/output.

**Limitations.** Lenient parsing must not hide security-relevant errors (kept server-enforced).

**Future.** Structured error codes surfaced to observability.

---

## 20. Paradox of the Active User
**Definition.** Users skip docs and start immediately, so value must be reachable without setup.

**Why it applies.** New workspaces must feel useful on day one.

**Implementation.** Sensible defaults (timezone guess, seeded workspace data path), an **AI briefing** that delivers value with zero configuration, and inline empty-state guidance (`.empty-state`) rather than requiring a manual - `dashboard/page.tsx`, `flowai-scope.css`.

**Evaluation.** Good; immediate value without a setup wall.

**Limitations.** Hidden actions (Choice Overload) can be missed by non-readers.

**Future.** Optional contextual coach marks.

---

## 21. Occam's Razor & Pareto Principle
**Definition.** Prefer the simplest solution; ~80% of use comes from ~20% of features.

**Why it applies.** A broad product must foreground the vital few.

**Implementation.** The Home dashboard foregrounds the high-frequency 20% - tasks in flight, meetings, decisions, credits, "your day" - while the long tail lives one nav click away; the shell itself is minimal (rail + content) - `dashboard/page.tsx`, `AppShell.tsx`.

**Evaluation.** Strong; the default view is the vital few.

**Limitations.** "Vital few" varies by role; currently one default.

**Future.** Role-based dashboards.

---

## 22. Mental Model
**Definition.** Users act on their internalised belief of how the system works.

**Why it applies.** Violating expectations causes errors and distrust.

**Implementation.** Consistent object model (workspace → channels/projects/docs/members), URL structure `/w/{workspaceId}/{module}` that matches the nav, and metaphors borrowed from incumbents (Jakob's Law) keep the model predictable - `frontend/app/w/[workspaceId]/*`.

**Evaluation.** Strong; navigation and structure are predictable.

**Limitations.** The AI layer is a newer model users are still forming.

**Future.** Consistent AI affordance language across modules.

---

## Deliberately not forced (honest scoping)

- **Parkinson's Law** ("work expands to fill the time") - a project-management framing more than a UI law; FlowAI exposes due dates but does not (yet) impose time-boxing UI, so claiming a direct implementation would be a stretch. *Future*: time-boxed focus timer already exists on the dashboard ("50-min deep-work block"), which is the closest genuine touchpoint - a candidate to expand.
- **Cognitive Bias (general)** - an umbrella, not a single actionable pattern; specific biases are addressed above (anchoring via defaults, salience via Von Restorff). Listing a generic "bias" implementation would be filler.
- **Law of the instrument / novelty-specific laws** - not applicable to this product surface.

Forcing these would violate the project's own rule ("avoid forcing every UX law onto every page"); they are noted here for completeness with a rationale instead.
