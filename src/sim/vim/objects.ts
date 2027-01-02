/** Text objects. Each sets `c.start` and moves `v.cur` to the other end; in Visual mode it moves the selection. */
import { at, charAt, cls, dec, decl, eq, inc, incl, inIndent, isWhite, lt, type Pos } from './buffer.ts'
import { matchPair, startsPara } from './match.ts'
import { bckEnd, bckWord, endWord, findSent, fwdWord } from './motions.ts'
import { Fail, notYet, type Cmd } from './types.ts'
import type { Vim } from './vim.ts'

type Obj = (v: Vim, c: Cmd, around: boolean) => void
const begin = (v: Vim, c: Cmd, p: Pos) => { if (v.visual) v.visual.start = at(p); else c.start = at(p) }
const charwise = (v: Vim) => { if (v.visual?.mode === 'V') v.visual.mode = 'v' }

const word = (big: boolean): Obj => (v, c, around) => {
  const b = v.buf, p = v.cur, k = () => cls(charAt(b, p), big), none = new Fail('There is no further word to select')
  const lineStart = () => { const s = k(); while (p.col > 0) { dec(b, p); if (k() !== s) { inc(b, p); break } } }
  const left = () => { if (p.col === 0) return false; dec(b, p); return true }
  let n = c.n, incl1 = true, white = false, start: Pos | null = null
  if (!v.visual || eq(p, v.visual.start)) {
    lineStart()
    start = at(p)
    if ((k() === 0) === around) { if (!endWord(b, p, 1, big, true, true)) throw none }
    else {
      fwdWord(b, p, 1, big, true)
      if (p.col === 0) decl(b, p); else left()
      if (around) white = true
    }
    begin(v, c, start)
    n--
  }
  for (; n > 0; n--) {
    incl1 = true
    if (v.visual && lt(p, v.visual.start)) {
      if (decl(b, p) === -1) throw none
      if (around !== (k() !== 0)) { if (!bckWord(b, p, 1, big, true)) throw none }
      else { if (!bckEnd(b, p, 1, big, true)) throw none; incl(b, p) }
    } else {
      if (incl(b, p) === -1) throw none
      if (around !== (k() === 0)) {
        if (!fwdWord(b, p, 1, big, true) && n > 1) throw none
        if (!left()) incl1 = false
      } else if (!endWord(b, p, 1, big, true, true)) throw none
    }
  }
  if (white && start && (k() !== 0 || (p.col === 0 && !incl1))) {
    const save = at(p)
    Object.assign(p, start)
    if (left()) { lineStart(); if (k() === 0 && p.col > 0) begin(v, c, p) }
    Object.assign(p, save)
  }
  if (v.visual) charwise(v); else c.incl = incl1
}

const block = (open: string, close: string): Obj => (v, c, around) => {
  const b = v.buf, old = at(v.cur), none = new Fail(`The cursor is not inside ${open}${close}`)
  let p = at(v.cur), low = at(v.cur), high = at(v.cur)
  const fresh = !v.visual || eq(v.visual.start, v.cur)
  if (fresh) {
    if (open === '{') while (inIndent(b.lines[p.row], p.col, 1)) if (inc(b, p) !== 0) break
    if (charAt(b, p) === open) p.col++
  } else if (lt(v.visual!.start, v.cur)) { low = at(v.visual!.start); p = at(low) }
  else high = at(v.visual!.start)
  let s: Pos | null = null
  // Without a pair around the cursor, the next pair further on is used
  const ahead = !matchPair(b, p, open, true)
  for (let n = c.n; n > 0; n--) {
    const m = matchPair(b, p, open, true, ahead)
    if (!m) { s = null; break }
    s = p = m
  }
  let e = s && matchPair(b, s, close, true)
  // matchPair() from the bracket itself: its own partner closes it
  if (!s || !e) { v.cur = old; throw none }
  let sol = false
  if (!around) for (;;) {
    incl(b, s)
    sol = e.col === 0
    decl(b, e)
    if (open === '{') while (inIndent(b.lines[e.row], e.col, 1)) { sol = true; if (decl(b, e) !== 0) break }
    if (!v.visual || fresh || lt(s, low) || lt(high, e) || eq(s, e)) break
    p = at(low)
    decl(b, p)
    const m = matchPair(b, p, open, true), m2 = m && matchPair(b, m, close, true)
    if (!m || !m2) { v.cur = old; throw none }
    s = m; e = m2
  }
  if (v.visual) {
    if (sol && charAt(b, e) !== '') inc(b, e)
    if (lt(e, s)) { v.cur = old; throw new Fail(`There is nothing between ${open} and ${close}`) }
    v.visual.start = s; v.visual.mode = 'v'; v.cur = e
    return
  }
  c.start = at(s); c.incl = false
  v.cur = at(e)
  if (sol) incl(b, v.cur)
  else if (!lt(e, s)) c.incl = true
  else v.cur = at(s)
}

