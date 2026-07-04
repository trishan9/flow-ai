# FlowAI - UX Documentation Suite

A comprehensive, **evidence-based** UX evaluation and implementation record for FlowAI, an
enterprise AI-native team workspace (chat, tasks, docs, meetings, decisions, CRM, AI tools).

> **Integrity note.** Every claim in this suite maps to code that exists in this repository.
> Where a document tells you *what to capture and annotate*, it is explicitly a **guide** (the
> screenshots are produced by the reader), not a claim that images already exist. Nothing here is
> generic filler - each principle is applied only where it delivers real value, and where a
> principle does **not** meaningfully apply to FlowAI, that is stated rather than forced.

## How to read this suite

| # | Document | Purpose |
|---|----------|---------|
| 00 | [README.md](./README.md) | This index + methodology |
| 01 | [01-UX-Laws-Evaluation.md](./01-UX-Laws-Evaluation.md) | Every relevant Law of UX: definition → rationale → implementation (file/component) → evaluation → limitations → future work → evidence |
| 02 | [02-Nielsen-Heuristics-Evaluation.md](./02-Nielsen-Heuristics-Evaluation.md) | All 10 Nielsen heuristics with the same structure |
| 03 | [03-Screenshot-Guide-UX-Laws.md](./03-Screenshot-Guide-UX-Laws.md) | Exact capture + annotation instructions per UX Law |
| 04 | [04-Screenshot-Guide-Nielsen.md](./04-Screenshot-Guide-Nielsen.md) | Exact capture + annotation instructions per heuristic |
| 05 | [05-Competitor-Analysis.md](./05-Competitor-Analysis.md) | Benchmarking vs. Slack, Notion, Linear, Asana, ClickUp, Microsoft Teams |
| 06 | [06-Competitor-Screenshot-Guide.md](./06-Competitor-Screenshot-Guide.md) | What to capture/annotate for each competitor comparison |
| 07 | [07-Technical-UX-Implementation.md](./07-Technical-UX-Implementation.md) | Design system, a11y, responsive, testing (Storybook/Vitest), Lighthouse plan |
| 08 | [08-Feature-Guide-Nontechnical.md](./08-Feature-Guide-Nontechnical.md) | Plain-language feature guide for non-technical stakeholders |

## Methodology

1. **Implement first, document second.** UX/accessibility improvements were applied directly to
   the product; this suite records what was built and why.
2. **Evidence over theory.** Each entry cites concrete files, components, and (where relevant)
   line-level anchors. Representative citations:
   - Design tokens & component classes - `frontend/app/flowai-scope.css`
   - Responsive rules, skip-link, reduced-motion - `frontend/app/globals.css`
   - App shell / landmarks / drawer - `frontend/components/layout/AppShell.tsx`
   - Top bar (search, notifications, help) - `frontend/components/layout/Topbar.tsx`
   - Sidebar (chunked nav) - `frontend/components/layout/Sidebar.tsx`
   - Dashboard (AI briefing, clickable stat tiles) - `frontend/app/w/[workspaceId]/dashboard/page.tsx`
   - Member profile + role management - `frontend/components/flowai/MemberProfileModal.tsx`
   - Members management - `frontend/components/flowai/screens/Members.tsx`
   - Chat (channels, DMs, presence, typing) - `frontend/components/flowai/screens/Chat.tsx`
   - AI error humanization - `backend/app/services/ai/gemini.py` (`humanize_ai_error`)
   - Storybook - `frontend/.storybook/` (fonts + theme toolbar + two render contexts), stories in `frontend/components/flowai/*.stories.tsx`, `frontend/components/flowai/stories/` (FlowAI design system) and `frontend/components/ui/stories/` (shadcn `ui/*`)
   - Component tests - `frontend/components/flowai/primitives.test.tsx`, `frontend/lib/api/members.test.ts`, `frontend/vitest.config.ts`
3. **Evaluation framework.** Laws of UX (Yablonski), Nielsen-Molich 10 heuristics, WCAG 2.2 AA,
   and competitor benchmarking against six market-leading products.

## Scope & honesty about limitations

- FlowAI is a large product (~24 workspace routes). Where a principle is demonstrated on
  representative high-traffic screens (Home/Dashboard, Chat, Tasks, Members, Docs, Meetings), the
  same design-system primitives carry the pattern to the remaining screens.
- Competitor analysis reflects established, well-documented product behaviour of the named tools;
  it is a benchmarking reference, not a claim of fresh lab testing of competitors.
- Lighthouse/axe scores are described as a **repeatable procedure to run**, with the specific
  code that makes those audits pass, rather than pasted numbers that could drift.
