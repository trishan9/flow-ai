# Technical UX Implementation - FlowAI

How the UX principles in reports 01-02 are realised in code, and how to verify them. Everything
here points to real files and runnable commands.

---

## 1. Design system & tokens

**Single source of truth:** `frontend/app/flowai-scope.css`, scoped under `.flowai-scope` to avoid
colliding with the shadcn/Tailwind `:root` tokens.

- **Colour:** semantic tokens - `--surface/-2/-3`, `--border/-strong`, `--fg/-2`, `--muted/-2`,
  `--primary(+hover/soft)`, `--success/warning/danger/info/violet`, `--ai-grad`.
- **Elevation:** layered scale `--shadow-sm/-/md/lg` (refined for soft, premium depth).
- **Spacing:** `--space-1…10` (4→40px) for consistent rhythm.
- **Motion:** one shared easing `--ease` and one focus ring `--ring-shadow`.
- **Radii/typography:** `--radius-sm…xl`, Inter + Space Mono, `-webkit-font-smoothing: antialiased`.

**Adoption:** a repo-wide sweep converted ad-hoc hex to `var(--token)` across the dashboard, Top bar,
profile modal, Profile screen and ~25 workspace components; intentional semantic literals
(role/brand colours) are deliberately retained. Result: **theming is a one-file change** (dark mode
becomes tractable).

**Reusable component classes:** `.btn`(+`primary/dark/ghost/danger/ai/sm/lg/icon`), `.card`(+`card-pad/
card-header/card-title/card-interactive`), `.input`(+`input-lg`, `textarea`), `.badge`(+kinds),
`.av`(avatar), `.nav-item`, `.tabs`, `.tab`, `.segment`, `.menu`/`.menu-item`, `.modal`/`.toast`,
`.progress`, `.skeleton`, `.empty-state`, `.spinner`. React primitives wrap these in
`frontend/components/flowai/primitives.tsx` (`Icon`, `Avatar`, `Badge`, `Dot`).

---

## 2. Accessibility implementation (WCAG 2.2 AA targets)

| WCAG ref | Implementation | File |
|---|---|---|
| 2.4.1 Bypass Blocks | **Skip to main content** link (off-screen until focused) | `globals.css` `.skip-link`, `AppShell.tsx` |
| 1.3.1 Info & Relationships | Semantic `<main id="main-content">` landmark | `AppShell.tsx` |
| 2.4.7 Focus Visible | Consistent keyboard focus ring on all interactive controls via `:focus-visible` + `--ring-shadow` | `flowai-scope.css` |
| 4.1.2 Name, Role, Value | `aria-label` on icon buttons (bell w/ live count, help, search, new task, menu open/close); `aria-haspopup`/`aria-expanded` on dropdown triggers; `aria-keyshortcuts` on search | `Topbar.tsx`, `AppShell.tsx` |
| 2.3.3 Animation from Interactions | Global `@media (prefers-reduced-motion: reduce)` neutralises animations/transitions | `globals.css` |
| 1.1.1 Non-text Content | `alt` text on images; `Avatar` falls back to initials on dead URLs | `primitives.tsx` |
| 2.1.1 Keyboard | Custom controls (dashboard tiles) are `role="button"`, `tabIndex=0`, Enter/Space handlers | `dashboard/page.tsx` |
| 1.4.3 Contrast | Semantic token palette chosen for legible text-on-surface; verify per §7 | `flowai-scope.css` |

Focus is **not** trapped incorrectly: modals handle Esc; the skip link moves focus to the `<main>`
(tabIndex=-1) target.

---

## 3. Responsive behaviour

- **Breakpoint 900px:** the 260px sidebar becomes an off-canvas **drawer** (hamburger + backdrop +
  route-close) - `AppShell.tsx`.
- **Grid collapse:** `.grid-2/3/4/5` and `.dash-body > div[style*="grid"]` collapse to one column
  ≤899px - `flowai-scope.css`, `globals.css`.
- **Top bar ≤560px:** icon-only search, compact New-task via `.tb-*` classes - `globals.css`.
- **Tables:** `.tbl-card`/`toolbar-scroll` scroll horizontally instead of forcing page overflow.
- **Test at 375 / 768 / 1440** and assert `scrollWidth - clientWidth <= 2` per page (see §7).

---

## 4. Storybook (design QA in isolation)

- Builder: **`@storybook/react-vite`** (not `@storybook/nextjs`) - decoupled from the forked Next 16
  so it can't be broken by app-server issues. Config: `frontend/.storybook/main.ts` (serves
  `../public` so `BrandMark`'s `/logo.png` resolves).