const quote = (q: string): Obj => (v, c, around) => {
  const l = v.line, none = new Fail(`There is no text in ${q} quotes here`)
  const next = (i: number, escape: boolean) => { for (; i < l.length; i++) { if (escape && l[i] === '\\') i++; else if (l[i] === q) return i } return -1 }
  const prev = (i: number) => { while (i > 0) { i--; let n = 0; while (i - n > 0 && l[i - n - 1] === '\\') n++; if (n & 1) i -= n; else if (l[i] === q) break } return i }
  const vs = v.visual
  if (vs && vs.start.row !== v.cur.row) throw none
  const fresh = !vs || eq(vs.start, v.cur), fwd = !!vs && lt(vs.start, v.cur)
  let s = v.cur.col, e: number, inside = false, had = false
  if (!fresh) {
    const a = fwd ? vs!.start.col : s, z = fwd ? s : vs!.start.col
    inside = a > 0 && l[a - 1] === q && l[z + 1] === q
    had = l.slice(a, z + 1).includes(q)
  }
  if (!fresh && l[s] === q) {
    if (fwd) {
      s = next(s + 1, false); if (s < 0) throw none
      e = next(s + 1, true); if (e < 0) { e = s; s = v.cur.col }
    } else {
      e = prev(s); if (l[e] !== q) throw none
      s = prev(e); if (l[s] !== q) { s = e; e = v.cur.col }
    }
  } else if (l[s] === q || !fresh) {
    const first = fresh ? s : fwd ? next(s, false) : prev(s)
    s = 0
    for (;;) {
      s = next(s, false); if (s < 0 || s > first) throw none
      e = next(s + 1, true); if (e < 0) throw none
      if (s <= first && first <= e) break
      s = e + 1
    }
  } else {
    s = prev(s)
    if (l[s] !== q) { s = next(s, false); if (s < 0) throw none }
    e = next(s + 1, true); if (e < 0) throw none
  }
  if (around) {
    if (isWhite(l[e + 1] ?? '')) while (isWhite(l[e + 1] ?? '')) e++
    else while (s > 0 && isWhite(l[s - 1])) s--
  }
  if (!around && c.n < 2 && (fresh || !inside)) s++
  const start = { row: v.cur.row, col: s }
  if (!vs) c.start = start
  else if (fresh || (fwd && !had && (inside || (l[vs.start.col] !== q && (vs.start.col === 0 || l[vs.start.col - 1] !== q))))) vs.start = start
  v.cur.col = fresh || fwd || !vs ? e : s
  let inclusive = false
  if ((around || c.n > 1 || (!fresh && inside)) && inc(v.buf, v.cur) === 2) inclusive = true
  if (vs) { if (fresh || fwd) dec(v.buf, v.cur); charwise(v) } else c.incl = inclusive
}

const para: Obj = (v, c, around) => {
  const ls = v.buf.lines, white = (r: number) => /^[ \t]*$/.test(ls[r]), last = ls.length - 1, none = new Fail('There is no further paragraph')
  let s = v.cur.row
  const extend = () => {
    const dir = s < v.visual!.start.row ? -1 : 1, edge = dir < 0 ? 0 : last
    for (let i = c.n; i > 0; i--) {
      if (s === edge) { v.cur = { row: s, col: 0 }; throw none }
      let prev: boolean | null = null
      for (let t = 0; t < 2; t++) {
        s += dir
        const w = white(s)
        if (prev === w) { s -= dir; break }
        while (s !== edge && !(w !== white(s + dir) || (!w && startsPara(ls[s + (dir > 0 ? 1 : 0)])))) s += dir
        if (!around || s === edge) break
        prev = w
      }
    }
    v.cur = { row: s, col: 0 }
  }
  if (v.visual && s !== v.visual.start.row) return extend()
  const front = white(s)
  while (s > 0 && (front ? white(s - 1) : !(white(s - 1) || startsPara(ls[s])))) s--
  let e = s, one = s
  while (e <= last && white(e)) e++
  e--
  while (one < last && !front && !white(one + 1) && !startsPara(ls[one + 1])) one++
  if (front) one = e
  let i = c.n
  if (!around && front) i--
  while (i-- > 0) {
    if (e === last) throw none
    const w = !around && white(e + 1)
    if (!w) { e++; while (e < last && !white(e + 1) && !startsPara(ls[e + 1])) e++ }
    if (i === 0 && front && around) break
    if (around || w) while (e < last && white(e + 1)) e++
  }
  if (!front && !white(e) && around) while (s > 0 && white(s - 1)) s--
  if (v.visual) {
    // V has already selected a paragraph of one line, so ip and ap take more
    if (v.visual.mode === 'V' && s === v.visual.start.row && one === s) { s = v.cur.row; return extend() }
    v.visual.start = { row: s, col: v.visual.start.col }; v.visual.mode = 'V'
  } else { c.start = { row: s, col: 0 }; c.line = true }
  v.cur = { row: e, col: 0 }
}

