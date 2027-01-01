/** Turning a grid of cells into something cheap to draw, and finding things in it again. No DOM here. */
import type { App, Cell, Screen } from '../../sim/screen.ts'

/** Arms of a box-drawing character, drawn with CSS so tmux borders join up at any line height. */
const ARMS: Record<string, string> = {
  '│': 'ud', '─': 'lr', '┼': 'udlr', '├': 'udr', '┤': 'udl', '┬': 'dlr', '┴': 'ulr',
  '┌': 'dr', '┐': 'dl', '└': 'ur', '┘': 'ul', '╭': 'dr', '╮': 'dl', '╰': 'ur', '╯': 'ul',
}
export interface Run { text: string; s: string; /** box-drawing arms, if this is such a cell */ arms?: string; /** needs a fixed one-cell box */ solo?: boolean }

/** Merge neighbouring cells with the same style. Characters a font may draw at another width get a box of their own. */
export function toRuns(cells: Cell[]): Run[] {
  const out: Run[] = []
  for (const { c, s } of cells) {
    const arms = ARMS[c]
    const solo = !arms && (c < ' ' || c > '~') && c !== '\u00a0'
    const last = out[out.length - 1]
    if (arms || solo) out.push({ text: c, s, ...(arms ? { arms } : { solo }) })
    else if (last && last.s === s && !last.arms && !last.solo) last.text += c
    else out.push({ text: c, s })
  }
  const last = out[out.length - 1]
  if (last && !last.s) last.text = last.text.trimEnd()
  return out
}

/** Equal for two rows exactly when they look the same. */
export function rowSig(cells: Cell[]): string {
  let text = '', styles = '', prev: string | null = null
  cells.forEach((c, i) => {
    text += c.c
    if (c.s !== prev) { styles += `\u0001${i}\u0002${c.s}`; prev = c.s }
  })
  return text + styles
}

export const cls = (s: string) => s.split(' ').filter(Boolean).map(x => 't-' + x).join(' ')
export const rowText = (s: Screen | null, y: number) => s?.cells[y]?.map(c => c.c).join('') ?? ''

/** The part of a line that is new: [from, to), or null when both are equal. */
export function changed(a: string, b: string): [number, number] | null {
  if (a === b) return null
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  let j = 0
  const at = a.trimEnd(), bt = b.trimEnd()
  while (j < at.length - i && j < bt.length - i && at[at.length - 1 - j] === bt[bt.length - 1 - j]) j++
  return [i, Math.max(i, bt.length - j)]
}

/** Where `text` was on screen: the match closest to the guess. Rows weigh more than columns. */
export function locate(screen: Screen, text: string, guess: { x: number; y: number }): { x: number; y: number } | null {
  const first = text.split('\n')[0]
  if (!first) return guess
  let best: { x: number; y: number } | null = null, score = Infinity
  for (let y = 0; y < screen.rows; y++) {
    const row = rowText(screen, y)
    for (let x = row.indexOf(first); x >= 0; x = row.indexOf(first, x + 1)) {
      const d = Math.abs(y - guess.y) * 200 + Math.abs(x - guess.x)
      if (d < score) { score = d; best = { x, y } }
    }
  }
  return best
}

export interface Buffer { lines: string[]; cursor: { row: number; col: number }; mode?: string }
/** The editor inside an app, if one is running: the app itself, or whatever it has in front. */
export function bufferOf(app: App | null | undefined): Buffer | null {
  type Loose = Partial<Buffer> & { vim?: App | null; fg?: App | null }
  for (let a = app as Loose | null | undefined, n = 0; a && n < 4; n++) {
    if (Array.isArray(a.lines) && typeof a.cursor?.row === 'number') return a as Buffer
    a = (a.vim ?? a.fg) as Loose | null | undefined
  }
  return null
}

const MODES: Record<string, string> = { n: 'Normal mode', i: 'Insert mode', v: 'Visual mode', V: 'Visual line mode', '^V': 'Visual block mode', R: 'Replace mode', c: 'Command line' }
export const modeName = (m: string) => MODES[m] ?? m
