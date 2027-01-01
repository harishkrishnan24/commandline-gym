/** From browser events to key names, and from screen changes to words for a screen reader. No DOM here. */
import { domKey, normKey, textKeys } from '../../sim/keys.ts'
import type { Ev } from '../../sim/screen.ts'
import { modeName } from './rows.ts'

export interface KeyLike { key: string; code?: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey?: boolean; getModifierState?: (k: string) => boolean }

/** domKey, minus the combinations that belong to the browser or to people leaving the terminal. */
export function termKey(e: KeyLike, mac: boolean): string | null {
  if (e.metaKey) return null
  if (e.key === 'Tab' && e.shiftKey) return null
  // AltGr reports Ctrl and Alt together while typing plain characters such as { or @.
  if (e.key.length === 1 && (e.getModifierState?.('AltGraph') || (e.ctrlKey && e.altKey && !mac))) return e.key
  if (e.ctrlKey && !e.altKey) {
    if (/^[-+=0]$/.test(e.key)) return null // zoom
    if (e.shiftKey && /^[a-z]$/i.test(e.key)) return null // copy, paste, developer tools
  }
  return domKey(e, mac)
}

/** The on-screen Ctrl key applies to the next character only. */
export const withCtrl = (k: string): string => (k.length === 1 ? normKey('C-' + (k === ' ' ? 'Space' : k)) || k : k)

/** Keys that turn the old content of the hidden text field into the new one. */
export function diffInput(prev: string, next: string): string[] {
  const a = [...prev], b = [...next]
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return [...a.slice(i).map(() => '<BS>'), ...textKeys(b.slice(i).join('').replaceAll('\u200b', ''))]
}

/** Pasted text as keys, with line endings tidied and a sane upper bound. */
export const pasteKeys = (s: string, max = 4000) => textKeys(s.replace(/\r\n?/g, '\n').slice(0, max))

export interface Snap { line: string; x: number; y: number; text: boolean }
const short = (s: string, n = 400) => (s.length > n ? s.slice(0, n) + ', and more' : s)
const spoken = (c: string) => (c === ' ' || c === '' ? 'space' : c)

/** What a screen reader should say after a key. Short, and only what changed. */
export function announce(prev: Snap | null, next: Snap | null, evs: Ev[]): string {
  const out: string[] = []
  let quiet = false
  for (const e of evs) {
    if (e.t === 'mode') out.push(modeName(e.mode))
    else if (e.t === 'delete') out.push(`Deleted ${short(e.text.trim() || 'space', 120)}`)
    else if (e.t === 'yank') out.push('Copied')
    else if (e.t === 'put') out.push('Pasted')
    else if (e.t === 'undo') out.push('Undone')
    else if (e.t === 'write') out.push(`Saved ${e.name}`)
    else if (e.t === 'fail') out.push(e.why)
    else if (e.t === 'run') {
      const text = e.out.trim()
      out.push(text ? short(text) : e.code ? '' : 'Done, no output')
      if (e.code) out.push(`Exit code ${e.code}`)
      quiet = true
    }
  }
  if (next && !quiet) {
    const edited = !!prev && prev.line !== next.line
    if (!prev || prev.y !== next.y || (edited && !next.text)) out.push(next.line.trim() || 'Blank line')
    else if (edited) {
      const grew = next.line.length - prev.line.length
      if (grew === 1) out.push(spoken(next.line[prev.x] ?? ''))
      else if (grew === -1) out.push(`${spoken(prev.line[next.x] ?? '')} deleted`)
    } else if (prev.x !== next.x) {
      const jump = Math.abs(next.x - prev.x) > 1
      out.push(jump ? (/^\S+/.exec(next.line.slice(next.x))?.[0] ?? 'space') : spoken(next.line[next.x] ?? ''))
    }
  }
  return out.filter(Boolean).join('. ')
}