const sentence: Obj = (v, c, around) => {
  const many = Math.min(c.n, 10000 + (c.n % 2)) // a larger count ends in the same place
  const b = v.buf, go = (dir: 1 | -1) => { const p = findSent(b, v.cur, dir, 1); if (p) { v.setJump(); v.cur = p } }
  const firstBlank = (p: Pos) => { while (decl(b, p) !== -1) if (!isWhite(charAt(b, p))) { incl(b, p); break } }
  const forward = (n: number, atStart: boolean) => {
    while (n--) { go(1); if (atStart) firstBlank(v.cur); if (n === 0 || atStart) decl(b, v.cur); atStart = !atStart }
  }
  let start = at(v.cur)
  const p = at(start)
  go(1)
  const extend = () => {
    if (lt(start, v.visual!.start)) throw notYet('Growing a selection backwards by sentence')
    incl(b, p)
    let s = true
    if (!eq(p, v.cur)) {
      s = false
      while (lt(p, v.cur)) { if (!isWhite(charAt(b, p))) { s = true; break } incl(b, p) }
      if (s) go(-1); else v.cur = at(start)
    }
    forward(around ? many * 2 : many, s)
  }
  if (v.visual && !eq(start, v.visual.start)) return extend()
  while (isWhite(charAt(b, p))) incl(b, p)
  const blank = eq(p, v.cur)
  if (blank) firstBlank(start); else { go(-1); start = at(v.cur) }
  const n = around ? many * 2 : many - (blank ? 1 : 0)
  if (n > 0) forward(n, true); else decl(b, v.cur)
  if (around) {
    if (blank) { firstBlank(v.cur); if (isWhite(v.ch)) decl(b, v.cur) }
    else if (!isWhite(v.ch)) firstBlank(start)
  }
  if (v.visual) {
    if (eq(start, v.cur)) return extend()
    v.visual.start = start; v.visual.mode = 'v'
  } else { c.incl = incl(b, v.cur) === -1; c.start = start }
}

/** Pairs of matching tags, innermost first, as offsets into the whole text. */
function tagPairs(text: string) {
  const open: { name: string; s: number; e: number }[] = [], out: { s: number; is: number; ie: number; e: number }[] = []
  for (const m of text.matchAll(/<(\/?)([^\s>/<]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    if (m[4]) continue
    if (!m[1]) { open.push({ name: m[2], s: m.index, e: m.index + m[0].length }); continue }
    const i = open.findLastIndex(t => t.name === m[2])
    if (i < 0) continue
    out.push({ s: open[i].s, is: open[i].e, ie: m.index, e: m.index + m[0].length })
    open.length = i
  }
  return out.sort((a, b) => b.s - a.s)
}
const tag: Obj = (v, c, around) => {
  const ls = v.buf.lines, off = (p: Pos) => { let n = p.col; for (let r = 0; r < p.row; r++) n += ls[r].length + 1; return n }
  const pos = (n: number): Pos => { let row = 0; while (n > ls[row].length) n -= ls[row++].length + 1; return { row, col: n } }
  const fresh = !v.visual || eq(v.visual.start, v.cur)
  let p = at(v.cur)
  if (fresh) while (isWhite(charAt(v.buf, p)) && inIndent(ls[p.row], p.col, 1)) p.col++
  const a = fresh ? off(p) : Math.min(off(v.visual!.start), off(v.cur)), z = fresh ? a : Math.max(off(v.visual!.start), off(v.cur))
  let n = c.n
  for (const t of tagPairs(ls.join('\n'))) {
    if (t.s > a || t.e <= z) continue
    let s = around ? t.s : t.is, e = around ? t.e : t.ie
    if (v.visual && s === a && e - 1 === z && !around) { s = t.s; e = t.e } // the inside is selected already: take the tags too
    if (!fresh && s >= a && e - 1 <= z) continue // already selected: take the next pair out
    if (--n) continue
    if (v.visual) {
      if (s === e) { v.visual.start = pos(t.s); v.cur = pos(t.e - 1) } else { v.visual.start = pos(s); v.cur = pos(e - 1) }
      charwise(v)
    } else {
      c.start = pos(s); v.cur = pos(e)
      c.incl = false; c.noAdj = true
    }
    return
  }
  throw new Fail('The cursor is not inside a pair of tags')
}

const paren = block('(', ')'), brace = block('{', '}'), square = block('[', ']'), angle = block('<', '>')
export const objects = new Map<string, Obj>([
  ['w', word(false)], ['W', word(true)], ['"', quote('"')], ["'", quote("'")], ['`', quote('`')],
  ['(', paren], [')', paren], ['b', paren], ['{', brace], ['}', brace], ['B', brace], ['[', square], [']', square], ['<', angle], ['>', angle],
  ['t', tag], ['p', para], ['s', sentence],
])
