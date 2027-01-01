/** Every simulated program draws to a grid of cells, exactly like a real terminal. */
export interface Cell { c: string; s: string }
export interface Cursor { x: number; y: number; shape: 'block' | 'bar' | 'under' }
export class Screen {
  cells: Cell[][]
  cursor: Cursor | null = null
  cols: number
  rows: number
  constructor(cols: number, rows: number) {
    this.cols = cols; this.rows = rows
    this.cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ c: ' ', s: '' })))
  }
  put(x: number, y: number, text: string, s = '') {
    const row = this.cells[y]
    if (!row) return
    for (const c of text) { if (x >= 0 && x < this.cols) row[x] = { c, s }; x++ }
  }
  style(x: number, y: number, n: number, s: string) {
    for (let i = x; i < x + n; i++) { const c = this.cells[y]?.[i]; if (c) c.s = c.s ? c.s + ' ' + s : s }
  }
  fill(x: number, y: number, w: number, h: number, s = '', ch = ' ') {
    for (let j = y; j < y + h; j++) this.put(x, j, ch.repeat(w), s)
  }
  blit(o: Screen, x: number, y: number) {
    o.cells.forEach((r, j) => r.forEach((c, i) => { if (this.cells[y + j]?.[x + i]) this.cells[y + j][x + i] = c }))
  }
  text() { return this.cells.map(r => r.map(c => c.c).join('').trimEnd()).join('\n') }
}

export interface App {
  readonly title: string
  feed(key: string): void
  render(cols: number, rows: number): Screen
  /** Set once the program has exited. */
  done: boolean
}

export type Ev =
  | { t: 'move'; kind: string }
  | { t: 'yank'; row: number; s: [number, number]; e: [number, number]; line: boolean }
  | { t: 'delete'; text: string; row: number; col: number }
  | { t: 'put' } | { t: 'undo' } | { t: 'insert' } | { t: 'write'; name: string }
  | { t: 'mode'; mode: string } | { t: 'fail'; why: string } | { t: 'command'; toks: Tok[]; ok: boolean }
  | { t: 'run'; cmd: string; code: number; out: string } | { t: 'pane' } | { t: 'prefix' }
export type TokKind = 'count' | 'register' | 'operator' | 'motion' | 'object' | 'action' | 'mode' | 'char' | 'ex' | 'search' | 'shell' | 'tmux'
export interface Tok { k: string; kind: TokKind }
export type Emit = (e: Ev) => void
