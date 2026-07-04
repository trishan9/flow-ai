import type { StorybookConfig } from '@storybook/react-vite'

// Storybook uses the plain React + Vite builder (NOT @storybook/nextjs) so it is
// fully decoupled from the app's forked Next 16 dev server. Design-system
// components are pure React, so they render in isolation here. The `@/` path
// alias is wired via vite-tsconfig-paths in viteFinal.
const config: StorybookConfig = {
  stories: ['../components/**/*.stories.@(ts|tsx)'],
  framework: '@storybook/react-vite',
  // Serve the app's public assets (e.g. /logo.png used by BrandMark) at the root.
  staticDirs: ['../public'],
  async viteFinal(cfg) {
    const tsconfigPaths = (await import('vite-tsconfig-paths')).default
    cfg.plugins = cfg.plugins ?? []
    cfg.plugins.push(tsconfigPaths())
    return cfg
  },
}

export default config
