/** Searching: patterns, offsets, match lists. */
import { at, cls, decl, eq, inc, isWhite, lt, type Pos } from './buffer.ts'
import { vimRegex } from '../regex.ts'
import { Fail, type Cmd } from './types.ts'
import type { Vim } from './vim.ts'

export interface Match { row: number; col: number; end: Pos }
export interface Search { pat: string; dir: 1 | -1; off: string; noScs: boolean }

/** Split an offset such as e+1 into its parts. `byLine` is for plain numbers. */
export function parseOffset(off: string) {
  const m = /^([esb]?)([+-]?\d*)/.exec(off)!
  return { end: m[1] === 'e', n: m[2] === '' ? 0 : m[2] === '+' ? 1 : m[2] === '-' ? -1 : Number(m[2]), byLine: !m[1] && m[2] !== '' }
}
/** An offset the way Neovim repeats it on the bottom line. */
export function showOffset(s: string) {
  const { end, n, byLine } = parseOffset(s)
  return !end && !n && !byLine ? '' : (end ? 'e' : byLine ? '' : 's') + (n > 0 || (byLine && !n) ? '+' : '') + (n || byLine ? n : '')
}

/** All matches in a list of lines, in order. Cached, because lines never change in place. */
const cache = new WeakMap<string[], Map<string, Match[]>>()
export function allMatches(lines: string[], re: RegExp): Match[] {
  let m = cache.get(lines)
  if (!m) cache.set(lines, m = new Map())
  const key = re.flags + re.source, hit = m.get(key)
  if (hit) return hit
  const out: Match[] = [], text = lines.join('\n'), starts = [0]
  for (const l of lines) starts.push(starts.at(-1)! + l.length + 1)
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
  let row = 0
  const pos = (i: number) => { let r = row; while (r + 1 < lines.length && starts[r + 1] <= i) r++; return { row: r, col: i - starts[r] } }
  for (let r; (r = g.exec(text)); ) {
    const s = pos(r.index)
    row = s.row
    out.push({ ...s, end: pos(r.index + r[0].length) })
    if (!r[0]) g.lastIndex++
    if (out.length > 20000) break
  }
  m.set(key, out)
  return out
}
export function compile(v: Vim, pat: string, noScs = false): RegExp {
  try { return vimRegex(pat, { ic: v.o.ignorecase, scs: v.o.smartcase && !noScs }) }
  catch (e) { const m = (e as Error).message; throw new Fail(`The pattern ${pat} is not valid`, m) }
}
/** Split "/pat/off": returns the pattern and what follows the closing delimiter. */
export function splitPat(s: string, delim: string): [string, string | null] {
  let set = false
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue }
    if (s[i] === '[' && !set && s.indexOf(']', i + 2) > 0) { set = true; continue }
    if (s[i] === ']' && set) { set = false; continue }
    if (s[i] === delim && !set) return [s.slice(0, i), s.slice(i + 1)]
  }
  return [s, null]
}
const notFound = (pat: string) => new Fail(`There is no match for ${pat}`, `E486: Pattern not found: ${pat}`)

