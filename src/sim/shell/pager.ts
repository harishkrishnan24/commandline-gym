/** less, more and the viewer behind man: a full-screen reader. */
import { posixRegex } from '../regex.ts'
import { Screen } from '../screen.ts'
import type { App, Cell } from '../screen.ts'

/** A line of text with styles, so man pages can have bold headings. */
export type Styled = Cell[]
export const styled = (text: string, s = ''): Styled => [...text].map(c => ({ c, s }))
export interface PagerOptions {
  kind: 'less' | 'more' | 'man'
  /** Shown in the prompt: a file name, or "ls(1)" for man. */
  name?: string
  lines: Styled[]
  numbers?: boolean
  /** Cut long lines instead of wrapping them (less -S). */
  chop?: boolean
  icase?: boolean
  /** less +G starts at the end. */
  atEnd?: boolean
}
interface Row { cells: Styled; line: number; first: boolean }

const HELP = `
                   SUMMARY OF COMMANDS

      q               Leave this help, or quit the pager.

                           MOVING

  j  Enter  Down      Forward one line.
  k  Up               Backward one line.
  Space  f  PageDown  Forward one screen.
  b  PageUp           Backward one screen.
  d  Ctrl-D           Forward half a screen.
  u  Ctrl-U           Backward half a screen.
  g  Home             Go to the first line. A number first, as in 20g, goes to that line.
  G  End              Go to the last line.

                          SEARCHING

  /pattern            Search forward for the pattern.
  ?pattern            Search backward for the pattern.
  n                   Repeat the last search.
  N                   Repeat the last search in the other direction.
  ESC u               Turn the highlighting of matches off or on.

gym: this list is shorter than the real one
`.replace(/^\n/, '').split('\n').map(l => styled(l))

/** Tabs to spaces, control characters to ^X. */
export function printable(text: string): Styled {
  const out: Styled = []
  for (const c of text) {
    const n = c.codePointAt(0)!
    if (c === '\t') do out.push({ c: ' ', s: '' }); while (out.length % 8)
    else if (n < 32 || n === 127) out.push(...styled('^' + String.fromCharCode(n ^ 64), 'rev'))
    else out.push({ c, s: '' })
  }
  return out
}

export class Pager implements App {
  done = false
  readonly title: string
  private o: PagerOptions
  private lines: Styled[]
  private help = false
  private back: { top: number } = { top: 0 }
  /** First row on screen. */
  private top = 0
  private cols = 80
  private rows = 24
  private laid: { cols: number; lines: Styled[]; rows: Row[]; starts: number[] } | null = null
  private entry: { kind: '/' | '?'; text: string } | null = null
  private count = ''
  private esc = false
  private re: RegExp | null = null
  private dir: '/' | '?' = '/'
  private lit = true
  private message = ''
  /** The file name shows in the prompt until the first movement. */
  private fresh = true
  private ended = false

  constructor(o: PagerOptions) {
    this.o = o; this.lines = o.lines; this.title = o.kind === 'man' ? `man ${o.name}` : o.name ? `${o.kind} ${o.name}` : o.kind
    this.ended = !!o.atEnd
  }
  /** Called by the shell before the first key, so paging is right even without a render. */
  resize(cols: number, rows: number) {
    if (cols === this.cols && rows === this.rows) return
    const line = this.layout().rows[this.top]?.line ?? 0
    this.cols = cols; this.rows = rows
    this.top = this.layout().starts[line] ?? 0
  }
  private layout() {
    if (this.laid?.cols === this.cols && this.laid.lines === this.lines) return this.laid
    const rows: Row[] = [], starts: number[] = [], pad = this.o.numbers && !this.help ? 8 : 0, w = Math.max(1, this.cols - pad)
    this.lines.forEach((l, line) => {
      starts.push(rows.length)
      const num = pad ? styled(String(line + 1).padStart(7) + ' ', 'nr') : []
      for (let i = 0; i === 0 || (i < l.length && !this.o.chop); i += w) rows.push({ cells: [...(i ? styled(' '.repeat(pad)) : num), ...l.slice(i, i + w)], line, first: i === 0 })
    })
    return (this.laid = { cols: this.cols, lines: this.lines, rows, starts })
  }
  private get page() { return Math.max(1, this.rows - 1) }
  private get bottom() { return Math.max(0, this.layout().rows.length - this.page) }
  private get atEnd() { return this.top + this.page >= this.layout().rows.length }

  private move(by: number) {
    this.fresh = false
    if (by > 0) {
      if (this.atEnd) { if (this.o.kind === 'more') this.done = true; return }
      this.top = Math.min(this.top + by, this.bottom)
    } else this.top = Math.max(0, this.top + by)
  }
  private text(line: number) { return this.lines[line].map(c => c.c).join('') }
  private find(dir: '/' | '?', from: number): boolean {
    const step = dir === '/' ? 1 : -1
    for (let i = from; i >= 0 && i < this.lines.length; i += step) {
      this.re!.lastIndex = 0
      if (this.re!.test(this.text(i))) { this.top = this.layout().starts[i]; this.fresh = false; return true }
    }
    this.message = 'Pattern not found  (press RETURN)'
    return false
  }
  private search(dir: '/' | '?', again: boolean) {
    if (!this.re) { this.message = 'No previous regular expression  (press RETURN)'; return }
    this.lit = true
    const r = this.layout().rows[this.top], here = r?.line ?? 0
    this.find(dir, dir === '/' ? here + (again || (r && !r.first) ? 1 : 0) : here - (again || r?.first ? 1 : 0))
  }

