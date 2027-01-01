/** The scrolling part of a terminal: styled lines, wrapping and scrollback. */
import { Screen } from '../screen.ts'
import type { Cell } from '../screen.ts'

const MAX = 3000
const SGR: Record<string, string> = { 1: 'bold', 2: 'dim', 7: 'rev', 31: 'err', 32: 'ok', 33: 'warn', 34: 'dir', 35: 'link', 36: 'fn', 91: 'err', 92: 'ok', 93: 'warn', 94: 'dir', 95: 'link', 96: 'fn' }

/** Writes text into lines the way a terminal does: tabs, \r, \b and colour codes. */
export class Writer {
  lines: Cell[][] = [[]]
  x = 0
  private sgr = new Set<string>()
  write(text: string, style = '') {
    for (let i = 0; i < text.length; i++) {
      const c = text[i], line = this.lines[this.lines.length - 1]
      if (c === '\n') { this.lines.push([]); this.x = 0; continue }
      if (c === '\r') { this.x = 0; continue }
      if (c === '\b') { this.x = Math.max(0, this.x - 1); continue }
      if (c === '\x1b') {
        const m = /^\x1b\[([\d;]*)([A-Za-z])/.exec(text.slice(i, i + 24))
        if (m) { if (m[2] === 'm') this.colour(m[1]); i += m[0].length - 1 }
        continue
      }
      const s = [style, ...this.sgr].filter(Boolean).join(' ')
      if (c === '\t') { do this.put(line, ' ', s); while (this.x % 8); continue }
      if (c < ' ' || c === '\x7f') continue
      const ch = String.fromCodePoint(text.codePointAt(i)!)
      i += ch.length - 1
      this.put(line, ch, s)
    }
  }
  private put(line: Cell[], c: string, s: string) {
    while (line.length < this.x) line.push({ c: ' ', s: '' })
    line[this.x++] = { c, s }
  }
  private colour(codes: string) {
    for (const n of codes.split(';')) {
      if (n === '' || Number(n) === 0) this.sgr.clear()
      else if (n === '39') for (const s of ['err', 'ok', 'warn', 'dir', 'link', 'fn']) this.sgr.delete(s)
      else if (SGR[Number(n)]) this.sgr.add(SGR[Number(n)])
    }
  }
}

export class Term extends Writer {
  /** First line that is on the cleared screen; older lines are reached with PageUp. */
  private top = 0
  /** Rows scrolled back from the bottom. */
  private back = 0
  private page = 23

  override write(text: string, style = '') {
    super.write(text, style)
    const extra = this.lines.length - MAX
    if (extra > 0) { this.lines.splice(0, extra); this.top = Math.max(0, this.top - extra) }
  }
  /** Starts a new line unless already at the start of one. */
  freshLine() { if (this.lines[this.lines.length - 1].length) this.write('\n') }
  clear() { this.top = this.lines.length - 1 }
  scroll(pages: number) { this.back = Math.max(0, this.back + pages * Math.max(1, this.page - 1)) }
  toBottom() { this.back = 0 }

  /** Draws the lines plus the one being edited. `cursor` counts cells from the start of `live`. */
  render(cols: number, rows: number, live: { lines: Cell[][]; x: number; y: number } | null): Screen {
    this.page = rows
    const out: Cell[][] = []
    const wrap = (l: Cell[]) => { for (let i = 0; i === 0 || i < l.length; i += cols) out.push(l.slice(i, i + cols)) }
    const last = this.lines.length - 1, first = this.back > 0 ? 0 : this.top
    let base = 0
    for (let i = first; i < last; i++) { if (i === this.top) base = out.length; wrap(this.lines[i]) }
    if (this.top >= last) base = out.length
    const open = this.lines[last], lines = live ? [[...open, ...(live.lines[0] ?? [])], ...live.lines.slice(1)] : [open]
    const cy = live?.y ?? 0, cx = live ? live.x + (live.y === 0 ? open.length : 0) : this.x
    let row = 0, col = 0
    lines.forEach((l, i) => {
      const at = out.length
      wrap(l)
      if (i !== cy) return
      row = at + Math.floor(cx / cols); col = cx % cols
      while (out.length <= row) out.push([])
    })
    let start = Math.max(base, out.length - rows)
    // The line with the cursor is always visible, even when the line being typed is taller than the screen.
    start = Math.min(start, row)
    if (this.back > 0) { this.back = Math.min(this.back, start); start -= this.back }
    const sc = new Screen(cols, rows)
    for (let y = 0; y < rows; y++) (out[start + y] ?? []).forEach((c, x) => { sc.cells[y][x] = { ...c } })
    if (row - start < rows) sc.cursor = { x: col, y: row - start, shape: 'block' }
    return sc
  }
  text() { return this.lines.map(l => l.map(c => c.c).join('').trimEnd()).join('\n') }
}
