# Screenshot & Annotation Guide - Competitor Comparison (in depth)

A step-by-step capture guide for the [Competitor Analysis](./05-Competitor-Analysis.md). For each
comparison you place a **FlowAI** screenshot beside the **competitor's** screenshot and annotate the
**same dimension** on both with **red rectangles**. This guide tells you exactly: which FlowAI page to
open (and how to get there from login), what must be on screen, and which elements to box in red.

**Verdict colour of the caption** (not the boxes): 🟩 FlowAI advantage · 🟦 parity · 🟧 FlowAI gap.
The **annotation rectangles are always red** 🟥.

---

## 0. Setup (do this once, before capturing)

1. **App running:** `localhost:3000`. **Log in as the owner** so every page (analytics, admin,
   settings, roles) is visible:
   - Go to `localhost:3000` → **Sign in** → **Trishan Wagle** (`mailtotrishan@gmail.com`, your password).
   - You'll land on **Home / Dashboard** - this is your starting page for most shots.
2. **Second browser (only needed for Shot 12):** logged in as **Nischay** (`nischay@flowai.dev` /
   `Flowai2026!`), a **Member/Viewer**, to show permission differences.
3. **Consistency:** capture every FlowAI shot at **1280×800** (or 1440×900), **100% zoom**, **Light
   theme**, **English** - so the FlowAI/competitor pairs frame identically. (Shot 14 is the exception -
   it shows dark mode.)
4. **Warm up AI once** (open the dashboard so the briefing has generated; click a channel **Summarize**
   once) so AI shots don't show a "thinking…" state.
5. **File naming:** save pairs as `shotNN-flowai.png` and `shotNN-<competitor>.png` so they stay
   ordered in your case study.
6. **Competitor images:** capture from each product's own live app (or use their official product
   screenshots / press kit). You do **not** need paid accounts - the free tiers show the elements below.

> Legend used per shot: **Navigate** = the click path · **Capture** = what's on screen · **🟥 Red boxes**
> = the exact elements to annotate, each with the label to write next to it · **Caption** = the one line
> that ties the pair together.

---

## Shot 1 - Navigation & information architecture · 🟩 FlowAI vs Slack / Teams

**FlowAI**
- **Navigate:** you're on **Home / Dashboard** (`/w/…/dashboard`). Make sure the **left sidebar is
  expanded** (if collapsed, click the panel toggle top-left).
- **Capture:** full window - the whole left sidebar + the top bar.
- **🟥 Red boxes:**
  1. The three uppercase group labels **WORKSPACE**, **AI TOOLS**, **SETTINGS** (draw one tall box down
     the sidebar spanning all three) → label: *"24 modules chunked into 3 groups (Hick's Law)."*
  2. The top-bar search pill **"Search or ask AI… ⌘K"** → label: *"Command palette - jump anywhere."*
  3. The **workspace switcher** (top-left, "MedKodr ▾") → label: *"Workspace + project context."*

**Slack / Teams**
- **Capture:** their left rail with the channel list.
- **🟥 Red boxes:** box the **long flat/scrolling channel list** → label: *"Flat, ever-growing list -
  more scanning, more scroll."*

**Caption (🟩):** "FlowAI groups a broad app into 3 scannable sections + ⌘K; Slack/Teams grow a single
flat rail."

---

## Shot 2 - One tool vs six point tools · 🟩 FlowAI vs Slack + Linear + Notion

**FlowAI**
- **Navigate:** stay on **Dashboard**, sidebar expanded.
- **Capture:** the sidebar (crop to just the rail is fine).
- **🟥 Red boxes:** draw **one big box around the whole nav** and, inside it, small boxes on **Chat,
  Tasks, Docs, Meetings, Decisions, Members** (and AI Code / Automation) → label: *"Chat + tasks + docs
  + meetings + decisions + CRM + AI - in one rail."*

**Competitors (three small shots side by side)**
- **Slack:** its channel rail → 🟥 box it → *"Chat only."*
- **Linear:** its issues sidebar → 🟥 box it → *"Issues only."*
- **Notion:** its pages sidebar → 🟥 box it → *"Docs only."*

**Caption (🟩):** "One workspace spans what these three (and Asana, ClickUp, Teams) split across separate
products."

---

## Shot 3 - Chat model (zero-relearning) · 🟦 FlowAI vs Slack

**FlowAI**
- **Navigate:** Dashboard → click **Chat** in the sidebar (`/w/…/chat`). Click into **#general** (or
  #engineering). Hover a message so its action row appears.
