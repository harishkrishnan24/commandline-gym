import { notPart } from './parse.ts'

/** Line editing with the default (Emacs-style) keys of readline, and history search. */
export type Action = 'enter' | 'eof' | 'interrupt' | 'clear' | 'complete' | null

const word = /[\p{L}\p{N}]/u
export class Readline {
  buf = ''
  cur = 0
  /** Ctrl-r in progress. */
  search: { query: string; at: number; failed: boolean; saved: string; savedCur: number } | null = null
  readonly history: string[]
  private at: number // position in history; history.length is the new line
  private edits = new Map<number, string>()
  private kill = ''
  private killing = false
  private undo: [string, number][] = []
  private arg: { at: number; n: number; before: string; after: string } | null = null

  constructor(history: string[]) { this.history = history; this.at = history.length }

  reset() { this.buf = ''; this.cur = 0; this.search = null; this.at = this.history.length; this.edits.clear(); this.undo = []; this.killing = false; this.arg = null }
  /** A new string at the cursor. */
  insert(s: string) { this.keep(); this.buf = this.buf.slice(0, this.cur) + s + this.buf.slice(this.cur); this.cur += s.length }
  /** Replaces the text between two positions and leaves the cursor after it. */
  replace(from: number, to: number, s: string) { this.keep(); this.buf = this.buf.slice(0, from) + s + this.buf.slice(to); this.cur = from + s.length }
  private keep() { this.undo.push([this.buf, this.cur]) }
  private cut(a: number, b: number, front: boolean) {
    if (a === b) return
    this.keep()
    const t = this.buf.slice(a, b)
    this.kill = this.killing ? (front ? t + this.kill : this.kill + t) : t
    this.killing = true
    this.buf = this.buf.slice(0, a) + this.buf.slice(b); this.cur = a
  }
  private back() { let i = this.cur; while (i > 0 && !word.test(this.buf[i - 1])) i--; while (i > 0 && word.test(this.buf[i - 1])) i--; return i }
  private forward() { let i = this.cur; while (i < this.buf.length && !word.test(this.buf[i])) i++; while (i < this.buf.length && word.test(this.buf[i])) i++; return i }
  private step(i: number, d: -1 | 1) { // whole characters, also outside the basic plane
    if (d < 0) return i <= 0 ? 0 : i - ((this.buf.codePointAt(i - 2) ?? 0) > 0xffff && i >= 2 ? 2 : 1)
    return i >= this.buf.length ? i : i + (this.buf.codePointAt(i)! > 0xffff ? 2 : 1)
  }
  private go(to: number) {
    if (to < 0 || to > this.history.length || to === this.at) return
    this.edits.set(this.at, this.buf)
    this.at = to
    this.buf = this.edits.get(to) ?? this.history[to] ?? ''
    this.cur = this.buf.length
    this.undo = []
  }

  feed(key: string): Action {
    if (this.search) { const r = this.searching(key); if (r !== undefined) return r }
    const kill = this.killing, arg = this.arg
    this.killing = false; this.arg = null
    const again = () => { this.killing = kill }
    switch (key) {
      case '<CR>': case '<C-j>': return 'enter'
      case '<C-c>': return 'interrupt'
      case '<C-l>': return 'clear'
      case '<Tab>': return 'complete'
      case '<C-d>': if (!this.buf) return 'eof' // falls through: otherwise it deletes like Del
      case '<Del>': if (this.cur < this.buf.length) { this.keep(); this.buf = this.buf.slice(0, this.cur) + this.buf.slice(this.step(this.cur, 1)) } return null
      case '<BS>': case '<C-h>': if (this.cur > 0) { this.keep(); const i = this.step(this.cur, -1); this.buf = this.buf.slice(0, i) + this.buf.slice(this.cur); this.cur = i } return null
      case '<Left>': case '<C-b>': this.cur = this.step(this.cur, -1); return null
      case '<Right>': case '<C-f>': this.cur = this.step(this.cur, 1); return null
      case '<Home>': case '<C-a>': this.cur = 0; return null
      case '<End>': case '<C-e>': this.cur = this.buf.length; return null
      case '<M-b>': case '<C-Left>': case '<M-Left>': this.cur = this.back(); return null
      case '<M-f>': case '<C-Right>': case '<M-Right>': this.cur = this.forward(); return null
      case '<C-w>': { again(); let i = this.cur; while (i > 0 && /\s/.test(this.buf[i - 1])) i--; while (i > 0 && /\S/.test(this.buf[i - 1])) i--; this.cut(i, this.cur, true); return null }
      case '<M-BS>': case '<M-C-h>': again(); this.cut(this.back(), this.cur, true); return null
      case '<M-d>': again(); this.cut(this.cur, this.forward(), false); return null
      case '<C-u>': again(); this.cut(0, this.cur, true); return null
      case '<C-k>': again(); this.cut(this.cur, this.buf.length, false); return null
      case '<C-y>': if (this.kill) this.insert(this.kill); return null
      case '<C-t>': {
        if (this.cur === 0 || this.buf.length < 2) return null
        const i = Math.min(this.cur, this.buf.length - 1)
        this.replace(i - 1, i + 1, this.buf[i] + this.buf[i - 1])
        return null
      }
      case '<C-_>': case '<C-/>': { const u = this.undo.pop(); if (u) [this.buf, this.cur] = u; return null }
      case '<Up>': case '<C-p>': this.go(this.at - 1); return null
      case '<Down>': case '<C-n>': this.go(this.at + 1); return null
      case '<M-<>': this.go(0); return null
      case '<M->>': this.go(this.history.length); return null
      case '<M-.>': case '<M-_>': {
        const n = (arg?.n ?? 0) + 1, line = this.history[this.history.length - n]
        if (line === undefined) { this.arg = arg; return null }
        const before = arg?.before ?? this.buf.slice(0, this.cur), after = arg?.after ?? this.buf.slice(this.cur)
        if (!arg) this.keep()
        const last = lastWord(line)
        this.buf = before + last + after; this.cur = before.length + last.length
        this.arg = { at: 0, n, before, after }
        return null
      }
      case '<C-r>': this.search = { query: '', at: this.history.length, failed: false, saved: this.buf, savedCur: this.cur }; return null
      case '<M-#>': this.buf = '#' + this.buf; return 'enter'
    }
    if ([...key].length === 1) this.insert(key)
    return null
  }