  feed(key: string) {
    if (this.done) return
    if (this.message) { this.message = ''; if (key === '<CR>') return }
    if (this.entry) { this.type(key); return }
    if (this.esc) { this.esc = false; if (key === 'u') this.lit = !this.lit; return }
    if (/^\d$/.test(key)) { this.count += key; return }
    const n = this.count ? Number(this.count) : 0, half = Math.max(1, Math.floor(this.rows / 2))
    this.count = ''
    switch (key) {
      case 'q': case 'Q': case '<C-c>':
        if (key === '<C-c>' && this.o.kind !== 'more') return // less stays open on Ctrl-c
        if (this.help) { this.help = false; this.lines = this.o.lines; this.top = this.back.top } else this.done = true
        return
      case 'j': case '<CR>': case '<Down>': case 'e': case '<C-n>': case '<C-e>': this.move(n || 1); return
      case 'k': case '<Up>': case 'y': case '<C-p>': case '<C-y>': this.move(-(n || 1)); return
      case ' ': case 'f': case '<C-f>': case '<PageDown>': case '<C-v>': this.move(n || this.page); return
      case 'b': case '<C-b>': case '<PageUp>': case '<M-v>': this.move(-(n || this.page)); return
      case 'd': case '<C-d>': this.move(n || half); return
      case 'u': case '<C-u>': this.move(-(n || half)); return
      case 'g': case '<Home>': case '<': case 'G': case '<End>': case '>':
        this.fresh = false
        if (n) this.top = Math.min(this.layout().starts[Math.min(n, this.lines.length) - 1] ?? 0, this.bottom)
        else this.top = key === 'G' || key === '<End>' || key === '>' ? this.bottom : 0
        return
      case '/': case '?': this.entry = { kind: key, text: '' }; return
      case 'n': this.search(this.dir, true); return
      case 'N': this.search(this.dir === '/' ? '?' : '/', true); return
      case '<M-u>': this.lit = !this.lit; return
      case '<Esc>': this.esc = true; return
      case 'h': case 'H':
        if (!this.help) { this.back = { top: this.top }; this.help = true; this.lines = HELP; this.top = 0 }
        return
    }
  }
  private type(key: string) {
    const e = this.entry!
    if (key === '<CR>') {
      this.entry = null
      if (e.text) {
        try { this.re = posixRegex(e.text, true, 'g' + (this.o.icase || this.o.kind === 'man' ? (/[A-Z]/.test(e.text) ? '' : 'i') : '')) } catch (x) { this.message = `${(x as Error).message}  (press RETURN)`; return }
      }
      this.dir = e.kind
      this.search(e.kind, !e.text)
    } else if (key === '<Esc>' || key === '<C-c>' || key === '<C-g>') this.entry = null
    else if (key === '<BS>' || key === '<C-h>') { if (!e.text) this.entry = null; else e.text = [...e.text].slice(0, -1).join('') }
    else if (key === '<C-u>') e.text = ''
    else if (key === '<C-w>') e.text = e.text.replace(/\S+\s*$/, '')
    else if ([...key].length === 1) e.text += key
  }

  private prompt(): { text: string; s: string } {
    if (this.entry) return { text: this.entry.kind + this.entry.text, s: '' }
    if (this.message) return { text: this.message, s: 'rev' }
    if (this.esc) return { text: ' ESC', s: '' }
    if (this.count) return { text: ':' + this.count, s: '' }
    const rows = this.layout().rows, line = (rows[this.top]?.line ?? 0) + 1
    if (this.help) return { text: this.atEnd ? 'HELP -- END -- Press g to see it again, or q when done' : 'HELP -- Press RETURN for more, or q when done', s: 'rev' }
    if (this.o.kind === 'man') return { text: ` Manual page ${this.o.name} line ${line}${this.atEnd ? `/${this.lines.length} (END)` : ''} (press h for help or q to quit)`, s: 'rev' }
    if (this.o.kind === 'more') return { text: this.atEnd ? '(END)' : `--More--(${Math.floor(((this.top + this.page) / rows.length) * 100)}%)`, s: 'rev' }
    if (this.atEnd) return { text: this.fresh && this.o.name ? `${this.o.name} (END)` : '(END)', s: 'rev' }
    return this.fresh && this.o.name ? { text: this.o.name, s: 'rev' } : { text: ':', s: '' }
  }
  render(cols: number, rows: number): Screen {
    this.resize(cols, rows)
    if (this.ended) { this.ended = false; this.top = this.bottom; this.fresh = false }
    const sc = new Screen(cols, rows), all = this.layout().rows
    for (let y = 0; y < rows - 1; y++) {
      const r = all[this.top + y]
      if (!r) { sc.put(0, y, '~', 'dim'); continue }
      r.cells.forEach((c, x) => { if (x < cols) sc.cells[y][x] = { ...c } })
    }
    if (this.re && this.lit && !this.help) this.highlight(sc, all)
    const p = this.prompt(), text = [...p.text].slice(0, cols - 1).join('')
    sc.put(0, rows - 1, text, p.s)
    sc.cursor = { x: Math.min([...text].length, cols - 1), y: rows - 1, shape: 'block' }
    return sc
  }
  private highlight(sc: Screen, all: Row[]) {
    const pad = this.o.numbers ? 8 : 0, w = Math.max(1, this.cols - pad)
    for (let y = 0; y < this.rows - 1; y++) {
      const r = all[this.top + y]
      if (!r) break
      const from = (this.top + y - this.layout().starts[r.line]) * w
      this.re!.lastIndex = 0
      for (const m of this.text(r.line).matchAll(this.re!)) {
        for (let i = m.index; i < m.index + m[0].length; i++) if (i >= from && i < from + w) sc.style(pad + i - from, y, 1, 'match')
      }
    }
  }
}
