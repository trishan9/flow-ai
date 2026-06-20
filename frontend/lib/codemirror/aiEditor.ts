// CodeMirror extensions that turn the editor into an AI code editor:
//  1. Inline completion (ghost text) - debounced AI continuation at the cursor,
//     rendered dimmed after the caret; Tab accepts, Esc dismisses.
//  2. Cmd/Ctrl+K - surfaces the current selection to React so it can open an
//     inline "edit with AI" prompt.

import { StateEffect, StateField, Prec } from '@codemirror/state'
import {
  Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate,
  WidgetType, keymap,
} from '@codemirror/view'

// ── Ghost-text state ──
const setGhost = StateEffect.define<{ text: string; from: number } | null>()

const ghostField = StateField.define<{ text: string; from: number } | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setGhost)) return e.value
    // Any edit or cursor move invalidates a pending suggestion.
    if (tr.docChanged || tr.selection) return null
    return value
  },
})

class GhostWidget extends WidgetType {
  constructor(readonly text: string) { super() }
  eq(other: GhostWidget) { return other.text === this.text }
  toDOM() {
    const wrap = document.createElement('span')
    wrap.className = 'cm-ghost-text'
    // Preserve newlines in multi-line suggestions.
    this.text.split('\n').forEach((line, i) => {
      if (i > 0) wrap.appendChild(document.createElement('br'))
      wrap.appendChild(document.createTextNode(line))
    })
    return wrap
  }
}

const ghostDecorations = EditorView.decorations.compute([ghostField], (state): DecorationSet => {
  const s = state.field(ghostField)
  if (!s || !s.text) return Decoration.none
  return Decoration.set([
    Decoration.widget({ widget: new GhostWidget(s.text), side: 1 }).range(s.from),
  ])
})

const ghostTheme = EditorView.baseTheme({
  '.cm-ghost-text': { opacity: '0.42', color: '#8b949e' },
})

export function hasGhost(view: EditorView): boolean {
  return !!view.state.field(ghostField, false)?.text
}

type Fetcher = (prefix: string, suffix: string, signal: AbortSignal) => Promise<string>

function completionPlugin(fetch: Fetcher, enabled: () => boolean) {
  return ViewPlugin.fromClass(
    class {
      timer: ReturnType<typeof setTimeout> | null = null
      controller: AbortController | null = null
      constructor(readonly view: EditorView) {}
      update(u: ViewUpdate) {
        if (!u.docChanged) return
        if (this.timer) clearTimeout(this.timer)
        this.controller?.abort()
        this.timer = setTimeout(() => this.request(), 550)
      }
      async request() {
        if (!enabled()) return
        const view = this.view
        const pos = view.state.selection.main.head
        if (view.state.selection.main.from !== view.state.selection.main.to) return // don't complete a selection
        const prefix = view.state.sliceDoc(Math.max(0, pos - 4000), pos)
        const suffix = view.state.sliceDoc(pos, Math.min(view.state.doc.length, pos + 1000))
        if (!prefix.trim()) return
        this.controller = new AbortController()
        let text = ''
        try { text = await fetch(prefix, suffix, this.controller.signal) } catch { return }
        text = text.replace(/\s+$/, '')
        // Cursor moved or doc changed while we waited → drop it.
        if (!text || view.state.selection.main.head !== pos) return
        view.dispatch({ effects: setGhost.of({ text, from: pos }) })
      }
      destroy() { if (this.timer) clearTimeout(this.timer); this.controller?.abort() }
    },
  )
}

const acceptKeymap = Prec.highest(
  keymap.of([
    {
      key: 'Tab',
      run(view) {
        const s = view.state.field(ghostField, false)
        if (!s || !s.text) return false
        view.dispatch({
          changes: { from: s.from, insert: s.text },
          selection: { anchor: s.from + s.text.length },
          effects: setGhost.of(null),
        })
        return true
      },
    },
    {
      key: 'Escape',
      run(view) {
        if (view.state.field(ghostField, false)?.text) {
          view.dispatch({ effects: setGhost.of(null) })
          return true
        }
        return false
      },
    },
  ]),
)

/** Cmd/Ctrl+K → hand the current selection (or current line) to React. */
function cmdKKeymap(onCmdK: (sel: { from: number; to: number; text: string }) => void) {
  return keymap.of([
    {
      key: 'Mod-k',
      preventDefault: true,
      run(view) {
        const r = view.state.selection.main
        let { from, to } = r
        if (from === to) {
          const line = view.state.doc.lineAt(from) // no selection → use the current line
          from = line.from; to = line.to
        }
        onCmdK({ from, to, text: view.state.sliceDoc(from, to) })
        return true
      },
    },
  ])
}

/** Apply an AI edit to a range and select the result (undoable with Ctrl+Z). */
export function applyEdit(view: EditorView, from: number, to: number, code: string) {
  view.dispatch({
    changes: { from, to, insert: code },
    selection: { anchor: from, head: from + code.length },
  })
  view.focus()
}

export function aiEditorExtensions(opts: {
  fetchCompletion: Fetcher
  completionEnabled: () => boolean
  onCmdK: (sel: { from: number; to: number; text: string }) => void
}) {
  return [
    ghostField,
    ghostDecorations,
    ghostTheme,
    completionPlugin(opts.fetchCompletion, opts.completionEnabled),
    acceptKeymap,
    cmdKKeymap(opts.onCmdK),
  ]
}