- **Full app stylesheet, both design systems.** `preview.tsx` imports `app/globals.css` (not just
  flowai-scope.css), so Tailwind v4 + shadcn tokens **and** the FlowAI design system are both live.
  Vite auto-applies `postcss.config.mjs` (`@tailwindcss/postcss`), which generates the utilities the
  shadcn `ui/*` primitives use. This means shadcn components render with their **real Tailwind
  classes**, exactly as in the app.
- **Two render contexts, picked per story.** shadcn `ui/*` primitives are authored for the app root
  (tokens on `:root`/`.dark`) and must NOT sit inside `.flowai-scope` - its unlayered
  `& button { background:none; padding:0 }` reset would strip them. FlowAI design-system stories, by
  contrast, need `.flowai-scope`. The `preview.tsx` decorator chooses by title: `shadcn UI/*` render
  in a plain app-root container; everything else in `.flowai-scope`.
- The decorator also **loads the product's real fonts** - Inter (300-700) and Space Mono (400/700)
  via `@fontsource` - and re-points the `--font-inter` / `--font-space-mono` variables (on `<html>`,
  so portalled overlays inherit them). A **Theme toolbar** (Light/Dark) stamps `data-theme` + `.dark`
  on `<html>`, so any story - FlowAI or shadcn - can be checked in both themes.
- **Coverage (broad):**
  - `Foundations/*` - Typography (type scale, Inter weights, Space Mono numerics & code), Colors
    (live token swatches), Icons (the full self-contained icon set).
  - `Primitives/*` - Avatar/Badge/Dot.
  - `Design System/*` (FlowAI classes) - Buttons, Inputs & Fields, Feedback, Navigation, Menus &
    Modals, plus the FlowAI-token controls Select / Date pickers.
  - `shadcn UI/*` - Button, Badge, Card, Avatar, Form Controls (Input/Label/Switch), Tabs,
    Progress / Separator / Skeleton, and Overlays (Dialog, Dropdown, Popover, Tooltip - built on
    Base UI, composed via the `render={<El/>}` prop, portalling to `<body>`).
  - `Brand/*` - app logo (both tones) + integration logos.

  FlowAI stories live in `components/flowai/stories/`; shadcn stories in `components/ui/stories/`.
- **One deliberate exclusion:** `workspace-icon.tsx` eagerly maps the entire `lucide-react/dynamic`
  registry at module scope (fine under Next, breaks rolldown-vite module eval), so it is not imported
  into a story; its letter-avatar visual is reproduced dependency-free instead.
- **Run:** `pnpm storybook` (dev, :6006) · `pnpm build-storybook` (static). Build verified passing;
  every story render-checked (light + dark) via a headless Playwright pass.

## 5. Component testing (Vitest + React Testing Library)

- Config: `frontend/vitest.config.ts` (jsdom, `@/` alias via vite-tsconfig-paths, jest-dom matchers
  via `frontend/test/setup.ts`), decoupled from Next.
- Tests: `frontend/components/flowai/primitives.test.tsx` (Avatar initials/photo/size, Badge kinds),
  `frontend/lib/api/members.test.ts` (`memberLabel` logic). **12 tests passing.**
- **Run:** `pnpm test` · `pnpm test:watch`.
- **Recommended next:** interaction tests with `@testing-library/user-event` (open the role dropdown,
  toggle a chip, assert the optimistic state) and Storybook play-functions.

## 6. Visual regression testing (procedure)

Storybook stories are the fixtures. Recommended: add **@storybook/test-runner** or **Chromatic**, or a
lightweight Playwright loop that screenshots each `iframe.html?id=<story>&viewMode=story` and diffs
against a baseline. The static Storybook build (`storybook-static/`) is directly serveable for this
(`python -m http.server --directory storybook-static`), which is how the design-system renders were
verified in-session.

---

## 7. Audits & QA procedures (runnable, not pasted numbers)

Numbers drift, so this documents **how to run** each audit and **the code that makes it pass**.

- **Lighthouse (Accessibility/Best-Practices/Performance):**
  `pnpm build && pnpm start`, then Chrome DevTools → Lighthouse on `/w/WS/dashboard`. The a11y
  category is supported by §2 (labels, landmarks, contrast tokens, focus). Run against a
  production build (dev-mode overlays/HMR skew scores).
- **axe-core:** install `@axe-core/playwright` and assert zero serious/critical violations on the
  core routes after login. The skip-link, landmark, and ARIA work in §2 target this.
- **Keyboard pass:** from page top, Tab → Skip link appears → Enter jumps to `<main>`; Tab through
  the Top bar → every control has a visible ring and an accessible name.
