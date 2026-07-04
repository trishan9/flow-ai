'use client'

// Ported from the FlowAI design reference (FlowAI/src/app/components/overlays.tsx).
// Provides the toast + modal context, plus the self-contained Dropdown/MenuItem primitives.

import React from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { Icon } from './primitives'
import {
  DropdownMenu as DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'

interface ToastOpts {
  id?: number
  kind?: 'success' | 'info' | 'warning' | 'danger' | 'ai'
  title: string
  msg?: string
  duration?: number
  leaving?: boolean
  action?: { label: string; onClick?: () => void }
}

interface ToastCtx { push: (opts: Omit<ToastOpts, 'id'>) => number; dismiss: (id: number) => void }
interface ModalCtx { open: (node: React.ReactNode) => void; close: () => void }

export const ToastContext = React.createContext<ToastCtx>({ push: () => 0, dismiss: () => {} })
export const ModalContext = React.createContext<ModalCtx>({ open: () => {}, close: () => {} })

export const useToast = () => React.useContext(ToastContext)
export const useModal = () => React.useContext(ModalContext)

const ToastIcon = ({ kind }: { kind?: string }) => {
  const map: Record<string, string> = { success: 'check', info: 'alert', warning: 'alert', danger: 'alert', ai: 'sparkles' }
  return <Icon name={map[kind || ''] || 'alert'} size={12} stroke={2.4} />
}

const Toast = ({ t, onClose }: { t: ToastOpts & { id: number }; onClose: () => void }) => (
  <div className={`toast toast-${t.kind || 'info'} ${t.leaving ? 'leaving' : ''}`} role="status">
    <div className="icon-cell"><ToastIcon kind={t.kind} /></div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="toast-title">{t.title}</div>
      {t.msg && <div className="toast-msg">{t.msg}</div>}
      {t.action && (
        <button onClick={() => { t.action!.onClick?.(); onClose() }}
          style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>
          {t.action.label}
        </button>
      )}
    </div>
    <button className="toast-close" onClick={onClose} aria-label="Dismiss">
      <Icon name="x" size={12} />
    </button>
  </div>
)

export const OverlaysProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = React.useState<(ToastOpts & { id: number })[]>([])
  const [modal, setModal] = React.useState<React.ReactNode>(null)
  // `modalOpen` drives base-ui; `modal` holds the node and is cleared only
  // after the close transition completes (see `close`).
  const [modalOpen, setModalOpen] = React.useState(false)
  // Mirrors modalOpen for the close-completion race below.
  const modalOpenRef = React.useRef(false)
  const idRef = React.useRef(0)

  const dismiss = React.useCallback((id: number) => {
    setToasts(ts => ts.map(t => t.id === id ? { ...t, leaving: true } : t))
    setTimeout(() => setToasts(ts => ts.filter(t => t.id !== id)), 160)
  }, [])

  const push = React.useCallback((opts: Omit<ToastOpts, 'id'>) => {
    const id = ++idRef.current
    const t = { id, kind: 'info' as const, duration: 3800, ...opts }
    setToasts(ts => [...ts, t])
    if (t.duration) setTimeout(() => dismiss(id), t.duration)
    return id
  }, [dismiss])

  // Modals open programmatically (no <Dialog.Trigger>), so base-ui has nothing
  // to hand focus back to on close - it would land on <body>. Remember whatever
  // was focused when the modal opened and restore that instead.
  const openerRef = React.useRef<HTMLElement | null>(null)
  const open = React.useCallback((node: React.ReactNode) => {
    const active = document.activeElement
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null
    setModal(node)
    modalOpenRef.current = true
    setModalOpen(true)
  }, [])
  // Closing only flips `open` - the node stays mounted until base-ui reports the
  // close animation finished (onOpenChangeComplete). Dropping the node here
  // instead would unmount Dialog.Popup mid-close, and because the Popup owns
  // base-ui's scroll-lock / pointer-events / inert cleanup, that cleanup would
  // never run and the whole page became unclickable until a reload.
  const close = React.useCallback(() => { modalOpenRef.current = false; setModalOpen(false) }, [])
  // Safety net: base-ui locks the page (pointer-events / overflow / inert) while
  // a dialog is open and releases it on close. If that release is ever missed the
  // entire app becomes unclickable, so once nothing is open we assert the page is
  // interactive again. This is belt-and-braces - the real fix is keeping the
  // popup mounted through the close transition (see `close`).
  React.useEffect(() => {
    if (modalOpen) return
    const t = setTimeout(() => {
      const b = document.body
      if (b.style.pointerEvents === 'none') b.style.pointerEvents = ''
      if (b.style.overflow === 'hidden') b.style.overflow = ''
      b.removeAttribute('aria-hidden')
    }, 350)  // after the close animation
    return () => clearTimeout(t)
  }, [modalOpen])

  // The opener may have unmounted (e.g. a menu item) - only restore live nodes.
  const finalFocus = React.useCallback(
    () => (openerRef.current?.isConnected ? openerRef.current : undefined),
    [],
  )

  // The caller supplies the visual chrome (`<div className="modal">…`). We render
  // it AS the base-ui popup so FlowAI's styling is preserved while base-ui owns
  // the behaviour: focus trap + restore, scroll lock, Escape/outside dismissal,
  // ARIA wiring and open/close animations. Rendered in place (not portaled) so
  // the `.flowai-scope` design tokens and `.modal` styles still apply.
  const modalEl = React.isValidElement(modal)
    ? (modal as React.ReactElement)
    : modal != null ? <div className="modal">{modal}</div> : null

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      <ModalContext.Provider value={{ open, close }}>
        {children}
        <div className="toast-stack" aria-live="polite">
          {toasts.map(t => <Toast key={t.id} t={t} onClose={() => dismiss(t.id)} />)}
        </div>
        <DialogPrimitive.Root
          open={modalOpen}
          onOpenChange={(o) => { if (!o) close() }}
          onOpenChangeComplete={(o) => {
            // Guard the race where a new modal opened while this one was still
            // closing - clearing then would blank the incoming modal.
            if (!o && !modalOpenRef.current) { setModal(null); openerRef.current = null }
          }}
        >
          <DialogPrimitive.Portal>
            {/* base-ui portals to <body>, which escapes `.flowai-scope` - re-apply
                the scope here so the design tokens and `.modal` styles still hit. */}
            <div className="flowai-scope flowai-overlay-root">
              <DialogPrimitive.Backdrop className="modal-backdrop" />
              {modalEl && (
                // The popup is a positioned wrapper; the caller's `.modal` child
                // supplies the visual chrome (base-ui's `render` replaces
                // className rather than merging, so wrap instead of composing).
                <DialogPrimitive.Popup className="modal-popup" finalFocus={finalFocus}>{modalEl}</DialogPrimitive.Popup>
              )}
            </div>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </ModalContext.Provider>
    </ToastContext.Provider>
  )
}

