'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ModalContextValue {
  open: (node: ReactNode) => void
  close: () => void
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const ModalContext = createContext<ModalContextValue | null>(null)

export function useModal(): ModalContextValue {
  const ctx = useContext(ModalContext)
  if (!ctx) throw new Error('useModal must be used inside ModalProvider')
  return ctx
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function ModalProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode | null>(null)
  const [visible, setVisible] = useState(false)
  const [animating, setAnimating] = useState(false)
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const open = useCallback((node: ReactNode) => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current)
    setContent(node)
    setVisible(true)
    setAnimating(true)
  }, [])

  const close = useCallback(() => {
    setAnimating(false)
    closeTimeoutRef.current = setTimeout(() => {
      setVisible(false)
      setContent(null)
    }, 200)
  }, [])

  // Clear any pending close timer on unmount.
  useEffect(() => () => { if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current) }, [])

  // ESC key handler
  useEffect(() => {
    if (!visible) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [visible, close])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (visible) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [visible])

  return (
    <ModalContext.Provider value={{ open, close }}>
      {children}
      {visible && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px 16px',
          }}
        >
          {/* Backdrop */}
          <div
            onClick={close}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(11, 20, 16, 0.45)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
              transition: 'opacity 200ms ease',
              opacity: animating ? 1 : 0,
            }}
          />

          {/* Modal container. `.flowai-scope` so the FlowAI design tokens
              (var(--muted) = gray text/icons, etc.) resolve here — the modal is
              rendered as a sibling of AppShell, outside its scope, so without
              this var(--muted) falls back to shadcn's near-white and icons/muted
              text become invisible. */}
          <div
            className="flowai-scope"
            style={{
              position: 'relative',
              zIndex: 1,
              background: 'var(--surface)',
              borderRadius: 16,
              boxShadow: '0 12px 40px rgba(11,20,16,0.12), 0 4px 12px rgba(11,20,16,0.06)',
              // Hug the modal's own declared width instead of forcing every modal
              // to 560px. A compact confirm (SignOutModal, 380) was previously
              // stranded left-of-centre inside an oversized 560 card. Each modal
              // now owns its width; we only cap it to the viewport.
              width: 'fit-content',
              maxWidth: 'calc(100vw - 32px)',
              maxHeight: 'calc(100vh - 80px)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              transition: 'opacity 200ms ease, transform 200ms cubic-bezier(0.16,1,0.3,1)',
              opacity: animating ? 1 : 0,
              transform: animating ? 'scale(1) translateY(0)' : 'scale(0.96) translateY(8px)',
            }}
          >
            {content}
          </div>
        </div>
      )}
    </ModalContext.Provider>
  )
}
