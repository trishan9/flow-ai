# FlowAI Design System

The single source of truth for how the app looks. Every colour, size, and component in the product
is driven by the tokens and classes documented here - defined once in
[`frontend/app/flowai-scope.css`](../frontend/app/flowai-scope.css) and consumed everywhere via CSS
variables and component classes. Because nothing is hardcoded, **theming is a one-file change** and
the whole app re-skins from a single palette override.

> **See it live.** The running app serves a rendered version of this document at **`/design-system`**
> ([`frontend/app/design-system/page.tsx`](../frontend/app/design-system/page.tsx)) - a living style
> guide built from the *real* primitives, with a light/dark toggle. It is intentionally **not linked
> from any navigation**, but is reachable by direct URL (allow-listed in
> [`frontend/proxy.ts`](../frontend/proxy.ts) `OPEN_PATHS`). Components in isolation, with controls,
> live in **Storybook** (`pnpm storybook`).

---

## 1. Architecture

- **Scope.** The entire system lives under the `.flowai-scope` class. This isolates FlowAI's token
  semantics (notably `--muted` = muted *text*) from the shadcn/Tailwind `:root` tokens (where
  `--muted` is a near-white *background*). A small "shadcn bridge" at the top of the scope re-points
  the Tailwind-facing `--color-*` variables so shadcn `ui/*` primitives also render correctly inside
  the scope.
- **Tokens over values.** Components read `var(--surface)`, `var(--primary)`, `var(--shadow-md)` etc.
  - never ad-hoc hex or rgba. This is what makes the system consistent by construction and themeable.
- **Dark mode.** `html[data-theme="dark"] .flowai-scope { … }` overrides the same token names with a
  warm, green-tinted near-black palette. `lib/theme.tsx` writes `data-theme` (and toggles the shadcn
  `.dark` class) and persists to `localStorage`; an inline script in `app/layout.tsx` applies it
  before first paint (no flash).
- **Type.** Inter (UI) and Space Mono (numerics/code) are loaded via `next/font` and exposed as
  `--font-inter` / `--font-space-mono`.

---

## 2. Color

Semantic tokens, not raw hex. Every status has a **solid** colour and a **soft** fill. Values below
are light-mode; the dark column is the `[data-theme="dark"]` override.

### Surfaces & structure

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f5f7f6` | `#0b100e` | App background (behind surfaces) |
| `--surface` | `#ffffff` | `#141b18` | Cards, panels, inputs |
| `--surface-2` | `#f8faf9` | `#1b2320` | Hover fills, subtle wells |
| `--surface-3` | `#e8eeeb` | `#26302b` | Skeletons, deeper wells |
| `--border` | `#e1e8e4` | `#262f2b` | Default hairline border |
| `--border-strong` | `#c9d4ce` | `#3a453f` | Hover/emphasis border |

### Text

| Token | Light | Dark | Use |
|---|---|---|---|
| `--fg` | `#0b1410` | `#e8ede9` | Primary text |
| `--fg-2` | `#2f3a34` | `#b7c1bc` | Secondary text |
| `--muted` | `#6a7570` | `#8b968f` | Muted / helper text |
| `--muted-2` | `#99a39d` | `#69736d` | Placeholder / tertiary |

### Brand & semantic

| Token | Light | Dark | Soft (light) |
|---|---|---|---|
| `--primary` | `#15803d` | `#2ea043` | `--primary-soft` `#ecfdf3` |
| `--primary-hover` | `#126e34` | `#3fb457` | `--primary-soft-2` `#d8f5e1` |
| `--success` | `#15803d` | `#3fb950` | `--success-soft` `#ecfdf3` |
| `--warning` | `#b45309` | `#d29922` | `--warning-soft` `#fffbeb` |
| `--danger` | `#c2410c` | `#f85149` | `--danger-soft` `#fef2f2` |
| `--info` | `#1d4ed8` | `#58a6ff` | `--info-soft` `#eff6ff` |
| `--violet` | `#7c3aed` | `#a78bfa` | `--violet-soft` `#f5f3ff` |

Accents: `--pink` `#db2777`, `--orange` `#ea580c`, `--emerald` `#16a34a`. `--ring` (`#15803d`) is the
focus-ring colour.

### AI

| Token | Value | Use |
|---|---|---|
| `--ai-grad` | `linear-gradient(135deg, #16a34a, #14b8a6, #0ea5e9)` | AI buttons, briefing accents |
| `--ai-grad-soft` | soft green→cyan→blue wash | AI panel backgrounds |

---

## 3. Typography

- **Families:** `--font` (Inter) for UI; `--font-mono` (Space Mono) for numbers, code, keyboard hints.
- **Base:** `14px` / line-height `1.45`, `font-feature-settings: "ss01"`, antialiased.
- **Weights:** 300 Light · 400 Regular · 500 Medium · 600 Semibold · 700 Bold.

| Role | Size | Weight | Letter-spacing |
|---|---|---|---|
| Display | 32px | 700 | -0.02em |
| Title | 22px | 600 | -0.015em |
| Heading | 18px | 600 | -0.01em |
| Subheading / `.modal-title` | 16px | 600 | -0.015em |
| Card title (`.card-title`) | 14px | 600 | -0.005em |
| Body | 14px | 400 | 0 |
| Body medium | 14px | 500 | 0 |
| Small | 12.5px | 400 | 0 |
| Section label (`.section-label`) | 10.5px | 600 | 0.06em, uppercase |

Helpers: `.muted` (muted text), `.mono` (Space Mono), `.tnum` (tabular numbers), `.kbd` (keyboard
key pill).

