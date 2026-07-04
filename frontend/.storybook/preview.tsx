import type { Preview } from '@storybook/react-vite'
import React from 'react'

// Real app typography. The app loads Inter + Space Mono via next/font and exposes
// them as the `--font-inter` / `--font-space-mono` CSS variables; Storybook has no
// Next pipeline, so we self-host the same families with @fontsource and re-point
// those variables (on <html>, so Radix portals inherit them too). This makes every
// story render in the product's actual type, not a system fallback.
import '@fontsource/inter/300.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/space-mono/400.css'
import '@fontsource/space-mono/700.css'

// The FULL app stylesheet: Tailwind v4 + shadcn tokens + tw-animate + the FlowAI
// design system (globals.css `@import`s flowai-scope.css itself). Loading this -
// not just flowai-scope.css - means the shadcn `ui/*` primitives (Button, Dialog,
// Select, …) render with their real Tailwind classes, exactly as in the app.
// Vite auto-applies postcss.config.mjs (@tailwindcss/postcss), which scans the
// component + story sources for utility classes.
import '../app/globals.css'

const preview: Preview = {
  parameters: {
    layout: 'centered',
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    backgrounds: { disable: true }, // the decorator owns the surface
  },
  // A global toolbar toggle to preview any story in light or dark - the same
  // `data-theme` + `.dark` switch the real app uses.
  globalTypes: {
    theme: {
      description: 'FlowAI theme',
      defaultValue: 'light',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme ?? 'light'
      React.useEffect(() => {
        const el = document.documentElement
        el.setAttribute('data-theme', theme)
        el.classList.toggle('dark', theme === 'dark')
        // Resolve the same font variables next/font sets in the app - on <html> so
        // portalled overlays (Dialog/Dropdown/Tooltip) inherit them too.
        el.style.setProperty('--font-inter', "'Inter'")
        el.style.setProperty('--font-space-mono', "'Space Mono'")
      }, [theme])

      // shadcn `ui/*` primitives are authored for the app root (Tailwind tokens on
      // :root/.dark). They must NOT sit inside `.flowai-scope`, whose unlayered
      // `& button { background:none; padding:0 }` reset would strip them. FlowAI
      // design-system stories, conversely, need `.flowai-scope`. Pick per story.
      const isShadcn = context.title.startsWith('shadcn UI/')

      if (isShadcn) {
        return (
          <div style={{ padding: 24, background: 'var(--background)', color: 'var(--foreground)', fontFamily: 'var(--font-sans, var(--font-inter))', borderRadius: 12 }}>
            <Story />
          </div>
        )
      }
      return (
        <div
          className="flowai-scope"
          style={{ padding: 24, background: 'var(--surface)', color: 'var(--fg)', fontFamily: 'var(--font)', borderRadius: 12 }}
        >
          <Story />
        </div>
      )
    },
  ],
}

export default preview
