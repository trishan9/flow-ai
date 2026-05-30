'use client'

import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { I18nProvider } from '@/lib/i18n'
import { ThemeProvider } from '@/lib/theme'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
    <I18nProvider>
    <TooltipProvider delay={300}>
      {children}
      <Toaster
        position="bottom-right"
        richColors
        expand={false}
        visibleToasts={4}
        gap={10}
        toastOptions={{
          style: {
            background: 'rgba(255, 255, 255, 0.97)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid rgba(0, 0, 0, 0.07)',
            borderRadius: '12px',
            boxShadow:
              '0 16px 40px rgba(11, 20, 16, 0.10), 0 4px 12px rgba(11, 20, 16, 0.06), 0 0 0 1px rgba(255,255,255,0.6) inset',
            fontFamily: 'var(--font-space-grotesk), var(--font), sans-serif',
            fontSize: '13.5px',
            padding: '14px 16px',
            minWidth: '340px',
            maxWidth: '420px',
          },
          classNames: {
            title: 'font-semibold tracking-[-0.01em]',
            description: 'text-[12.5px] opacity-70 mt-0.5',
            actionButton:
              'bg-[var(--primary)] text-white text-[12px] font-semibold rounded-[7px] px-3 py-1.5 hover:bg-[#126e34] transition-colors',
            cancelButton:
              'bg-transparent text-[var(--muted)] text-[12px] font-medium rounded-[7px] px-3 py-1.5 border border-[var(--border)] hover:bg-[var(--bg)] transition-colors',
            closeButton:
              'rounded-full hover:bg-[var(--bg)] transition-colors',
          },
        }}
      />
    </TooltipProvider>
    </I18nProvider>
    </ThemeProvider>
  )
}
