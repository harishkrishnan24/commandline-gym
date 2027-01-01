import type { Machine } from '../sim/machine.ts'
import type { Goal } from './types.ts'

/** "sche|dule" -> row/col of the d in the only "schedule"; null when the text is missing or ambiguous. */
export function locate(lines: string[], mark: string): { row: number; col: number } | null {
  const at = Math.max(0, mark.indexOf('|')), text = mark.replace('|', '')
  let found: { row: number; col: number } | null = null
  for (let row = 0; row < lines.length; row++)
    for (let i = lines[row].indexOf(text); i >= 0; i = lines[row].indexOf(text, i + 1)) {
      if (found) return null
      found = { row, col: i + at }
    }
  return found
}
export function cursorTarget(g: Goal, lines: string[]) {
  if (!g.cursor) return null
  return typeof g.cursor === 'string' ? locate(lines, g.cursor) : { row: g.cursor[0] - 1, col: g.cursor[1] - 1 }
}

export type Unmet = 'esc' | 'write' | null
/** ran = a command line finished since this step began. */
export function check(g: Goal, m: Machine, ran: boolean): boolean {
  const v = m.vim, fs = m.fs, home = fs.home
  if (g.app && m.front !== g.app) return false
  if (g.mode && v?.mode !== g.mode) return false
  if (g.message && !new RegExp(g.message).test([v?.message?.text, ...(v?.more ?? []).map(x => x.text)].join('\n'))) return false
  if (g.open && v?.path !== fs.resolve(home, g.open)) return false
  if (g.cursor || g.text !== undefined || g.buffer) {
    if (!v || v.mode !== 'n' || v.busy) return false
    if (g.cursor) { const t = cursorTarget(g, v.lines); if (!t || t.row !== v.cursor.row || t.col !== v.cursor.col) return false }
    if (g.text !== undefined && v.lines.join('\n') !== g.text.replace(/\n$/, '')) return false
    if (g.buffer && !new RegExp(g.buffer, 'm').test(v.lines.join('\n'))) return false
  }
  if (g.cwd && m.shell.cwd !== fs.resolve(home, g.cwd)) return false
  const last = m.shell.last
  if (g.ran || g.out || g.code !== undefined) {
    if (!ran || !last) return false
    if (g.ran && !new RegExp(g.ran).test(last.line.trim())) return false
    if (last.code !== (g.code ?? 0)) return false
    if (g.out && !new RegExp(g.out, 'm').test(last.out)) return false
  }
  for (const [p, want] of Object.entries(g.files ?? {})) {
    const n = fs.get(fs.resolve(home, p)), dir = p.endsWith('/')
    if (want === false) { if (n) return false; continue }
    if (!n || dir !== (n.type === 'd')) return false
    if (want === true) continue
    const norm = (s: string) => s.replace(/\n$/, '')
    if (typeof want === 'string' ? norm(n.text) !== norm(want) : !new RegExp(want.matches, 'm').test(n.text)) return false
  }
  return true
}
/** The step is right except for one last habit, which deserves its own nudge. */
export function almost(g: Goal, m: Machine): Unmet {
  const v = m.vim
  if (!v) return null
  if (v.mode === 'i' && (g.text !== undefined ? v.lines.join('\n') === g.text.replace(/\n$/, '') : g.buffer && new RegExp(g.buffer, 'm').test(v.lines.join('\n')))) return 'esc'
  if (v.mode === 'n' && v.modified && g.files?.[v.path.replace(m.fs.home + '/', '')]) return 'write'
  return null
}
