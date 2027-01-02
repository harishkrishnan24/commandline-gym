/** Insert and Replace mode. */
import { at, cls, inIndent, type Pos } from './buffer.ts'
import { charLen, colAt, indentLen, indentText, prevLen, vlen, vstart } from './cols.ts'
import { advance, bckWord, downLines, fwdWord } from './motions.ts'
import { command, skipLine } from './normal.ts'
import { textKeys } from '../keys.ts'
import { regText } from './registers.ts'
import { Fail, MAX, notYet, type Gen } from './types.ts'
import type { Vim } from './vim.ts'

interface Ins {
  /** Ctrl-W and Ctrl-U stop here once. */
  start: Pos
  /** Only autoindent has been inserted on this line so far; Esc takes it away again. */
  ai: boolean
  /** The cursor was moved, so the next character starts a new insert. */
  moved: boolean
  /** It was moved at some point, so a count no longer repeats the text. */
  once?: boolean
  /** Replace mode: what stood where the typed characters are now. */
  over: string[] | null
  from: number
}
export interface InsertOptions { count?: number; ai?: boolean; replace?: boolean; newline?: boolean }

const edit = (v: Vim, l: string, col: number) => { v.buf.splice(v.cur.row, 1, [l], v.cur); v.cur.col = col }
function type(v: Vim, st: Ins, s: string, eat = true) {
  const l = v.line, { col } = v.cur
  const n = st.over && eat && col < l.length ? charLen(l, col) : 0
  if (st.over) { st.over.push(l.slice(col, col + n)); for (let i = 1; i < s.length; i++) st.over.push('') }
  edit(v, l.slice(0, col) + s + l.slice(col + n), col + s.length)
}
/** The indent of a line, in the kind of white space that is set now. */
const sameIndent = (v: Vim, l: string) => indentText(vlen(l.slice(0, indentLen(l)), v.o.tabstop), v.o.expandtab, v.o.tabstop)
/** Enter: split the line, copying the indent. */
function newline(v: Vim, st: Ins) {
  const l = v.line, { row, col } = v.cur, head = l.slice(0, col), ind = v.o.autoindent ? sameIndent(v, head) : ''
  const tail = v.o.autoindent ? l.slice(col).replace(/^[ \t]+/, '') : l.slice(col)
  v.buf.splice(row, 1, [st.ai ? head.replace(/[ \t]+$/, '') : head, ind + tail], v.cur)
  v.buf.forgetLine()
  v.cur = { row: row + 1, col: ind.length }
  st.ai = v.o.autoindent
  st.over?.push('\n')
}
function backspace(v: Vim, st: Ins, mode: 'char' | 'word' | 'line') {
  const l = v.line, ts = v.o.tabstop
  let { col } = v.cur
  if (st.over) {
    // Replace mode puts the old text back
    if (col === 0 && v.cur.row > 0) { v.cur.row--; v.cur.col = v.line.length; st.over = []; return }
    if (col === 0) throw new Fail('There is nothing to go back over')
    if (!st.over.length) {
      // Nothing typed here: only the cursor moves
      const ind = indentLen(l)
      if (mode === 'line') v.cur.col = ind < col ? ind : 0
      else { const k = v.cur; k.col -= prevLen(l, col); if (mode === 'word') { while (k.col > 0 && cls(l[k.col]) === 0) k.col--; while (k.col > 0 && cls(l[k.col - 1]) === cls(l[k.col])) k.col-- } }
      return
    }
    for (let word = -1; st.over.length && st.over.at(-1) !== '\n' && v.cur.col > 0;) {
      const now = v.line, c = v.cur.col, k = cls(now[c - 1])
      if (mode === 'word') { if (word < 0) { if (k !== 0) word = k } else if (k !== word) break }
      edit(v, now.slice(0, c - 1) + st.over.pop()! + now.slice(c), c - 1)
      if (mode === 'char') break
    }
    return
  }
  if (col === 0) {
    if (v.cur.row === 0) throw new Fail('There is nothing before the cursor')
    const up = v.buf.lines[v.cur.row - 1]
    v.buf.splice(v.cur.row - 1, 2, [up + l], v.cur)
    v.cur = { row: v.cur.row - 1, col: up.length }
    st.ai = false
    return
  }
  if (mode === 'char') {
    if (!inIndent(l, col)) return edit(v, l.slice(0, col - prevLen(l, col)) + l.slice(col), col - prevLen(l, col))
    const sw = v.o.shiftwidth || ts, want = Math.floor((vstart(l, col, ts) - 1) / sw) * sw
    let a = col
    while (a > 0 && vstart(l, a, ts) > want) a--
    const fill = ' '.repeat(want - vstart(l, a, ts))
    return edit(v, l.slice(0, a) + fill + l.slice(col), a + fill.length)
  }
  const end = col, ind = indentLen(l), min = mode === 'line' && v.o.autoindent && ind < col ? ind : 0
  let word = -1
  do {
    col -= prevLen(l, col)
    if (mode === 'word') {
      const k = cls(l[col])
      if (word < 0) { if (k !== 0) word = k } else if (k !== word) { col++; break }
    }
  } while (col > min && !(v.cur.row === st.start.row && col === st.start.col))
  edit(v, l.slice(0, col) + l.slice(end), col)
}
/** After Ctrl-V: a key as it is, or the number of a character: 65, x41, o101 or u00e9. Follows get_literal(). */
export function* literal(v: Vim): Gen<string> {
  let code = 0, n = 0, base = 10, size = 3, k = ''
  v.waiting = { mark: '^', keys: '^V' }
  for (;;) {
    k = yield* v.key()
    if (/^[xX]$/.test(k)) { base = 16; size = 2 }
    else if (/^[oO]$/.test(k)) { base = 8; size = 3 }
    else if (/^[uU]$/.test(k)) { base = 16; size = k === 'u' ? 4 : 8 }
    else {
      const digit = /^[0-9a-fA-F]$/.test(k) ? parseInt(k, 16) : 99
      if (digit >= base) break
      code = code * base + digit; n++
      if (size < 4) code = Math.min(code, 255)
    }
    v.waiting = { mark: '^', keys: v.waiting.keys + k }
    k = ''
    if (n >= size) break
  }
  v.waiting = null
  if (!n) return k === '<Esc>' ? '\x1b' : k === '<Tab>' ? '\t' : k === '<CR>' ? '\r' : k
  if (k) { v.queue.unshift(k); v.rec.pop() }
  return code > 0x10ffff ? '\ufffd' : String.fromCodePoint(code || 10)
}
function tab(v: Vim, st: Ins) {
  const l = v.line, ts = v.o.tabstop, s = vstart(l, v.cur.col, ts)
  const by = inIndent(l, v.cur.col) ? v.o.shiftwidth || ts : v.o.softtabstop > 0 ? v.o.softtabstop : v.o.softtabstop < 0 ? v.o.shiftwidth || ts : ts
  const n = by - (s % by)
  if (v.o.expandtab || by !== ts) type(v, st, ' '.repeat(n)); else type(v, st, '\t')
}
function indent(v: Vim, dir: 1 | -1) {
  const l = v.line, i = indentLen(l), now = vlen(l.slice(0, i), v.o.tabstop), sw = v.o.shiftwidth || v.o.tabstop
  const to = dir === 1 ? Math.floor(now / sw + 1) * sw : Math.max(0, Math.ceil(now / sw - 1) * sw)
  const t = indentText(to, v.o.expandtab, v.o.tabstop)
  edit(v, t + l.slice(i), Math.max(0, v.cur.col + t.length - i))
}

