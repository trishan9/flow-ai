import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

// Component/unit test runner for the frontend. Uses jsdom so React Testing
// Library can render components to a fake DOM, resolves the `@/` path alias from
// tsconfig, and loads jest-dom matchers via test/setup.ts. Runs independently of
// Next.js, so it is unaffected by the app's forked Next 16 dev server.
export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', '.storybook'],
    // Components under test import no CSS files directly (styles are global), so
    // skip CSS processing to keep runs fast.
    css: false,
  },
})