  /** Handles a key during Ctrl-r. Undefined: the search is over and the key should act as usual. */
  private searching(key: string): Action | undefined {
    const s = this.search!
    const find = (from: number) => {
      for (let i = Math.min(from, this.history.length - 1); i >= 0; i--) {
        const k = this.history[i].lastIndexOf(s.query)
        if (k >= 0) { s.at = i; s.failed = false; this.buf = this.history[i]; this.cur = k; return }
      }
      s.failed = true
    }
    if (key === '<C-r>') { if (s.query) find(s.at - 1); return null }
    if (key === '<BS>' || key === '<C-h>') {
      s.query = [...s.query].slice(0, -1).join('')
      if (s.query) find(s.at); else { s.at = this.history.length; s.failed = false; this.buf = s.saved; this.cur = s.savedCur }
      return null
    }
    if (key === '<C-g>' || key === '<C-c>') { this.search = null; this.buf = s.saved; this.cur = s.savedCur; return key === '<C-c>' ? 'interrupt' : null }
    if ([...key].length === 1) { s.query += key; find(s.at); return null }
    this.search = null
    if (s.at < this.history.length) { this.edits.set(this.history.length, s.saved); this.at = s.at }
    return key === '<Esc>' ? null : undefined
  }
}

/** Words of a line as history expansion sees them: quotes keep words together. */
export function shellWords(line: string): string[] {
  return line.match(/(?:\\.|'[^']*'|"(?:\\.|[^"\\])*"|[^\s\\'"|&;<>()]|['"\\])+|[|&;<>()]+/gs) ?? []
}
export const lastWord = (line: string) => shellWords(line).at(-1) ?? ''

/** !! !$ !12 !-2 !text. Returns null when there is nothing to expand. */
export function expandHistory(line: string, history: string[]): { line: string } | { error: string } | null {
  let out = '', single = false, double = false, used = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '\\' && !single) { out += c + (line[i + 1] ?? ''); i++; continue }
    if (c === "'" && !double) single = !single
    if (c === '"' && !single) double = !double
    if (c !== '!' || single) { out += c; continue }
    const m = /^!(?:!|\$|\^|\*|(-?\d+)|\?([^?]+)\??|([^\s!"'=(;&|<>:$^*?-][^\s;&|<>:"']*))(:(?:\$|\^|\*|\d+|p))?/.exec(line.slice(i))
    if (!m) { out += c; continue }
    const ev = m[0].slice(0, m[0].length - (m[4]?.length ?? 0))
    const n = m[1] !== undefined ? Number(m[1]) : 0
    const from = m[1] !== undefined ? history[n < 0 ? history.length + n : n - 1]
      : m[2] !== undefined ? history.findLast(h => h.includes(m[2])) : m[3] !== undefined ? history.findLast(h => h.startsWith(m[3])) : history.at(-1)
    if (from === undefined) return { error: `bash: ${ev}: event not found` }
    const pick = m[4]?.slice(1) ?? (/^![$^*]$/.test(ev) ? ev[1] : '')
    if (pick === 'p') return { error: notPart('the :p modifier') }
    const ws = shellWords(from)
    out += pick === '$' ? ws.at(-1) ?? '' : pick === '^' ? ws[1] ?? '' : pick === '*' ? ws.slice(1).join(' ') : pick ? ws[Number(pick)] ?? '' : from
    used = true
    i += m[0].length - 1
  }
  return used ? { line: out } : null
}