function* key(v: Vim, st: Ins, k: string): Gen<boolean> {
  if (k === '<Esc>' || k === '<C-c>') return true
  if (k === '<C-\\>') { const n = yield* v.key(); if (n === '<C-n>') return true; throw notYet('Ctrl-\\ in Insert mode') }
  const move = ARROWS[k]
  if (move) {
    if (!st.moved) { v.rec.pop(); v.rec.push('<Esc>'); v.rec = [] }
    st.moved = true
    v.buf.sync()
    move(v)
    if (k !== '<Up>' && k !== '<Down>') v.updateWant()
    return false
  }
  if (k === '<C-o>') { yield* oneCommand(v, st); return false }
  if (st.moved) {
    st.moved = false; st.once = true; st.start = at(v.cur); st.ai = false
    v.rec = [st.over ? 'R' : 'i', k]; st.from = 1
    v.newDot()
    v.buf.sync()
  }
  switch (k) {
    case '<BS>': case '<C-h>': backspace(v, st, 'char'); if (v.cur.col <= 1) st.ai = false; break
    case '<C-w>': v.buf.sync(); backspace(v, st, 'word'); if (v.cur.col <= 1) st.ai = false; break
    case '<C-u>': v.buf.sync(); backspace(v, st, 'line'); if (v.cur.col <= 1) st.ai = false; break
    case '<Del>': {
      const l = v.line, { row, col } = v.cur
      st.ai = false
      if (col < l.length) edit(v, l.slice(0, col) + l.slice(col + charLen(l, col)), col)
      else if (row < v.buf.lines.length - 1) v.buf.splice(row, 2, [l + v.buf.lines[row + 1]], v.cur)
      break
    }
    case '<CR>': case '<C-j>': newline(v, st); break
    case '<Tab>': tab(v, st); st.ai = false; break
    case '<C-t>': indent(v, 1); break
    case '<C-d>': indent(v, -1); break
    case '<C-e>': case '<C-y>': {
      const other = v.buf.lines[v.cur.row + (k === '<C-e>' ? 1 : -1)] ?? '', c = other[colAt(other, vstart(v.line, v.cur.col, v.o.tabstop), v.o.tabstop)]
      if (!c) throw new Fail('There is no character there to copy')
      type(v, st, c); st.ai = false
      break
    }
    case '<C-g>': if ((yield* v.key()) !== 'u') throw notYet('Ctrl-G in Insert mode'); v.buf.sync(); break
    case '<C-k>': yield* v.key(); yield* v.key(); throw notYet('Typing digraphs with Ctrl-K')
    case '<C-x>': yield* v.key(); throw notYet('Completion with Ctrl-X')
    case '<C-v>': {
      const c = yield* literal(v)
      type(v, st, c); st.ai = false
      break
    }
    case '<C-r>': {
      v.waiting = { mark: '"', keys: '^R' }
      let r = yield* v.key()
      if (r === '<C-r>' || r === '<C-o>') r = yield* v.key()
      v.waiting = null
      if (r === '=') { yield* skipLine(v); throw notYet('The expression register') }
      const reg = v.regs.get(r)
      if (!reg) throw new Fail(`Register ${r} is empty`)
      const keys = textKeys(regText(reg))
      v.rec.splice(v.rec.lastIndexOf('<C-r>'), 2, ...keys)
      const rec = v.rec
      v.rec = []
      for (const t of keys) yield* key(v, st, t)
      v.rec = rec
      break
    }
    case '<C-a>': {
      const s = v.lastText
      if (!s) throw new Fail('Nothing has been inserted yet', 'E29: No inserted text yet')
      for (const t of textKeys(s)) yield* key(v, st, t)
      break
    }
    default:
      if (k.length > 2 || (k.length === 2 && k.charCodeAt(0) < 0xd800)) throw notYet(`${k} in Insert mode`)
      type(v, st, k); st.ai = false
      v.emit({ t: 'insert' })
  }
  return false
}
const ARROWS: Record<string, (v: Vim) => void> = {
  '<Left>': v => { if (v.cur.col > 0) v.cur.col -= prevLen(v.line, v.cur.col); else throw new Fail('You are at the start of the line') },
  '<Right>': v => { if (v.cur.col < v.line.length) v.cur.col += charLen(v.line, v.cur.col); else throw new Fail('You are at the end of the line') },
  '<Up>': v => downLines(v, -1), '<Down>': v => downLines(v, 1),
  '<Home>': v => { v.cur.col = 0 }, '<End>': v => { advance(v, MAX) },
  '<C-Left>': v => { bckWord(v.buf, v.cur, 1, false, false) }, '<C-Right>': v => { fwdWord(v.buf, v.cur, 1, false, false) },
  '<PageUp>': v => v.page(-1, 1), '<PageDown>': v => v.page(1, 1),
}
/** Leaving Insert mode on a line that holds nothing but automatic indent takes the indent away. */
function dropIndent(v: Vim, st: Ins): number | null {
  const l = v.line
  if (!st.ai || v.cur.col < l.length) return null
  const a = l.slice(0, v.cur.col).replace(/[ \t]+$/, '')
  st.ai = false
  if (a === l) return null
  const was = vstart(l, l.length, v.o.tabstop)
  edit(v, a, a.length)
  return was
}
/** Ctrl-O: one Normal command, then back to Insert mode. */
function* oneCommand(v: Vim, st: Ins): Gen {
  dropIndent(v, st)
  const eol = v.cur.col >= v.line.length, row = v.cur.row, mode = v.ins
  v.updateWant()
  const { want } = v.win
  if (eol && v.cur.col > 0) v.cur.col--
  if (!st.moved) { v.rec.pop(); v.rec.push('<Esc>') }
  v.ins = ''; v.ctrlO = mode
  do yield* command(v); while (v.visual && !v.done)
  v.told = null
  v.ins = mode; v.ctrlO = ''
  const l = v.line
  if (((eol && v.cur.row === row) || Math.max(want, v.win.want) > vstart(l, v.cur.col, v.o.tabstop)) && v.cur.col === l.length - 1) v.cur.col++
  st.moved = true
  v.rec = []
}

