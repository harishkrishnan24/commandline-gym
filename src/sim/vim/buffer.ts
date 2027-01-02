import { charLen, prevLen } from './cols.ts'
import { checkSize } from './types.ts'

export interface Pos { row: number; col: number }
export const lt = (a: Pos, b: Pos) => a.row < b.row || (a.row === b.row && a.col < b.col)
export const eq = (a: Pos, b: Pos) => a.row === b.row && a.col === b.col
export const at = (p: Pos): Pos => ({ row: p.row, col: p.col })

/** One replaced block of lines: `size` lines now stand where `old` stood. */
interface Entry { top: number; size: number; old: string[]; wasEmpty: boolean }
export interface UndoNode { seq: number; parent: UndoNode | null; redo: UndoNode | null; entries: Entry[]; cursor: Pos; time: number; /** False for a step that left the text alone. */ changed: boolean }

/** `changed` counts the lines that were put back. Column -1 in `pos` stands for the remembered column. */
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
  root: UndoNode = { seq: 0, parent: null, redo: null, entries: [], cursor: { row: 0, col: 0 }, time: 0, changed: false }
  node = this.root
  saved: UndoNode | null = this.root
  seq = 0
  /** Changes since the last sync go into the current undo step. */
  #open = false
  /** For U: the line before the latest run of changes on it, and the cursor column at that time. */
  uline: { row: number; text: string; col: number } | null = null
  #noU = false
  constructor(id: number, path: string) { this.id = id; this.path = path }

  /** Undo steps without changes do not count. */
  get modified() { return real(this.node) !== real(this.saved) }
  load(text: string) {
    this.empty = text === ''
    this.eol = text === '' || text.endsWith('\n')
    this.lines = (this.eol ? text.slice(0, -1) : text).split('\n')
    this.node = this.root = { seq: 0, parent: null, redo: null, entries: [], cursor: { row: 0, col: 0 }, time: 0, changed: false }
    this.saved = this.root; this.seq = 0; this.#open = false; this.uline = null
  }
  get text() { return this.empty ? '' : this.lines.join('\n') + (this.eol ? '\n' : '') }
  /** End the current undo step; the next change starts a new one. */
  sync() { this.#open = this.#noU = false }
  /** New and deleted lines cannot be restored with U. */
  forgetLine(block = true) { this.uline = null; this.#noU = block }

  /** Replace `del` lines at `row` by `ins`. Every edit goes through here. */
  splice(row: number, del: number, ins: string[], cursor: Pos, changed = true) {
    if (changed) checkSize(ins.reduce((n, l) => n + l.length + 1, 0) - this.lines.slice(row, row + del).reduce((n, l) => n + l.length + 1, 0))
    this.newStep(cursor)
    if (changed) {
      if (this.node === this.saved) this.saved = null
      this.node.changed = true
    }
    const a = this.lines[row] ?? '', b = ins[0] ?? ''
    if (del === 1 && ins.length === 1 && !this.#noU && this.uline?.row !== row) this.uline = { row, text: this.lines[row], col: cursor.col }
    const old = this.lines.slice(row, row + del)
    const last = this.node.entries.at(-1)
    if (last && !this.empty && row >= last.top && row + del <= last.top + last.size) last.size += ins.length - del
    else this.node.entries.push({ top: row, size: ins.length, old, wasEmpty: this.empty })
    this.#replace(row, del, ins)
    if (!changed) return
    let col = 0
    if (del === 1 && ins.length === 1 && a !== b) while (a[col] === b[col]) col++
    this.marks.set('.', { row, col })
  }
  /** Start an undo step if none is open. Neovim does so even for a put that then fails. */
  newStep(cursor: Pos) {
    if (this.#open) return
    const n: UndoNode = { seq: ++this.seq, parent: this.node, redo: null, entries: [], cursor: at(cursor), time: Date.now(), changed: false }
    this.node.redo = n; this.node = n; this.#open = true
  }
  #replace(row: number, del: number, ins: string[]) {
    this.lines = [...this.lines.slice(0, row), ...ins, ...this.lines.slice(row + del)]
    this.empty = this.lines.length === 0
    if (this.empty) this.lines = ['']
    this.shift(row + Math.min(del, ins.length), del, row, ins.length - del)
  }
  /** Positions in this buffer that move with their lines. When their line is deleted some stay close, others are gone (row -1). */
  followers: () => { stay: Pos[]; go: Pos[] } = () => ({ stay: [], go: [] })
  /** Keep marks on their lines; marks on deleted lines disappear. */
  shift(from: number, del: number, row: number, delta: number) {
    if (!delta) return
    const s = this.visual, { stay, go } = this.followers()
    const move = (ps: Pos[], deleted: number) => { for (const p of ps) if (p.row >= row + del) p.row += delta; else if (delta < 0 && p.row >= from) p.row = deleted }
    move(go, -1)
    move(stay, Math.max(0, row - 1))
    if (s) move([s.start, s.end], from) // may be past the end now: gv then refuses
    for (const [k, p] of [...this.marks]) {
      if (p.row >= row + del) this.marks.set(k, { row: p.row + delta, col: p.col })
      else if (delta < 0 && p.row >= from) { if (/[a-zA-Z]/.test(k)) this.marks.delete(k); else this.marks.set(k, { row: Math.max(0, row - 1), col: p.col }) }
    }
  }
  /** Neovim saves a line for undo before it knows whether anything changes. Such a step counts for u. */
  touch(row: number, cursor: Pos) { if (this.empty) this.newStep(cursor); else if (this.lines[row] !== undefined) this.splice(row, 1, [this.lines[row]], cursor, false) }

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
    if (!n.entries.length) return { pos: at(n.cursor), changed: 0, delta: 0 }
    let newl = MAXL, pos: Pos = { row: 0, col: 0 }, changedAt = MAXL, changedEnd = 0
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
      changedAt = Math.min(changedAt, top); changedEnd = Math.max(changedEnd, top + old.length)
    }
    n.entries = back
    // "off by one" rule for the o command
    if (n.cursor.row + 1 === pos.row && pos.row > 0) pos.row--
    const count = this.lines.length
    if (pos.row < count) {
      if (n.cursor.row === pos.row) pos.col = n.cursor.col
      else pos.col = -1
    } else pos = { row: count - 1, col: -1 }
    const first = { row: Math.min(changedAt, count - 1), col: 0 }
    if (n.changed) { this.marks.set('[', first); this.marks.set(']', { row: Math.max(first.row, Math.min(count, changedEnd) - 1), col: 0 }); this.marks.set('.', first) }
    return { pos, changed, delta: (this.empty ? 0 : count) - before }
  }
}
const real = (n: UndoNode | null) => { while (n?.parent && !n.changed) n = n.parent; return n }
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
