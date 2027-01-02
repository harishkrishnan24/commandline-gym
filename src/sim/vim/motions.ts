/** Cursor motions. Each moves `v.cur` and tells the command whether it was inclusive or linewise. */
import { at, charAt, cls, dec, decl, eq, firstNonBlank, inc, incl, isWhite, lt, type Buf, type Pos } from './buffer.ts'
import { charLen, colAt, prevLen, vstart } from './cols.ts'
import { matchPair, pairedWord, startsPara } from './match.ts'
import { filetype } from './syntax.ts'
import { Fail, MAX, notYet, type Cmd, type Gen } from './types.ts'
import type { Vim } from './vim.ts'

type Run = (v: Vim, c: Cmd) => void | Gen

// ---- Words (fwd_word, bck_word, end_word and bckend_word in Vim's source)
export function fwdWord(b: Buf, p: Pos, count: number, big: boolean, eol: boolean): boolean {
  const k = () => cls(charAt(b, p), big)
  while (--count >= 0) {
    const s = k(), lastLine = p.row === b.lines.length - 1
    let i = inc(b, p)
    if (i === -1 || (i >= 1 && lastLine)) return false
    if (i >= 1 && eol && count === 0) return true
    if (s !== 0) while (k() === s) { i = inc(b, p); if (i === -1 || (i >= 1 && eol && count === 0)) return true }
    while (k() === 0) {
      if (p.col === 0 && b.lines[p.row] === '') break
      i = inc(b, p)
      if (i === -1 || (i >= 1 && (lastLine || (eol && count === 0)))) return true
    }
  }
  return true
}
const skip = (b: Buf, p: Pos, s: number, big: boolean, dir: 1 | -1) => {
  while (cls(charAt(b, p), big) === s) if ((dir === 1 ? inc(b, p) : dec(b, p)) === -1) return true
  return false
}
export function bckWord(b: Buf, p: Pos, count: number, big: boolean, stop: boolean): boolean {
  const k = () => cls(charAt(b, p), big)
  outer: while (--count >= 0) {
    const s = k()
    if (dec(b, p) === -1) return false
    if (!stop || s === k() || s === 0) {
      while (k() === 0) {
        if (p.col === 0 && b.lines[p.row] === '') { stop = false; continue outer }
        if (dec(b, p) === -1) return true
      }
      if (skip(b, p, k(), big, -1)) return true
    }
    inc(b, p)
    stop = false
  }
  return true
}
export function endWord(b: Buf, p: Pos, count: number, big: boolean, stop: boolean, empty: boolean): boolean {
  const k = () => cls(charAt(b, p), big)
  outer: while (--count >= 0) {
    const s = k()
    if (inc(b, p) === -1) return false
    if (k() === s && s !== 0) { if (skip(b, p, s, big, 1)) return false }
    else if (!stop || s === 0) {
      while (k() === 0) {
        if (empty && p.col === 0 && b.lines[p.row] === '') { stop = false; continue outer }
        if (inc(b, p) === -1) return false
      }
      if (skip(b, p, k(), big, 1)) return false
    }
    dec(b, p)
    stop = false
  }
  return true
}
export function bckEnd(b: Buf, p: Pos, count: number, big: boolean, eol: boolean): boolean {
  const k = () => cls(charAt(b, p), big)
  while (--count >= 0) {
    const s = k()
    let i = dec(b, p)
    if (i === -1) return false
    if (eol && i === 1) return true
    if (s !== 0) while (k() === s) { i = dec(b, p); if (i === -1 || (eol && i === 1)) return true }
    while (k() === 0) {
      if (p.col === 0 && b.lines[p.row] === '') break
      i = dec(b, p)
      if (i === -1 || (eol && i === 1)) return true
    }
  }
  return true
}