export const ConfirmModal = ({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onConfirm }: {
  title: string; message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean; onConfirm?: () => void
}) => {
  const { close } = useModal()
  return (
    <div className="modal" style={{ width: 420 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: danger ? 'var(--danger-soft)' : 'var(--primary-soft)', color: danger ? 'var(--danger)' : 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={danger ? 'alert' : 'check'} size={18} />
        </div>
        <div>
          <h3 className="modal-title">{title}</h3>
          <div className="modal-sub">{message}</div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close}>{cancelLabel}</button>
        <button className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => { onConfirm?.(); close() }}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}

/**
 * Dropdown - the app's menu primitive, now backed by shadcn/base-ui's
 * DropdownMenu. The public API is unchanged (render-prop `trigger` + MenuItem
 * children) so all existing call sites work as-is, but every menu now gets
 * portal positioning (never clipped by scroll containers or table overflow),
 * collision-aware flipping, full ARIA + keyboard/typeahead navigation,
 * auto-close on select, and enter/exit animations.
 */
export const Dropdown = ({ trigger, children, align = 'right', width = 220, placement = 'down' }: {
  trigger: (props: { open: boolean; toggle: () => void; close: () => void }) => React.ReactNode
  children: React.ReactNode; align?: 'left' | 'right'; width?: number; placement?: 'up' | 'down'
}) => {
  const [open, setOpen] = React.useState(false)
  // The trigger element opens the menu via base-ui, so the legacy toggle/close
  // callbacks it receives are inert - `open` still reflects real state so
  // triggers that animate a chevron keep working.
  const node = trigger({ open, toggle: () => {}, close: () => {} })
  const el = React.isValidElement(node) ? node : <button type="button">{node}</button>

  return (
    <DropdownMenuRoot open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger render={el as React.ReactElement} />
      <DropdownMenuContent
        align={align === 'right' ? 'end' : 'start'}
        side={placement === 'up' ? 'top' : 'bottom'}
        sideOffset={6}
        className="flowai-menu"
        style={{ minWidth: width }}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenuRoot>
  )
}

export const MenuItem = ({ icon, label, onClick, danger, shortcut, kind }: {
  icon?: string; label: string; onClick?: () => void; danger?: boolean; shortcut?: string; kind?: string
}) => (
  <DropdownMenuItem variant={danger ? 'destructive' : 'default'} onClick={onClick} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
    {icon ? <Icon name={icon} size={14} className="ico shrink-0 opacity-70" /> : null}
    <span className="flex-1">{label}</span>
    {kind && <span className="badge badge-soft">{kind}</span>}
    {shortcut && <span className="kbd">{shortcut}</span>}
  </DropdownMenuItem>
)

// Hover/focus hint for icon-only controls. `children` is the trigger element
// (usually a .btn-icon button); base-ui merges the trigger handlers onto it so
// its own onClick/className are preserved. The popup portals out of
// .flowai-scope and renders dark-on-light via the root shadcn tokens.
export const Tip = ({ label, children, side = 'top', disabled }: {
  label: React.ReactNode
  children: React.ReactElement
  side?: 'top' | 'bottom' | 'left' | 'right'
  disabled?: boolean
}) => {
  if (disabled || !label) return children
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}
