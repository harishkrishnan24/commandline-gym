import { charLen, prevLen } from './cols.ts'

export interface Pos { row: number; col: number }
export const lt = (a: Pos, b: Pos) => a.row < b.row || (a.row === b.row && a.col < b.col)
export const eq = (a: Pos, b: Pos) => a.row === b.row && a.col === b.col
export const at = (p: Pos): Pos => ({ row: p.row, col: p.col })

/** One replaced block of lines: `size` lines now stand where `old` stood. */
interface Entry { top: number; size: number; old: string[]; wasEmpty: boolean }
export interface UndoNode { seq: number; parent: UndoNode | null; redo: UndoNode | null; entries: Entry[]; cursor: Pos; time: number }

/** `changed` counts the lines that were put back. */
interface Step { pos: Pos; delta: number; changed: number; node: UndoNode }

/** A file in memory. `lines` is never changed in place, so old versions can be kept for free. */
export class Buf {
  id: number
  path: string
  lines: string[] = ['']
  /** Vim's "no lines at all" state, which still shows one empty line. */
  empty = true
  eol = true
  readonly = false
  warned = false
  exists = false
  /** Overrides the comment style of the file type. */
  commentstring: string | null = null
  marks = new Map<string, Pos>()
  visual: { mode: 'v' | 'V' | '^V'; start: Pos; end: Pos; want: number } | null = null
  /** Where the cursor was when the buffer was last shown. */
  last: Pos = { row: 0, col: 0 }
  root: UndoNode = { seq: 0, parent: null, redo: null, entries: [], cursor: { row: 0, col: 0 }, time: 0 }
  node = this.root
  saved: UndoNode | null = this.root
  seq = 0
  /** Changes since the last sync go into the current undo step. */
  #open = false
  /** For U: the line before the latest run of changes on it. */
  uline: { row: number; text: string } | null = null
  constructor(id: number, path: string) { this.id = id; this.path = path }

  get modified() { return this.node !== this.saved }
  load(text: string) {
    this.empty = text === ''
    this.eol = text === '' || text.endsWith('\n')
    this.lines = (this.eol ? text.slice(0, -1) : text).split('\n')
    this.node = this.root = { seq: 0, parent: null, redo: null, entries: [], cursor: { row: 0, col: 0 }, time: 0 }
    this.saved = this.root; this.seq = 0; this.#open = false; this.uline = null
  }
  get text() { return this.empty ? '' : this.lines.join('\n') + (this.eol ? '\n' : '') }
  /** End the current undo step; the next change starts a new one. */
  sync() { this.#open = false }

  /** Replace `del` lines at `row` by `ins`. Every edit goes through here. */
  splice(row: number, del: number, ins: string[], cursor: Pos) {
    if (!this.#open) {
      const n: UndoNode = { seq: ++this.seq, parent: this.node, redo: null, entries: [], cursor: at(cursor), time: Date.now() }
      this.node.redo = n; this.node = n; this.#open = true
    }
    if (this.node === this.saved) this.saved = null
    if (del === 1 && ins.length === 1) { if (this.uline?.row !== row) this.uline = { row, text: this.lines[row] } } else this.uline = null
    const old = this.lines.slice(row, row + del)
    const last = this.node.entries.at(-1)
    if (last && !this.empty && row >= last.top && row + del <= last.top + last.size) last.size += ins.length - del
    else this.node.entries.push({ top: row, size: ins.length, old, wasEmpty: this.empty })
    this.#replace(row, del, ins)
  }
  #replace(row: number, del: number, ins: string[]) {
    this.lines = [...this.lines.slice(0, row), ...ins, ...this.lines.slice(row + del)]
    this.empty = this.lines.length === 0
    if (this.empty) this.lines = ['']
    this.shift(row + Math.min(del, ins.length), del, row, ins.length - del)
  }
  /** Keep marks on their lines; marks on deleted lines disappear. */
  shift(from: number, del: number, row: number, delta: number) {
    if (!delta) return
    for (const [k, p] of [...this.marks]) {
      if (p.row >= row + del) this.marks.set(k, { row: p.row + delta, col: p.col })
      else if (delta < 0 && p.row >= from) { if (/[a-zA-Z]/.test(k)) this.marks.delete(k); else this.marks.set(k, { row: Math.max(0, row - 1), col: p.col }) }
    }
  }
  /** Vim saves whole blocks for undo before changing them; some cursor rules depend on that. */
  touch(row: number, cursor: Pos) { if (this.lines[row] !== undefined) this.splice(row, 1, [this.lines[row]], cursor) }