---

## 4. Spacing, radii, elevation, motion

- **Spacing scale** (`--space-*`): `1`=4 · `2`=8 · `3`=12 · `4`=16 · `5`=20 · `6`=24 · `8`=32 · `10`=40 px.
  Plus `--gap` 16px, `--row` 36px.
- **Radii:** `--radius-sm` 6 · `--radius` 8 · `--radius-md` 10 · `--radius-lg` 12 · `--radius-xl` 16 px.
- **Elevation:** `--shadow-sm`, `--shadow`, `--shadow-md`, `--shadow-lg` (soft, layered; deeper in dark).
  Cards use `sm` at rest, `md` on hover. Never write ad-hoc rgba shadows.
- **Motion:** one shared easing `--ease` = `cubic-bezier(0.16, 1, 0.3, 1)`; one focus ring
  `--ring-shadow`. Global keyframes (`spin`, `fadeIn`, `scaleIn`, `slideInUp`, `skeleton-*`, `typing`,
  …) are hoisted to global scope. All animation respects `prefers-reduced-motion`.

---

## 5. Components

All are CSS classes on plain elements (React primitives in
[`components/flowai/primitives.tsx`](../frontend/components/flowai/primitives.tsx) wrap the common
ones: `Icon`, `Avatar`, `Badge`, `Dot`).

### Buttons - `.btn`
Base: 32px tall, `--radius-sm`, 13px/500.

| Modifier | Purpose |
|---|---|
| `.btn-primary` | Primary green action |
| `.btn-dark` | High-contrast dark action |
| `.btn-danger` | Destructive action |
| `.btn-accent` | Accent (primary-tinted) |
| `.btn-ghost` | Low-emphasis, transparent |
| `.btn-ai` | AI action (gradient fill) |
| `.btn-sm` / `.btn-lg` | 28px / 40px sizes |
| `.btn-icon` | Square icon-only (32px) |
| `:disabled` | 50% opacity, not-allowed |

> Coloured variants re-declare `background` on `:hover` so the base `.btn:hover` can't flip them to
> surface-2 (which would hide their white text).

### Cards - `.card`
Surface + border + `--shadow-sm`. Add-ons: `.card-interactive` (hover lift), `.card-pad` (20px pad),
`.card-header` (padded header row with bottom border), `.card-title`, `.card-sub`.

### Inputs & fields
`.input` (36px field wrapper; `:focus-within` shows the ring), `.input-lg` (42px), `textarea.input`
(block, resizable). Field group: `.field` + `.field-label` / `.field-hint` / `.field-error`.
`.kbd` for keyboard-shortcut pills.

### Badges & indicators - `.badge`
Pill, 20px tall. Variants: `.badge-soft`, `.badge-success`, `.badge-warning`, `.badge-danger`,
`.badge-info`, `.badge-violet`, `.badge-ai` (gradient dot + tint). `.dot` (6px status dot),
`.live-dot` (pulsing).

### Avatars - `.av`
28px circle with initials fallback. Sizes: `.av-sm` (22) · `.av-lg` (40) · `.av-xl` (64).

### Navigation
- `.nav-item` (+`.active`, `.ico`, `.count`, `.count.alert-count`) - sidebar rows.
- `.tabs` / `.tab` (+`.active`, `.count`) - underline tabs.
- `.segment > button` (+`.active`) - compact segmented control.
- `.section-label` - uppercase group heading.

### Overlays
- `.menu` / `.menu-item` (+`.danger`) / `.menu-label` / `.menu-divider` - dropdown menus.
- `.modal` / `.modal-header` / `.modal-title` / `.modal-sub` / `.modal-body` / `.modal-footer`
  (+ `.modal-backdrop`, `.modal-popup` for the Base UI Dialog).
- `.toast` (+`.toast-success` / `-info` / `-warning` / `-danger` / `-ai`) - notifications.
- `.tip[data-tip]` - pure-CSS hover tooltip.

### Feedback
- `.progress > .fill` (+`.progress.ai` for gradient) - progress bars.
- `.spinner` / `.spin` - loading spinner.
- `.skeleton` - pulsing + sweeping loading block.
- `.typing-dots` - AI typing indicator.
- `.empty-state` (+`.icon-wrap`) - empty/zero states.

### AI surfaces
- `.ai-surface` - soft gradient wash panel.
- `.ai-border` (+`> .inner`) - 1px gradient border around a normal surface.

### Utility
`.row`, `.col`, `.spacer`, `.divider`, `.hover-ring`, `.row-clickable`, `.with-dot`, `.grid` +
`.grid-2/3/4/5` (collapse to 1 column ≤899px), `.content` / `.content-pad`.

---

## 6. Where things live

| Concern | File |
|---|---|
| Tokens + component classes (source of truth) | `frontend/app/flowai-scope.css` |
| Dark palette override | same file, `html[data-theme="dark"] .flowai-scope` |
| Tailwind/shadcn token bridge + globals | `frontend/app/globals.css` |
| Theme provider (light/dark) | `frontend/lib/theme.tsx` |
| React primitives (`Icon`/`Avatar`/`Badge`/`Dot`) | `frontend/components/flowai/primitives.tsx` |
| Live style guide page | `frontend/app/design-system/page.tsx` (`/design-system`) |
| Component catalogue (isolated) | Storybook - `frontend/.storybook/`, `pnpm storybook` |
| Related UX docs | `docs/ux/07-Technical-UX-Implementation.md` (§1, §10) |