- **Capture:** full chat screen - channel list, message thread, composer.
- **🟥 Red boxes:**
  1. The **channel list** (#general, #engineering, #design…) and the **Direct messages** section →
     label: *"Channels + DMs - the familiar Slack model."*
  2. The channel **header** (`# name`, members count, **Live** dot) → label: *"Presence + live status."*
  3. A **message** (avatar, name, timestamp) and its **emoji reactions** → label: *"Avatars, timestamps,
     reactions, threads."*
  4. The **composer toolbar** (bold/italic/code/link/list) + **@mention** → label: *"Rich composer, mentions."*
  5. The **Summarize** button (top-right of the channel) → label: *"AI channel summary (Slack has no
     equivalent built in)."*

**Slack**
- **Capture:** an equivalent channel view.
- **🟥 Red boxes:** the **same five elements** (channel list, header/presence, a message+reactions,
  composer, and - pointedly - the **absence** of a native AI-summary button).

**Caption (🟦):** "FlowAI matches Slack's chat conventions 1-for-1 (Jakob's Law → nothing to relearn),
and adds AI summarize on top."

---

## Shot 4 - AI woven in, not bolted on · 🟩 FlowAI vs Notion AI / Copilot

**FlowAI (two mini-shots)**
- **Navigate A:** Dashboard - the **AI Morning Briefing** card at the top (let it finish generating).
  - **🟥 Red boxes:** (1) the **briefing card body** (the summarized tasks/decisions/meetings) → *"AI
    synthesises across modules."* (2) the inline **action buttons** (Review / View / Nudge) → *"One-click
    actions, in context."*
- **Navigate B:** Chat → click **Summarize** on a channel → capture the AI bullet summary.
  - **🟥 Red box:** the generated bullets → *"AI lives inside the feature, not a side panel."*

**Notion AI / Copilot**
- **Capture:** the AI **side panel / slash-command popup** floating over the doc.
- **🟥 Red box:** the isolated panel → *"AI as a separate assistant you invoke, not woven into each module."*

**Caption (🟩):** "FlowAI's AI is connective tissue (briefings across modules, in-context summaries);
competitors bolt on a general assistant."

---

## Shot 5 - Conversation → Decision (unique to FlowAI) · 🟩 vs all six

**FlowAI (two mini-shots)**
- **Navigate A:** Dashboard → **Meetings** → click the past meeting **"Sprint 5 Review & Planning"**.
  Scroll to the **Key decisions** panel.
  - **🟥 Red box:** the **Key decisions** list (Adopt PostgreSQL…, Use eSewa…) → *"Decisions the AI
    extracted from the meeting."*
- **Navigate B:** sidebar → **Decisions**. Find the same decisions.
  - **🟥 Red boxes:** (1) a decision **card** (Adopt PostgreSQL…) → *"Tracked with owner + date."* (2) its
    **source tag** showing it came from a **meeting** → *"Auto-linked to where it was decided."*

**Competitors**
- No shot needed - **none of the six** turn conversations into a tracked decision log. Add a caption:
  *"Slack/Notion/Linear/Asana/ClickUp/Teams: no decision-extraction feature."*

**Caption (🟩):** "A meeting becomes a searchable decision automatically - a module none of the six offer."

---

## Shot 6 - Meeting intelligence · 🟦/🟩 FlowAI vs Microsoft Teams

**FlowAI**
- **Navigate:** Meetings → **"Sprint 5 Review & Planning"** (the seeded meeting). Stay near the top.
- **Capture:** the meeting detail - summary + speaking + decisions/actions.
- **🟥 Red boxes:**
  1. The **AI summary** paragraph → *"Auto-generated summary."*
  2. The **Speaking contribution** bars (Trishan 43%, Nischay 23%…) → *"Who spoke how much."*
  3. The **transcript** (timestamped speaker turns) → *"Searchable transcript."*
  4. The **Action items** + **Key decisions** panels → *"Action items and decisions extracted."*

**Microsoft Teams**
- **Capture:** the Teams meeting **recap / AI notes**.
- **🟥 Red box:** its summary/notes → *"Teams recaps too - but in a separate meetings app, and doesn't
  feed a workspace-wide Decisions log."*

**Caption (🟦→🟩):** "Parity on summary/transcription; FlowAI goes further - speaking stats + decisions
flow straight into the workspace."

---

## Shot 7 - Breadth with discipline (density) · 🟩 FlowAI vs ClickUp

**FlowAI**
- **Navigate:** Dashboard (default view).
- **Capture:** full window.
- **🟥 Red boxes:**
  1. The **restrained sidebar** (3 short groups) → *"Progressive disclosure - not everything at once."*
  2. The **generous whitespace** between the briefing card and the metric-tile row (box the gap/region)
     → *"Calm spacing (Law of Prägnanz)."*
  3. One **metric tile** as a clean bounded region → *"Consistent cards, one token system."*