- **Reduced-motion:** enable OS "reduce motion" → confirm animations are neutralised (global media
  query in `globals.css`).
- **Responsive:** drive 375/768/1440 (Playwright) and assert no horizontal overflow per §3.
- **Hydration:** the app runs clean - verified 0 hydration errors on the dashboard after fixing the
  live-clock SSR mismatch (`useLiveClock` starts `null`; Top bar uses `suppressHydrationWarning`).

## 8. Usability testing (protocol to run)

Moderated, 5-8 participants, think-aloud, task-based. Suggested tasks mapping to the heuristics:
create a task (H2/H7), assign a member a role (H5/Fitts), find where a decision was logged (H6),
recover from an AI error (H9), navigate on mobile (responsive/H3). Capture time-on-task, error
rate, and SEQ. Feed findings back into reports 01-02.

## 9. Key UX-engineering decisions (rationale)

- **Tokens over inline hex** → consistency by construction (H4) + theming.
- **`.flowai-scope` isolation** → design tokens coexist with shadcn without collision.
- **Optimistic UI + server enforcement** → Doherty-threshold responsiveness without trusting the
  client (security-safe).
- **Centralised `humanize_ai_error`** → one place guarantees no raw provider blob ever reaches a
  user (H9) - the single highest-leverage error-UX decision.
- **react-vite Storybook / Next-decoupled Vitest** → tooling stable against a bleeding-edge forked
  Next 16.

## 10. Theming (light / dark) and internationalization

**Dark mode.** The single-token architecture (section 1) makes dark mode a token override, not a
rewrite. `lib/theme.tsx` (`ThemeProvider` + `useTheme`) writes the chosen theme to
`<html data-theme="dark|light">`, **and toggles the shadcn `.dark` class** on the same element so
that shadcn `ui/*` primitives (Select, Dialog, Popover) and any Tailwind `dark:` utilities flip in
lock-step with the FlowAI tokens. The choice persists to `localStorage` (`flowai:theme`); an inline
script in `app/layout.tsx` applies both the attribute and the class before first paint (no flash).
`app/flowai-scope.css` defines a cohesive dark palette under `html[data-theme="dark"] .flowai-scope`
- a warm, green-tinted near-black with a brighter primary and deeper shadows - plus an expanded
**shadcn bridge** (`--color-card/-foreground`, `--color-popover/-foreground`, `--color-border`,
`--color-input`, `--color-ring`, `--color-secondary/-foreground`) so shadcn controls read correctly.
Because components read `var(--surface)/--fg/--border/...`, every `.card/.btn/.badge` and tokenized
inline style flips automatically.

Repo-wide sweeps closed the inline-literal gaps that a token architecture cannot reach on its own:
- `background:'#fff'|'white'` → `var(--surface)` (both direct assignments and the false branch of
  `active ? … : '#fff'` ternaries), anchored to the `background:` property so `color:'#fff'` white
  text is left intact.
- `color-mix(in oklch, <accent> 12%, white)` icon-chip tints → `…, var(--surface-2))`, so the soft
  accent chips (quick actions, inbox, meetings, members, settings) tint against the theme surface
  instead of a fixed white.
- Fixed light literals such as the Settings danger-zone row (`rgba(254,242,242,.5)` → `var(--danger-soft)`).
- **Fixed-contrast exceptions are intentional:** the AI Briefing card is a dark green gradient in
  *both* themes, so its solid pill buttons (`GlassBtn`) keep a white background with a hard-coded dark
  text colour (`#0b1410`) rather than `var(--fg)` - which would flip to near-white and vanish.

**Logo.** The brand mark (`BrandMark.tsx`, `public/logo.png`) is black art for light surfaces. Rather
than swap assets, `flowai-scope.css` inverts it in dark mode with
`html[data-theme="dark"] .flowai-scope img[alt="FlowAI"] { filter: brightness(0) invert(1) }`
(the art is monochrome, so this is lossless → a clean white mark). The explicit `tone="light"` inline
filter still wins where used (auth/marketing), so there is no double-invert.

**Favicon.** Same idea for the browser-tab icon: `app/icon.svg` embeds the monochrome mark and carries
`@media (prefers-color-scheme: dark) { image { filter: invert(1) } }`, so the tab icon is **dark on
light tab bars and white on dark tab bars** - never an invisible black-on-black. Modern browsers pick
the SVG (`type="image/svg+xml"`); `app/favicon.ico` remains as a legacy fallback.