/** Insert until Esc. Returns the key that ended it. */
export function* insert(v: Vim, o: InsertOptions = {}): Gen<string> {
  const st: Ins = { start: at(v.cur), ai: !!o.ai, moved: false, over: o.replace ? [] : null, from: v.rec.length }
  v.ins = o.replace ? 'R' : 'i'
  v.clearMsg()
  v.endCommand()
  let end = ''
  const first = at(v.cur), { lines } = v.buf
  const guard = function* (k: string): Gen<boolean> {
    try { return yield* key(v, st, k) } catch (e) {
      if (!(e instanceof Fail)) throw e
      v.failed(e)
      return false
    }
  }
  while (!v.done) {
    v.fixView()
    end = yield* v.key()
    if (yield* guard(end)) break
    if (!ARROWS[end] && end !== '<C-o>') v.updateWant()
  }
  const keys = v.rec.slice(st.from, -1)
  if (end === '<Esc>' && (o.count ?? 1) > 1 && !st.moved && !st.once) {
    const rec = v.rec, stop = v.queue.length
    v.rec = []
    for (let i = 1; i < o.count!; i++) {
      v.queue.unshift(...(o.newline ? ['<CR>'] : []), ...keys)
      while (v.queue.length > stop) yield* guard(yield* v.key())
    }
    v.rec = rec
  }
  const indent = dropIndent(v, st)
  v.buf.marks.set('^', at(v.cur))
  if (v.buf.lines !== lines && v.cur.col > 0) v.buf.marks.set('.', { row: v.cur.row, col: Math.max(0, v.cur.col - 1) })
  v.buf.marks.set('[', first); v.buf.marks.set(']', at(v.cur))
  v.lastText = keys.filter(k => k.length === 1 || k === '<CR>' || k === '<Tab>').map(k => (k === '<CR>' ? '\n' : k === '<Tab>' ? '\t' : k)).join('')
  if (v.cur.col > 0) v.cur.col -= prevLen(v.line, v.cur.col)
  v.ins = ''
  // After an automatic indent was taken away, j and k still remember its column
  if (indent === null) v.updateWant(); else { v.win.want = indent; v.keepWant = true }
  v.clearMsg()
  return end
}
/** o and O */
export function* openLine(v: Vim, below: boolean, count: number): Gen {
  const l = v.line, ind = v.o.autoindent ? sameIndent(v, l) : '', row = v.cur.row + (below ? 1 : 0)
  v.buf.splice(row, 0, [ind], v.cur)
  v.buf.forgetLine(false)
  v.cur = { row, col: ind.length }
  yield* insert(v, { count, ai: v.o.autoindent, newline: true })
}