**ClickUp**
- **Capture:** a **dense default view** (toolbars + nested sidebar + inline controls).
- **🟥 Red boxes:** box the **crowded toolbar** and the **deeply nested sidebar** → *"High control
  density → cognitive overload (Choice Overload)."*

**Caption (🟩):** "Same breadth ambition as ClickUp, engineered against overload - Hick's Law grouping,
whitespace, one visual system."

---

## Shot 8 - Task views (flexibility) · 🟦 FlowAI vs Asana / Linear

**FlowAI (three mini-shots - same tasks, three views)**
- **Navigate:** Dashboard → **Tasks** (`/w/…/tasks`).
- **Shot 8a - Board:** default Kanban.
  - **🟥 Red boxes:** (1) the **view toggle** (Board / List / Calendar) → *"Three views, one dataset."*
    (2) the **columns** (Backlog / Todo / In Progress / Complete) with **count badges** → *"Statuses +
    counts."* (3) a **task card** (title, story-point badge, assignee) → *"Priority, points, assignee."*
- **Shot 8b - List:** click **List** in the toggle. 🟥 box the **columns** (Task, Project, Sprint,
  Assigned, Priority, Status).
- **Shot 8c - Calendar:** click **Calendar**. 🟥 box tasks plotted on **due dates**.

**Asana / Linear**
- **Capture:** their board view.
- **🟥 Red box:** their board columns → *"Mature boards - FlowAI matches, in a lighter shell."*

**Caption (🟦):** "FlowAI matches Asana/Linear task maturity (board + list + calendar, points, sprints)
without the heavier chrome."

---

## Shot 9 - Onboarding: immediate value vs blank canvas · 🟩 FlowAI vs Notion

**FlowAI**
- **Navigate:** Dashboard right after login (a populated workspace).
- **Capture:** full window.
- **🟥 Red boxes:** (1) the **AI briefing already delivering a summary** → *"Value on first screen."*
  (2) the **populated widgets** (stat tiles, project pulse, activity) → *"Structured defaults, not an
  empty page."*

**Notion**
- **Capture:** a brand-new page / first-run **blank canvas**.
- **🟥 Red box:** the empty page → *"Blank-canvas paralysis (Paradox of the Active User)."*

**Caption (🟩):** "FlowAI opens with value + structure; Notion opens with a blank page you must design."

---

## Shot 10 - Keyboard efficiency · 🟦 FlowAI vs Linear

**FlowAI**
- **Navigate:** on any page, press **⌘K** (or **Ctrl+K**) to open the **command palette**.
- **Capture:** the palette open over the app.
- **🟥 Red boxes:** (1) the **command palette** with its search + result groups → *"Jump to any page /
  action from the keyboard."* (2) mention **⌘B** collapses the rail (add a small note).

**Linear**
- **Capture:** its **command menu** (Cmd/Ctrl+K).
- **🟥 Red box:** its command menu → *"Linear is the keyboard-depth benchmark - FlowAI is competitive."*

**Caption (🟦):** "Competitive keyboard accelerators (⌘K palette, ⌘B rail); Linear still edges raw depth."

---

## Shot 11 - Error UX (key differentiator) · 🟩 FlowAI vs everyone

**FlowAI**
- **Navigate:** trigger an AI error (e.g. exhausted Gemini quota, or temporarily set an invalid AI key),
  then use any AI feature (dashboard briefing refresh or chat **Summarize**). A **toast** appears.