**Per-page tab titles (H1 wayfinding).** The root metadata declares `title: { template: "%s · FlowAI" }`,
and each route sets its own title through Next's **metadata API** - server `page.tsx` files
`export const metadata = { title: 'Chat' }`; the few client pages (dashboard, analytics, inbox, login,
signup, join, design-system) get a one-line server `layout.tsx` that exports the title. So a user with
many tabs sees "Chat · FlowAI", "Tasks · FlowAI" - server-rendered, no flash, and no fight with the
framework over `document.title` (`app/layout.tsx`, per-route `page.tsx`/`layout.tsx`).

- **Toggle:** the user menu (`UserDropdown.tsx`) **Appearance** control - a full-width segmented
  control with icon **and** text labels (`☀ Light` / `🌙 Dark`), replacing the earlier cramped
  icon-only toggle for a clearer, more tappable, unmistakably-active UX.
- **Evidence:** `lib/theme.tsx`, `app/layout.tsx`, `app/flowai-scope.css` (dark block + logo rule),
  `UserDropdown.tsx`.
- **Honest scope:** the workspace shell, dashboard, analytics, chat, meetings, members, settings and
  modals are fully themed and verified via dark-mode screenshots.
- **Auth pages are a deliberate light "island".** The login/signup screens are a light form beside a
  fixed dark-green marketing panel, so they must stay light even when the user's saved app theme is
  dark - otherwise the shadcn inputs/buttons flip to dark over the white form and read as broken. A
  `.force-light` class (`globals.css`) re-declares the raw shadcn tokens to their `:root` light values;
  because CSS custom properties resolve from the nearest ancestor, it wins for that subtree over
  `html.dark`. Applied on `AuthSplitLayout`.
- **The marketing landing page (`/`) is fully theme-aware** with its own light/dark toggle in the nav
  (`components/landing/LandingPage.tsx`) - it drives the same `flowai:theme` preference, so a visitor's
  choice carries into the app. The AI section and hero briefing card stay dark in both themes as a
  brand constant; the brand mark flips via `BrandMark tone`.

**Internationalization (English / Nepali).** `lib/i18n.tsx` (`I18nProvider` + `useI18n`, `t()`) holds
`en` + `ne` dictionaries; the active language persists to `localStorage` (`flowai:lang`) and mirrors
the user's saved `preferences.locale`. `setLang` accepts either a `Lang` (`'en'|'ne'`) or a full
locale string (e.g. `'ne-NP'`), which it maps via `localeToLang`. Default is English. Missing keys
fall back to English then to the key, so coverage grows safely.
- **Controls:** the user menu **Language** segmented control (`English` / `नेपाली`, matching the
  redesigned Appearance control), **plus** the workspace **Settings → Default language** selector,
  which is now wired: changing it calls `setLang(locale)` alongside the workspace patch, so a Nepali
  locale flips the live app language (previously the selector saved the value but did nothing visible).
- **Coverage today:** full app chrome - sidebar navigation + sections, top bar (greeting, search,
  actions), settings and profile labels - verified rendering live in Nepali in both light and dark.
- **Menu label:** the profile-menu entry to Settings is now labelled **Settings** (was "Preferences"),
  matching the destination page and reducing the vocabulary-mismatch (H2, match to the real world).
- **Evidence:** `lib/i18n.tsx`, `Sidebar.tsx`/`Topbar.tsx` (`t(...)` usage), `UserDropdown.tsx`,
  `components/flowai/screens/Settings.tsx` (`WorkspaceSettings`).

**Customizable sidebar (per-user).** A new **Settings → Preferences** section (personal, available to
every role) lets each member **reorder or hide** both the sidebar nav **sections** (Workspace, AI Tools,
Settings) **and the individual items within each section** (expand a section to reorder/hide its items).
The layout is a personal preference - `{ order, hidden, itemOrder, itemHidden }` - stored in
`localStorage` keyed by user id (`lib/sidebar-layout.tsx`), applied live via a change event so the
Sidebar and the editor stay in sync across components and tabs. The nav definitions live in a shared
`lib/sidebar-nav.tsx` (used by both the Sidebar and the editor); the `Sidebar` renders sections and
items from the user's layout rather than a fixed list, then still applies role-permission filtering.
Hidden sections/items remain reachable through ⌘K and the profile menu, so nothing is ever orphaned.
Preferences also consolidates the Appearance and Language controls in one place.
- **Rationale (H7):** power users can pare the rail down to exactly what they use without imposing that
  on teammates - flexibility without added novice burden.
- **Evidence:** `lib/sidebar-layout.tsx`, `lib/sidebar-nav.tsx`, `components/layout/Sidebar.tsx`,
  `components/flowai/settings/PreferencesSettings.tsx`, `components/flowai/screens/Settings.tsx`.