// ---- Sentences and paragraphs
export function findSent(b: Buf, cur: Pos, dir: 1 | -1, count: number): Pos | null {
  const p = at(cur), step = dir === 1 ? incl : decl, ch = () => charAt(b, p), has = (s: string, c: string) => c !== '' && s.includes(c)
  let noskip = false
  while (count--) {
    const prev = at(p)
    find: {
      if (ch() === '') {
        do if (step(b, p) === -1) break; while (ch() === '')
        if (dir === 1) break find
      } else if (dir === 1 && p.col === 0 && startsPara(b.lines[p.row])) {
        if (p.row === b.lines.length - 1) return null
        p.row++
        break find
      } else if (dir === -1) decl(b, p)
      let dot = false
      for (let c = ch(); isWhite(c) || has('.!?)]"\'', c); c = ch()) {
        const t = at(p)
        if (decl(b, t) === -1 || (b.lines[t.row] === '' && dir === 1)) break
        if (dot) break
        if (has('.!?', c)) dot = true
        if (has(')]"\'', c) && !has('.!?)]"\'', charAt(b, t))) break
        decl(b, p)
      }
      const startRow = p.row
      for (;;) {
        const c = ch()
        if (c === '' || (p.col === 0 && startsPara(b.lines[p.row]))) { if (dir === -1 && p.row !== startRow) { p.row++; p.col = 0 } break }
        if (has('.!?', c)) {
          const t = at(p)
          let r
          do r = inc(b, t); while (r !== -1 && has(')]"\'', charAt(b, t)))
          const n = charAt(b, t)
          if (r === -1 || n === '' || isWhite(n)) { p.row = t.row; p.col = t.col; if (ch() === '') inc(b, p); break }
        }
        if (step(b, p) === -1) { if (count) return null; noskip = true; break }
      }
    }
    while (!noskip && isWhite(ch())) if (incl(b, p) === -1) break
    if (eq(prev, p)) {
      if (step(b, p) === -1) { if (count) return null; break }
      count++
    }
  }
  return p
}
function para(v: Vim, c: Cmd, dir: 1 | -1) {
  const ls = v.buf.lines
  let n = c.n, row = v.cur.row
  c.one = true
  while (n--) {
    let skipped = false
    for (let first = true; ; first = false) {
      if (ls[row] !== '') skipped = true
      if (!first && skipped && startsPara(ls[row])) break
      row += dir
      if (row < 0 || row >= ls.length) {
        if (n) throw new Fail(dir === 1 ? 'There is no paragraph further down' : 'There is no paragraph further up')
        row -= dir
        break
      }
    }
  }
  const from = at(v.cur)
  v.setJump()
  if (row === ls.length - 1 && dir === 1) {
    v.cur = { row, col: ls[row].length }
    if (v.cur.col) { v.cur.col--; c.incl = true }
  } else v.cur = { row, col: 0 }
  if (eq(from, v.cur) && !c.op) throw new Fail(dir === 1 ? 'You are already at the end of the file' : 'You are already at the top of the file')
}

