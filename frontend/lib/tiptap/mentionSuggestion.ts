// A dependency-free @-mention suggestion for the chat composer. Renders a
// positioned dropdown of workspace members (+ @everyone), with keyboard nav.

import type { SuggestionOptions } from '@tiptap/suggestion'

export interface MentionItem {
  id: string
  label: string
  sub?: string  // e.g. email or "Notify the whole channel"
  everyone?: boolean
  ai?: boolean   // @FlowAI - mentioning it makes the assistant reply in-channel
  role?: boolean
  roleColor?: string
}

const AV = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6']
function avColor(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = s.charCodeAt(i) + ((h << 5) - h); return AV[Math.abs(h) % AV.length] }

export function makeMentionSuggestion(
  getItems: () => MentionItem[],
  onOpenChange?: (open: boolean) => void,
): Omit<SuggestionOptions, 'editor'> {
  return {
    char: '@',
    items: ({ query }: { query: string }) => {
      const q = query.toLowerCase()
      return getItems().filter(i => !q || i.label.toLowerCase().includes(q) || (i.sub ?? '').toLowerCase().includes(q)).slice(0, 8)
    },
    render: () => {
      let el: HTMLDivElement | null = null
      let items: MentionItem[] = []
      let active = 0
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let command: (item: MentionItem) => void = () => {}

      // Row elements are kept so hovering can re-style them in place. Rebuilding
      // the list on hover would destroy the node under the cursor before its
      // mousedown could fire (and re-trigger mouseenter in a loop), which is why
      // clicking a suggestion used to do nothing.
      let rows: HTMLButtonElement[] = []

      const rowBg = (i: number) => (i === active ? '#ecfdf3' : 'transparent')

      const highlight = () => {
        rows.forEach((r, i) => { r.style.background = rowBg(i) })
      }

      const paint = () => {
        if (!el) return
        el.innerHTML = ''
        rows = []
        if (items.length === 0) {
          const empty = document.createElement('div')
          empty.textContent = 'No matches'
          empty.style.cssText = 'padding:8px 12px;font-size:12.5px;color:#99a39d'
          el.appendChild(empty)
          return
        }
        items.forEach((it, i) => {
          const row = document.createElement('button')
          row.type = 'button'
          row.style.cssText = `display:flex;align-items:center;gap:9px;width:100%;padding:6px 10px;border:0;text-align:left;cursor:pointer;background:${rowBg(i)};border-radius:7px;`
          const av = document.createElement('span')
          if (it.role) {
            av.textContent = '@'
            av.style.cssText = `width:24px;height:24px;border-radius:6px;background:${it.roleColor || '#6a7570'};color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0`
          } else if (it.ai) {
            av.textContent = '✦'
            av.style.cssText = 'width:24px;height:24px;border-radius:50%;background:linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0'
          } else if (it.everyone) {
            av.textContent = '@'
            av.style.cssText = 'width:24px;height:24px;border-radius:50%;background:#15803d;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0'
          } else {
            av.textContent = it.label.split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase()
            av.style.cssText = `width:24px;height:24px;border-radius:50%;background:${avColor(it.label)};color:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;flex-shrink:0`
          }
          const meta = document.createElement('span')
          meta.style.cssText = 'display:flex;flex-direction:column;min-width:0'
          const name = document.createElement('span')
          name.textContent = it.label
          name.style.cssText = 'font-size:13px;font-weight:500;color:#0b1410;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
          meta.appendChild(name)
          if (it.sub) {
            const sub = document.createElement('span')
            sub.textContent = it.sub
            sub.style.cssText = 'font-size:11px;color:#99a39d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
            meta.appendChild(sub)
          }
          row.appendChild(av)
          row.appendChild(meta)
          // mousedown (not click) so the editor keeps focus; preventDefault stops
          // the caret from moving before the mention is inserted.
          row.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); command(it) })
          row.addEventListener('mouseenter', () => { active = i; highlight() })
          rows.push(row)
          el!.appendChild(row)
        })
      }

      const position = (rect: DOMRect | null) => {
        if (!el || !rect) return
        // The composer sits at the bottom of the chat, so a dropdown that always
        // opens downward would render past the viewport fold and look "hidden".
        // Flip above the caret when there isn't room below, and clamp horizontally.
        const menuH = Math.min(el.scrollHeight || 280, 280)
        const menuW = el.offsetWidth || 220
        const margin = 8
        const spaceBelow = window.innerHeight - rect.bottom
        const openUp = spaceBelow < menuH + 12 && rect.top > spaceBelow
        el.style.top = openUp
          ? `${Math.max(margin, rect.top - menuH - 6)}px`
          : `${rect.bottom + 6}px`
        const left = Math.min(rect.left, window.innerWidth - menuW - margin)
        el.style.left = `${Math.max(margin, left)}px`
      }

      return {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onStart: (props: any) => {
          items = props.items; active = 0; command = (it: MentionItem) => props.command({ id: it.id, label: it.label })
          el = document.createElement('div')
          el.style.cssText = 'position:fixed;z-index:9999;min-width:220px;background:#fff;border:1px solid #e1e8e4;border-radius:10px;box-shadow:0 12px 40px rgba(11,20,16,0.14);padding:5px;max-height:280px;overflow-y:auto'
          document.body.appendChild(el)
          onOpenChange?.(true)
          paint()
          position(props.clientRect?.())
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onUpdate: (props: any) => {
          items = props.items; active = 0; command = (it: MentionItem) => props.command({ id: it.id, label: it.label })
          paint(); position(props.clientRect?.())
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onKeyDown: (props: any) => {
          if (props.event.key === 'ArrowDown') { active = (active + 1) % Math.max(items.length, 1); highlight(); return true }
          if (props.event.key === 'ArrowUp') { active = (active - 1 + items.length) % Math.max(items.length, 1); highlight(); return true }
          if (props.event.key === 'Enter' || props.event.key === 'Tab') { if (items[active]) command(items[active]); return true }
          if (props.event.key === 'Escape') { el?.remove(); el = null; onOpenChange?.(false); return true }
          return false
        },
        onExit: () => { el?.remove(); el = null; onOpenChange?.(false) },
      }
    },
  }
}