/** Next match from `from`, wrapping around the file. `atEnd` compares with the last character of matches. */
export function nextMatch(v: Vim, re: RegExp, from: Pos, dir: 1 | -1, atEnd = false): { m: Match; wrapped: boolean; i: number; n: number } | null {
  const ms = allMatches(v.buf.lines, re).filter(m => m.col <= v.buf.lines[m.row].length && !(m.col === v.buf.lines[m.row].length && m.col > 0 && m.end.row === m.row && m.end.col === m.col))
  if (!ms.length) return null
  const key = (m: Match): Pos => { if (!atEnd) return m; const e = at(m.end); decl(v.buf, e); return e }
  const after = (m: Match) => { const k = key(m); return k.row > from.row || (k.row === from.row && k.col > from.col) }
  const before = (m: Match) => { const k = key(m); return k.row < from.row || (k.row === from.row && k.col < from.col) }
  let i = dir === 1 ? ms.findIndex(after) : ms.findLastIndex(before), wrapped = false
  if (i < 0) { wrapped = true; i = dir === 1 ? 0 : ms.length - 1 }
  return { m: ms[i], wrapped, i, n: ms.length }
}
/** Run the stored search. `flip` = -1 for N. */
export function doSearch(v: Vim, c: Cmd, s: Search, flip: 1 | -1, from = at(v.cur)) {
  const re = compile(v, s.pat, s.noScs), dir = (s.dir * flip) as 1 | -1
  const { end, n: off, byLine } = parseOffset(s.off), before = at(v.cur)
  let p = at(from), r: ReturnType<typeof nextMatch> = null, wrapped = false
  if (!byLine) p.col -= off
  v.hl = true
  for (let n = c.n; n > 0; n--) {
    v.tick()
    r = nextMatch(v, re, p, dir, end)
    if (!r) throw notFound(s.pat)
    wrapped ||= r.wrapped
    p = { row: r.m.row, col: r.m.col }
    if (end) { p = at(r.m.end); decl(v.buf, p) }
  }
  v.setJump()
  c.one = true
  if (byLine) { c.line = true; v.cur = { row: Math.max(0, Math.min(v.buf.lines.length - 1, p.row + off)), col: 0 }; v.cur.col = /^[ \t]*/.exec(v.line)![0].length }
  else {
    v.cur = p
    for (let i = Math.abs(off); i > 0; i--) if ((off > 0 ? inc(v.buf, v.cur) : decl(v.buf, v.cur)) === -1) break
    if (end) c.incl = true
  }
  // From one match to the next Neovim only adds 1 to the number it showed last
  const k = v.counted, next = k && k.lines === v.buf.lines && k.pat === s.pat && eq(k.pos, before) && !wrapped && c.n === 1 && (dir === 1 ? k.i < r!.n : k.i > 1)
  const here = next ? k.i + dir : allMatches(v.buf.lines, re).filter(x => !lt(v.cur, x)).length
  v.counted = byLine || off ? null : { lines: v.buf.lines, pat: s.pat, pos: at(v.cur), i: here }
  v.searchMsg(s, dir, here, r!.n, wrapped)
}
/** n and N */
export function repeatSearch(v: Vim, c: Cmd, flip: 1 | -1) {
  if (!v.search) throw new Fail('Search for something first', 'E35: No previous regular expression')
  doSearch(v, c, v.search, flip)
}
/** * and #: the word under the cursor, or the next one on the line. */
export function wordUnder(v: Vim): { text: string; col: number; word: boolean } {
  const l = v.line
  let i = v.cur.col
  while (i < l.length && cls(l[i]) !== 2) i++
  if (i < l.length) {
    while (i > 0 && cls(l[i - 1]) === 2) i--
    let e = i
    while (e < l.length && cls(l[e]) === 2) e++
    return { text: l.slice(i, e), col: i, word: true }
  }
  i = v.cur.col
  while (i < l.length && isWhite(l[i])) i++
  if (i >= l.length) throw new Fail('There is no word under the cursor', 'E348: No string under cursor')
  while (i > 0 && !isWhite(l[i - 1]) && cls(l[i - 1]) === cls(l[i])) i--
  let e = i
  while (e < l.length && cls(l[e]) === cls(l[i])) e++
  return { text: l.slice(i, e), col: i, word: false }
}
export function star(v: Vim, c: Cmd, dir: 1 | -1, whole: boolean) {
  const w = wordUnder(v), q = w.text.replace(dir === 1 ? /[\\/.*$^~[]/g : /[\\?.*$^~[]/g, '\\$&')
  v.search = { pat: whole && w.word ? `\\<${q}\\>` : q, dir, off: '', noScs: true }
  v.addHistory('/', v.search.pat)
  const from = { row: v.cur.row, col: w.col }
  v.setJump()
  doSearch(v, c, v.search, 1, from)
}
/** Selected text with * or # in Visual mode. */
export function starText(v: Vim, c: Cmd, text: string, from: Pos, dir: 1 | -1) {
  if (!text) throw new Fail('There is no text selected', 'E348: No string under cursor')
  v.search = { pat: '\\V' + text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n'), dir, off: '', noScs: true }
  v.addHistory('/', v.search.pat)
  doSearch(v, c, v.search, 1, from)
}
/** gn and gN: select the match under or after the cursor. */
export function gn(v: Vim, c: Cmd, dir: 1 | -1) {
  if (!v.search) throw new Fail('Search for something first', 'E35: No previous regular expression')
  const re = compile(v, v.search.pat, v.search.noScs), ms = allMatches(v.buf.lines, re), p = v.cur
  let m = ms.find(x => !lt(p, x) && lt(p, x.end))
  if (!m || v.visual && !(v.visual.start.row === p.row && v.visual.start.col === p.col)) {
    const list = dir === 1 ? ms.filter(x => lt(p, x)) : ms.filter(x => !lt(p, x.end))
    m = (dir === 1 ? list[0] : list.at(-1)) ?? (dir === 1 ? ms[0] : ms.at(-1))
  }
  if (!m) throw notFound(v.search.pat)
  const end = at(m.end)
  decl(v.buf, end)
  v.hl = true
  const fresh = !v.visual || (v.visual.start.row === p.row && v.visual.start.col === p.col)
  if (!v.visual && !c.op) v.visual = { mode: 'v', start: { row: m.row, col: m.col } }
  else if (v.visual) { if (fresh) v.visual.start = dir === 1 ? { row: m.row, col: m.col } : end }
  else c.start = { row: m.row, col: m.col }
  v.cur = dir === 1 || c.op ? end : { row: m.row, col: m.col }
  c.incl = true
  v.clearMsg()
}