- **Capture:** the toast + the surface behind it.
- **🟥 Red box:** the **plain-language error toast** (e.g. "AI is unavailable right now - please try
  again shortly") → *"Humanised, classified recovery (`humanize_ai_error`)."*

**Competitor**
- **Capture:** any tool surfacing a **raw provider/API error** or a generic **"Something went wrong."**
- **🟥 Red box:** that raw/generic error → *"Raw stack/JSON or a dead-end generic message."*

**Caption (🟩):** "FlowAI rewrites provider errors into a plain, actionable sentence (Nielsen H9); most
tools leak raw errors or say nothing useful."

---

## Shot 12 - Roles, permissions & enforcement · 🟦/🟩 FlowAI vs Slack / Notion

**FlowAI (three mini-shots)**
- **Shot 12a - matrix:** Dashboard → **Settings** → **Roles & permissions**.
  - **🟥 Red box:** the **role matrix** showing Owner / Admin / Member / Viewer → *"Four roles, granular
    permissions."*
- **Shot 12b - change role:** Settings → **Members**. Open a member's **role dropdown**.
  - **🟥 Red box:** the dropdown (Set as Admin / Member / Viewer) → *"Change roles inline; logged to the
    activity feed."*
- **Shot 12c - enforcement:** in the **second browser (Nischay as Viewer)** open **Tasks**.
  - **🟥 Red box:** where **"New task" is absent/disabled** (draw the box on the empty spot, with an
    arrow) → *"Server-enforced - the viewer literally can't create."*

**Slack / Notion**
- **Capture:** their admin roles/permissions screen.
- **🟥 Red box:** their role list → *"Roles exist everywhere - FlowAI's are enforced server-side, not
  just hidden in the UI."*

**Caption (🟦→🟩):** "Parity on having roles; FlowAI's advantage is server-side enforcement + inline
management + audit trail."

---

## Shot 13 - Accessibility baseline · 🟦 FlowAI vs any

**FlowAI (two mini-shots)**
- **Shot 13a - skip link:** load any page, click the browser address bar, then press **Tab** once. A
  **"Skip to main content"** link appears top-left.
  - **🟥 Red box:** the skip link → *"Bypass-blocks link (WCAG 2.4.1)."*
- **Shot 13b - focus ring:** press **Tab** a few more times to focus a button in the top bar.
  - **🟥 Red box:** the **visible focus ring** on the focused control → *"Consistent :focus-visible ring
    on every control."*

**Competitor**
- **Capture:** the same keyboard test on their app.
- **🟥 Red box:** presence/absence of a skip link + focus ring.

**Caption (🟦):** "FlowAI ships the a11y baseline - skip link, visible focus rings, reduced-motion, ARIA
labels (WCAG 2.2)."

---

## Shot 14 - Personalization (theme, language, sidebar) · 🟩 FlowAI advantage

**FlowAI (three mini-shots)**
- **Shot 14a - dark mode:** profile menu (bottom-left) → **Appearance → Dark**. Capture the re-skinned app.
  - **🟥 Red box:** the toggle + the dark app → *"One-toggle dark mode, whole-app."*
- **Shot 14b - language:** same menu → **Language → नेपाली**. Capture the nav in Nepali.
  - **🟥 Red box:** the Nepali sidebar labels → *"Live English / Nepali localization."*
- **Shot 14c - customizable sidebar:** **Settings → Preferences → Sidebar**. Hide/expand a section.
  - **🟥 Red boxes:** (1) the **Shown/Hidden** toggles + reorder arrows → *"Reorder or hide sections and
    items."* (2) the **live sidebar** reflecting the change → *"Per-user, applied instantly."*

**Competitors**
- Note which offer dark mode (most) and localization (some), but **none** let a member reorder/hide their
  own nav per-user in this way.

**Caption (🟩):** "Theme + localization + a personally customizable sidebar - flexibility (H7) beyond most
competitors."

---

## Shot 15 - Honesty shots (🟧 gaps FlowAI is closing) - include for rigour

Add these amber-captioned pairs so the case study is balanced, not a sales deck:

- **15a - single default dashboard:** FlowAI dashboard vs a competitor's **role-based / customizable
  dashboard**. 🟥 box FlowAI's one layout → *"🟧 One default dashboard today - role-based dashboards are
  P0 on the roadmap."*
- **15b - integrations catalogue:** FlowAI **Integrations** page vs **Slack's app marketplace**. 🟥 box
  the smaller FlowAI catalogue → *"🟧 Younger ecosystem - integrations marketplace is P2."*
- **15c - validation timing / mobile:** optionally, a form that validates on submit, or a narrow-viewport
  screen → *"🟧 Known follow-ups (see report §6 recommendations)."*

Each amber shot should reference the matching **P0–P2 recommendation** in
[05 §6](./05-Competitor-Analysis.md).

---

## Quick capture checklist

| # | FlowAI page (from login) | vs |
|---|---|---|
| 1 | Dashboard - sidebar + ⌘K | Slack/Teams rail |
| 2 | Dashboard - whole sidebar | Slack + Linear + Notion |
| 3 | Chat → #general | Slack channel |
| 4 | Dashboard briefing + Chat Summarize | Notion AI / Copilot panel |
| 5 | Meetings → Sprint 5 → Decisions | (none) |
| 6 | Meetings → Sprint 5 | Teams recap |
| 7 | Dashboard | ClickUp dense view |
| 8 | Tasks → Board / List / Calendar | Asana / Linear board |
| 9 | Dashboard (populated) | Notion blank page |
| 10 | ⌘K palette | Linear command menu |
| 11 | AI error toast | raw/generic error |
| 12 | Settings → Roles / Members + Viewer browser | Slack/Notion roles |
| 13 | Skip link + focus ring | same test elsewhere |
| 14 | Dark mode + Nepali + Preferences sidebar | (mostly none) |
| 15 | Dashboard / Integrations (amber gaps) | role dashboards / Slack marketplace |