  /** Undo or redo one step. Returns where the cursor goes; follows u_undoredo(). */
  undo(): Step | null {
    this.#open = false
    const n = this.node
    if (!n.parent) return null
    const r = this.#swap(n)
    this.node = n.parent
    return { ...r, node: n }
  }
  redo(): Step | null {
    this.#open = false
    const n = this.node.redo
    if (!n) return null
    const r = this.#swap(n)
    this.node = n
    return { ...r, node: n }
  }
  #swap(n: UndoNode) {
    const before = this.empty ? 0 : this.lines.length
    let newl = MAXL, pos: Pos = { row: 0, col: 0 }, changedAt = MAXL
    const back: Entry[] = []
    const changed = n.entries.reduce((k, e) => k + e.old.length, 0)
    for (let i = n.entries.length - 1; i >= 0; i--) {
      const e = n.entries[i], { top, old } = e
      if (top < newl) {
        if (n.cursor.row + 1 >= top && n.cursor.row + 1 <= top + old.length + 1) { pos = at(n.cursor); newl = pos.row }
        else {
          let j = 0
          while (j < old.length && j < e.size && old[j] === this.lines[top + j]) j++
          if (j === old.length && newl === MAXL && i === 0) { newl = top; pos = { row: top, col: 0 } }
          else if (j < old.length) { newl = top + j; pos = { row: newl, col: 0 } }
        }
      }
      const wasEmpty = this.empty, cur = this.lines.slice(top, top + e.size)
      this.#replace(top, wasEmpty && !e.size ? 1 : e.size, old)
      this.empty ||= e.wasEmpty && this.lines.length === 1 && this.lines[0] === ''
      back.push({ top, size: old.length, old: cur, wasEmpty })
      changedAt = Math.min(changedAt, top)
    }
    n.entries = back
    this.uline = null
    // "off by one" rule for the o command
    if (n.cursor.row + 1 === pos.row && pos.row > 0) pos.row--
    const count = this.lines.length
    if (pos.row < count) {
      if (n.cursor.row === pos.row) pos.col = n.cursor.col
      else pos.col = firstNonBlank(this.lines[pos.row])
    } else pos = { row: count - 1, col: 0 }
    this.marks.set('[', { row: Math.min(changedAt, count - 1), col: 0 })
    return { pos, changed, delta: (this.empty ? 0 : count) - before }
  }
}
const MAXL = Number.MAX_SAFE_INTEGER
/** Column of the first non-blank, or the last character of a blank line. */
export const firstNonBlank = (l: string) => { const n = /^[ \t]*/.exec(l)![0].length; return n < l.length ? n : Math.max(0, l.length - 1) }

// ---- Walking through a buffer, with the same return values as Vim's inc(), dec(), incl() and decl().
export const charAt = (b: Buf, p: Pos) => b.lines[p.row]?.[p.col] ?? ''
export function inc(b: Buf, p: Pos): number {
  const l = b.lines[p.row]
  if (p.col < l.length) { p.col += charLen(l, p.col); return p.col < l.length ? 0 : 2 }
  if (p.row < b.lines.length - 1) { p.row++; p.col = 0; return 1 }
  return -1
}
export function dec(b: Buf, p: Pos): number {
  if (p.col > 0) { p.col -= prevLen(b.lines[p.row], p.col); return 0 }
  if (p.row > 0) { p.row--; p.col = b.lines[p.row].length; return 1 }
  return -1
}
export function incl(b: Buf, p: Pos): number { const r = inc(b, p); return r >= 1 && p.col ? inc(b, p) : r }
export function decl(b: Buf, p: Pos): number { const r = dec(b, p); return r === 1 && p.col ? dec(b, p) : r }
/** 0 blank, 1 punctuation, 2 word character; with `big` everything that is not blank is 1. */
export function cls(c: string, big = false): number {
  if (c === '' || c === ' ' || c === '\t') return 0
  if (big) return 1
  return /[\p{L}\p{N}_]/u.test(c) || (c >= '\ud800' && c <= '\udfff') ? 2 : 1
}
export const isWhite = (c: string) => c === ' ' || c === '\t'
/** Only blanks before the cursor. `extra` = 1 also wants the cursor itself to be on a blank. */
export function inIndent(l: string, col: number, extra = 0): boolean {
  let n = 0
  while (isWhite(l[n] ?? '')) n++
  return n >= col + extra
}
