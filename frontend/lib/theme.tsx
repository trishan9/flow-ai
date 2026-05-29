'use client'

// App theme (light / dark). The chosen theme is written to <html data-theme>,
// which the .flowai-scope dark token overrides key off. Persisted to
// localStorage for instant, flash-free reload (see the inline script in the root
// layout that applies it before first paint).

import React from 'react'

export type Theme = 'light' | 'dark'
const STORAGE_KEY = 'flowai:theme'

type ThemeValue = { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void }

const ThemeContext = React.createContext<ThemeValue | null>(null)

function apply(theme: Theme) {
  if (typeof document === 'undefined') return
  const el = document.documentElement
  el.setAttribute('data-theme', theme)
  // Also toggle shadcn's `.dark` variant so ui/* components (Select, Dialog, …)
  // and Tailwind `dark:` utilities flip alongside the FlowAI tokens.
  el.classList.toggle('dark', theme === 'dark')
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Default light; hydrate the saved choice after mount (the inline layout
  // script has already applied it to <html>, so there is no visual flash).
  const [theme, setThemeState] = React.useState<Theme>('light')

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved === 'dark' || saved === 'light') setThemeState(saved)
    } catch { /* ignore */ }
  }, [])

  const setTheme = React.useCallback((t: Theme) => {
    setThemeState(t)
    try { window.localStorage.setItem(STORAGE_KEY, t) } catch { /* ignore */ }
    apply(t)
  }, [])

  const toggle = React.useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme])

  React.useEffect(() => { apply(theme) }, [theme])

  const value = React.useMemo(() => ({ theme, setTheme, toggle }), [theme, setTheme, toggle])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeValue {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) return { theme: 'light', setTheme: () => {}, toggle: () => {} }
  return ctx
}