// ---- Helpers
/** Put the cursor on screen column `want` of its line. */
export function advance(v: Vim, want: number) {
  const l = v.line, past = v.mode === 'i' || v.mode === 'R' || v.visual !== null
  const i = want === MAX ? l.length : colAt(l, want, v.o.tabstop)
  v.cur.col = i < l.length ? i : Math.max(0, l.length - (past || !l.length ? 0 : prevLen(l, l.length)))
}
export function downLines(v: Vim, n: number) {
  if (n > 0) {
    if (v.cur.row >= v.buf.lines.length - 1) throw new Fail('You are already on the last line')
    v.cur.row = Math.min(v.buf.lines.length - 1, v.cur.row + n)
  } else if (n < 0) {
    if (v.cur.row === 0) throw new Fail('You are already on the first line')
    v.cur.row = Math.max(0, v.cur.row + n)
  }
  advance(v, v.win.want)
}
/** After an exclusive motion the cursor may not rest past the end of the line. */
export function adjust(v: Vim, c: Cmd) {
  const l = v.line
  if (v.cur.col > 0 && v.cur.col >= l.length && !c.vis) { v.cur.col -= prevLen(l, l.length); c.incl = true }
}
function right(v: Vim, c: Cmd, wrap: boolean) {
  for (let n = c.n; n > 0; n--) {
    const l = v.line, step = v.cur.col < l.length ? charLen(l, v.cur.col) : 0
    if (c.vis ? step === 0 : v.cur.col + step >= l.length) {
      if (wrap && v.cur.row < v.buf.lines.length - 1) {
        if (c.op && !c.incl && l !== '') c.incl = true
        else { v.cur = { row: v.cur.row + 1, col: 0 }; c.incl = false }
        continue
      }
      if (!c.op) { if (n === c.n) throw new Fail('You are already at the end of the line') }
      else if (l !== '') c.incl = true
      break
    }
    v.cur.col += step
  }
}
function left(v: Vim, c: Cmd, wrap: boolean) {
  for (let n = c.n; n > 0; n--) {
    if (v.cur.col > 0) { v.cur.col -= prevLen(v.line, v.cur.col); continue }
    if (wrap && v.cur.row > 0) {
      v.cur.row--
      advance(v, MAX)
      if ((c.op === 'd' || c.op === 'c') && v.line !== '') { v.cur.col = v.line.length; c.noAdj = true }
      continue
    }
    if (!c.op && n === c.n) throw new Fail('You are already at the start of the line')
    break
  }
}
function word(big: boolean): Run {
  return (v, c) => {
    const from = at(v.cur)
    let ok: boolean
    // cw on a word behaves like ce
    if (c.op === 'c' && v.ch !== '' && !isWhite(v.ch)) { c.incl = true; ok = endWord(v.buf, v.cur, c.n, big, true, false) }
    else ok = fwdWord(v.buf, v.cur, c.n, big, !!c.op)
    if (lt(from, v.cur)) adjust(v, c)
    if (!ok && !c.op) throw new Fail('There is no next word')
  }
}
function end(big: boolean): Run {
  return (v, c) => {
    const from = at(v.cur)
    c.incl = true
    const ok = endWord(v.buf, v.cur, c.n, big, false, false)
    if (lt(from, v.cur)) adjust(v, c)
    if (!ok && !c.op) throw new Fail('There is no next word end')
  }
}
const back = (big: boolean): Run => (v, c) => { if (!bckWord(v.buf, v.cur, c.n, big, false)) throw new Fail('There is no word before this') }
const backEnd = (big: boolean): Run => (v, c) => { c.incl = true; if (!bckEnd(v.buf, v.cur, c.n, big, false)) throw new Fail('There is no word before this') }

// ---- f F t T ; ,
export function findChar(v: Vim, c: Cmd, ch: string, dir: 1 | -1, till: boolean, repeat: boolean) {
  const l = v.line
  let col = v.cur.col, n = c.n, stop = !(repeat && till && n === 1) // ; after t does not get stuck
  const gone = new Fail(dir === 1 ? `There is no ${ch === ' ' ? 'space' : ch} further right on this line` : `There is no ${ch === ' ' ? 'space' : ch} further left on this line`)
  while (n--) {
    for (;;) {
      col += dir
      if (col < 0 || col >= l.length) throw gone
      if (stop && l.startsWith(ch, col)) break
      stop = true
    }
  }
  v.cur.col = till ? col - dir : col
  c.incl = dir === 1
}
const find = (dir: 1 | -1, till: boolean): Run => function* (v, c) {
  const k = yield* v.charArg()
  v.find = { ch: k, dir, till }
  findChar(v, c, k, dir, till, false)
}
const again = (flip: 1 | -1): Run => (v, c) => {
  if (!v.find) throw new Fail('Use f, F, t or T first')
  findChar(v, c, v.find.ch, (v.find.dir * flip) as 1 | -1, v.find.till, true)
}

