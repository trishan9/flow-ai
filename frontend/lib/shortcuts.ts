// Central, verified list of keyboard shortcuts, shared by the Topbar shortcuts
// modal and the Help page so the two never drift apart. Each shortcut lists its
// keys as separate tokens, so the UI renders one <kbd> chip per key - and shows
// plain "Ctrl"/"Shift"/"Enter" on Windows/Linux instead of the Mac ⌘/⇧/⏎ glyphs
// (which render as tofu boxes on non-Mac systems).

export type Shortcut = { keys: string[]; label: string }
export type ShortcutGroup = { title: string; items: Shortcut[] }

/** True on macOS / iOS, where the primary modifier is ⌘ rather than Ctrl. */
export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '')
}

/** Should a global single-key shortcut (like "?") be ignored because the user
 *  is typing into a field or editor? */
export function isTypingTarget(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null
  if (!node) return false
  const tag = node.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable
}

/**
 * Verified, working shortcuts grouped by context. Every entry below maps to a real
 * handler in the app:
 *  - ⌘/Ctrl+K  → command palette          (Topbar)
 *  - ⌘/Ctrl+B  → toggle the sidebar        (AppShell)
 *  - ?         → this shortcuts help        (Topbar)
 *  - Esc       → close any dialog/menu      (modal-context + overlays)
 *  - ⌘/Ctrl+↵  → save/create in modals      (New task, comments, AI prompts)
 *  - /         → insert a block             (Docs)
 *  - ↵ / ⇧+↵   → send / new line            (Chat composer)
 */
export function shortcutGroups(mac = isMac()): ShortcutGroup[] {
  const mod = mac ? '⌘' : 'Ctrl'
  const enter = mac ? '⏎' : 'Enter'
  const shift = mac ? '⇧' : 'Shift'
  return [
    {
      title: 'General',
      items: [
        { keys: [mod, 'K'], label: 'Open the command palette / search' },
        { keys: [mod, 'B'], label: 'Show or hide the sidebar' },
        { keys: ['?'], label: 'Open this keyboard-shortcuts help' },
        { keys: ['Esc'], label: 'Close any dialog or menu' },
      ],
    },
    {
      title: 'Create & save',
      items: [
        { keys: [mod, enter], label: 'Save or create (task, comment, or AI prompt)' },
      ],
    },
    {
      title: 'Writing & chat',
      items: [
        { keys: ['/'], label: 'Insert a block (in Docs)' },
        { keys: [enter], label: 'Send a message (in Chat)' },
        { keys: [shift, enter], label: 'New line without sending' },
      ],
    },
  ]
}