// ---- Lines and the window
const lineTo = (v: Vim, c: Cmd, row: number, jump = true) => {
  if (jump) v.setJump()
  c.line = true; c.want = false
  v.cur.row = Math.max(0, Math.min(v.buf.lines.length - 1, row))
  advance(v, v.win.want)
}
const down = (v: Vim, c: Cmd, n: number, nonBlank: boolean) => {
  c.line = true
  if (!nonBlank) c.want = false
  downLines(v, n)
  if (nonBlank) v.cur.col = firstNonBlank(v.line)
}
const unclosed = (what: string, dir: 1 | -1): Run => (v, c) => {
  let p = at(v.cur), found: Pos | null = null
  c.one = true
  for (let n = c.n; n > 0; n--) {
    const m = matchPair(v.buf, p, what)
    if (!m) break
    found = p = m
  }
  if (!found) throw new Fail(`There is no unclosed ${what} ${dir === 1 ? 'after' : 'before'} the cursor`)
  v.setJump(); v.cur = found
}
const sentence = (dir: 1 | -1): Run => (v, c) => {
  c.one = true
  const p = findSent(v.buf, v.cur, dir, c.n)
  if (!p) throw new Fail(dir === 1 ? 'There is no next sentence' : 'There is no sentence before this')
  v.setJump(); v.cur = p
  adjust(v, c)
}
/** Apostrophe and backtick. */
const mark = (line: boolean, jump = true): Run => function* (v, c) {
  const k = yield* v.charArg()
  const p = v.getMark(k)
  if (!p) throw new Fail(`Mark ${k} is not set`, 'E20: Mark not set')
  if (p.row >= v.buf.lines.length) throw new Fail(`The line of mark ${k} is gone`, 'E19: Mark has invalid line number')
  if (jump && !/['`[\]<>]/.test(k) || k === "'" || k === '`') v.setJump()
  c.line = line; c.one = !line
  v.cur = { row: Math.min(p.row, v.buf.lines.length - 1), col: p.col }
  v.cur.col = line ? firstNonBlank(v.line) : Math.min(v.cur.col, Math.max(0, v.line.length - (c.vis ? 0 : 1)))
}

const M: Record<string, Run> = {
  h: (v, c) => left(v, c, false), '<Left>': (v, c) => left(v, c, false), '<BS>': (v, c) => left(v, c, true), '<C-h>': (v, c) => left(v, c, true),
  l: (v, c) => right(v, c, false), '<Right>': (v, c) => right(v, c, false), ' ': (v, c) => right(v, c, true),
  j: (v, c) => down(v, c, c.n, false), '<Down>': (v, c) => down(v, c, c.n, false), '<C-n>': (v, c) => down(v, c, c.n, false), '<C-j>': (v, c) => down(v, c, c.n, false),
  k: (v, c) => down(v, c, -c.n, false), '<Up>': (v, c) => down(v, c, -c.n, false), '<C-p>': (v, c) => down(v, c, -c.n, false),
  gj: (v, c) => { down(v, c, c.n, false); c.line = !v.o.wrap }, gk: (v, c) => { down(v, c, -c.n, false); c.line = !v.o.wrap },
  '+': (v, c) => down(v, c, c.n, true), '<CR>': (v, c) => down(v, c, c.n, true), '-': (v, c) => down(v, c, -c.n, true), _: (v, c) => down(v, c, c.n - 1, true),
  w: word(false), W: word(true), b: back(false), B: back(true), e: end(false), E: end(true), ge: backEnd(false), gE: backEnd(true),
  '<C-Right>': word(true), '<C-Left>': back(true),
  '0': v => { v.cur.col = 0 }, '<Home>': v => { v.cur.col = 0 }, g0: v => { v.cur.col = 0 },
  '^': v => { v.cur.col = firstNonBlank(v.line) }, 'g^': v => { v.cur.col = firstNonBlank(v.line) },
  $: (v, c) => { c.incl = true; c.want = false; v.win.want = MAX; downLines(v, c.n - 1) },
  '<End>': (v, c) => { c.incl = true; c.want = false; v.win.want = MAX; downLines(v, c.n - 1) },
  g_: (v, c) => { c.incl = true; v.win.want = MAX; downLines(v, c.n - 1); v.cur.col = Math.max(0, v.line.trimEnd().length - 1) },
  '|': (v, c) => { advance(v, c.n - 1); v.win.want = c.n - 1; c.want = false },
  go: (v, c) => {
    let n = c.n - 1, row = 0
    const size = (s: string) => new TextEncoder().encode(s).length, L = v.buf.lines
    while (row < L.length - 1 && n > size(L[row])) n -= size(L[row++]) + 1
    let col = 0
    while (col < L[row].length && size(L[row].slice(0, col + charLen(L[row], col))) <= n) col += charLen(L[row], col)
    v.setJump(); v.cur = { row, col: Math.min(col, Math.max(0, L[row].length - (c.vis ? 0 : 1))) }
  },
  gm: (v, c) => { c.want = true; advance(v, Math.floor(v.win.width / 2)) },
  gg: (v, c) => lineTo(v, c, c.n - 1), G: (v, c) => lineTo(v, c, c.count ? c.count - 1 : MAX),
  '<C-Home>': (v, c) => lineTo(v, c, c.n - 1), '<C-End>': (v, c) => { lineTo(v, c, c.count ? c.count - 1 : MAX); c.line = false; c.incl = true; c.want = true; advance(v, MAX) },
  H: (v, c) => lineTo(v, c, Math.min(v.win.top + c.n - 1, v.botRow())),
  L: (v, c) => lineTo(v, c, Math.max(v.botRow() - c.n + 1, v.win.top)),
  M: (v, c) => lineTo(v, c, v.win.top + Math.floor((v.botRow() - v.win.top) / 2)),
  f: find(1, false), F: find(-1, false), t: find(1, true), T: find(-1, true), ';': again(1), ',': again(-1),
  '%': (v, c) => {
    if (c.count) {
      if (c.count > 100) throw new Fail('A percentage can be at most 100')
      lineTo(v, c, Math.floor((c.count * v.buf.lines.length + 99) / 100) - 1)
      if (c.op) c.line = false
      return
    }
    c.incl = true; c.one = true
    const words = pairedWord(filetype(v.buf.path, v.buf.lines[0]), v.line, v.cur.col)
    if (words) throw notYet(`% on ${words}`)
    const p = matchPair(v.buf, v.cur, '', true)
    // The matchit plugin, which Neovim loads, makes a failing d% take one character
    if (!p && c.op) {
      if (v.line === '' && v.cur.row < v.buf.lines.length - 1) { v.cur = { row: v.cur.row + 1, col: 0 }; c.incl = false; c.noAdj = c.sel = true }
      return
    }
    if (!p && c.vis && (v.win.pc?.col ?? 0) === v.line.length && v.buf.lines[v.win.pc?.row ?? 0] !== undefined) { v.cur = at(v.win.pc ?? { row: 0, col: 0 }); return } // matchit again: back to the previous place
    if (!p) throw new Fail(/[()[\]{}]/.test(v.line.slice(v.cur.col)) ? 'This bracket has no partner' : 'There is no bracket here or further right on this line')
    v.setJump(); v.cur = p
  },
  '{': (v, c) => para(v, c, -1), '}': (v, c) => para(v, c, 1), '(': sentence(-1), ')': sentence(1),
  '[(': unclosed('(', -1), '[{': unclosed('{', -1), '])': unclosed(')', 1), ']}': unclosed('}', 1),
  "'": mark(true), '`': mark(false), "g'": mark(true, false), 'g`': mark(false, false),
}
export const motions = new Map(Object.entries(M))
/** In Normal mode the cursor sits at the end of a tab, but not when a selection was extended backwards. */
export const onTab = (v: Vim) => v.ch === '\t' && v.mode !== 'i' && v.mode !== 'R' && !(v.visual && !lt(v.visual.start, v.cur))
/** Remembered column after a horizontal motion: tabs count with their last column, as in Neovim. */
export const wantCol = (v: Vim) => {
  const l = v.line, s = vstart(l, v.cur.col, v.o.tabstop)
  return onTab(v) ? s + v.o.tabstop - (s % v.o.tabstop) - 1 : s
}
