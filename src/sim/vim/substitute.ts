/** :s, its confirm prompt and the live preview while typing it. */
import { at, firstNonBlank, type Pos } from './buffer.ts'
import { join } from './operators.ts'
import { parseRange } from './range.ts'
import { allMatches, compile, splitPat, type Match } from './search.ts'
import { Fail, notYet, type Gen } from './types.ts'
import type { Vim } from './vim.ts'

interface Edit { s: number; e: number; text: string }
interface Sub { pat: string; rep: string; flags: string; count: number; next: string; /** The second delimiter has been typed. */ full: boolean }

/** An empty pattern stands for the last one. Without one, Neovim prints two errors. */
export function noPattern(v: Vim) {
  const msg = 'E476: Invalid command'
  if (!v.cmdl) v.more = [{ text: 'E35: No previous regular expression', kind: 'err' }, { text: msg, kind: 'err' }]
  return new Fail('There is no earlier pattern to reuse', msg)
}
/** Parse what follows :s. Without a pattern the last substitution is repeated. */
export function parseSub(v: Vim, arg: string, keepFlags = false): Sub {
  const d = arg[0]
  let pat: string, rep: string, rest: string, full = false
  if (d && !/[\w\s"|\\&]/.test(d)) {
    const [p, r] = splitPat(arg.slice(1), d)
    pat = d === '/' ? p : p.replaceAll('\\' + d, d)
    let i = 0
    const s = r ?? ''
    while (i < s.length && s[i] !== d) i += s[i] === '\\' ? 2 : 1
    rep = s.slice(0, i); rest = s.slice(i + 1); full = r !== null
    if (pat === '') { if (!v.search) throw noPattern(v); pat = v.search.pat }
    const old = v.lastSub?.rep ?? ''
    rep = rep === '%' && false ? old : rep.replace(/\\[\s\S]|~/g, m => (m === '~' ? old : m === '\\~' ? '~' : m))
  } else {
    if (!v.lastSub) throw new Fail('There is no earlier substitution to repeat', 'E33: No previous substitute regular expression')
    pat = v.lastSub.pat; rep = v.lastSub.rep; rest = arg
    if (keepFlags) rest = '&' + rest
  }
  const m = /^(&?)([cegiInp#lr]*)\s*(\d*)\s*(.*)$/s.exec(rest)!
  const flags = (m[1] ? v.lastSub?.flags ?? '' : '') + m[2]
  if (m[4] && m[4][0] !== '|' && m[4][0] !== '"') throw new Fail(`${m[4]} is not a flag of :s`, 'E488: Trailing characters: ' + m[4])
  return { pat, rep, flags, count: Number(m[3] || 0), next: m[4].startsWith('|') ? m[4].slice(1) : '', full }
}
/** Text to put in place of one match: & \0-\9 \r \t \u \l \U \L \e */
function expand(rep: string, m: RegExpExecArray): string {
  let out = '', all = '', once = ''
  const add = (s: string) => {
    if (!s) return
    if (all) s = all === 'U' ? s.toUpperCase() : s.toLowerCase()
    if (once) { s = (once === 'u' ? s[0].toUpperCase() : s[0].toLowerCase()) + s.slice(1); once = '' }
    out += s
  }
  for (let i = 0; i < rep.length; i++) {
    const c = rep[i]
    if (c === '&') add(m[0])
    else if (c === '\r') out += '\n'
    else if (c !== '\\' || i + 1 >= rep.length) add(c)
    else {
      const n = rep[++i]
      if (/\d/.test(n)) add(m[Number(n)] ?? '')
      else if (n === 'r') out += '\n'
      else if (n === 'n') out += '\0'
      else if (n === 't') add('\t')
      else if (n === 'U' || n === 'L') all = n
      else if (n === 'u' || n === 'l') once = n
      else if (n === 'e' || n === 'E') all = ''
      else add(n)
    }
  }
  return out
}
function edits(lines: string[], from: number, to: number, re: RegExp, rep: string, all: boolean): Edit[] {
  const starts: number[] = []
  let at = 0
  for (const l of lines) { starts.push(at); at += l.length + 1 }
  const text = lines.join('\n'), out: Edit[] = [], g = new RegExp(re.source, re.flags)
  const end = starts[to] + lines[to].length
  let row = from, prev = -1
  g.lastIndex = starts[from]
  for (let m; (m = g.exec(text)) && m.index <= end;) {
    while (row + 1 < lines.length && starts[row + 1] <= m.index) row++
    const e = m.index + m[0].length
    if (m[0] || m.index !== prev) out.push({ s: m.index, e, text: expand(rep, m) })
    prev = e
    if (!m[0]) g.lastIndex++
    // After a match at the very end of a line there is nothing left to match on it
    const done = !re.source.includes('\\n') && g.lastIndex >= starts[row] + lines[row].length
    if (!all || done) {
      let r = row
      while (r < lines.length && starts[r] < (done ? starts[row] + 1 : Math.max(e, m.index + 1))) r++
      if (r >= lines.length) break
      g.lastIndex = starts[r]
    }
  }
  return out
}
/** Apply edits line by line, so that undo knows which lines changed. */
function groups(lines: string[], es: Edit[]): { row: number; rows: number; out: string[]; n: number; hits: [number, number][] }[] {
  const res: ReturnType<typeof groups> = []
  let row = 0, at = 0, i = 0
  while (i < es.length) {
    while (es[i].s > at + lines[row].length) at += lines[row++].length + 1
    const first = row, base = at
    let text = lines[row], off = 0, n = 0
    const hits: [number, number][] = []
    for (; i < es.length && es[i].s <= at + lines[row].length; i++) {
      const e = es[i]
      while (e.e > at + lines[row].length) { at += lines[row++].length + 1; text += row < lines.length ? '\n' + lines[row] : '\n'; if (row >= lines.length) break }
      text = text.slice(0, e.s - base + off) + e.text + text.slice(e.e - base + off)
      hits.push([e.s - base + off, e.s - base + off + e.text.length])
      off += e.text.length - (e.e - e.s); n++
      if (row >= lines.length) { i++; break }
    }
    res.push({ row: first, rows: Math.min(row, lines.length - 1) - first + 1, out: text.split('\n'), n, hits })
    if (row >= lines.length) break
    at += lines[row++].length + 1
    if (row >= lines.length) break
  }
  return res
}

/** Where the last match starts. `''` goes there when :s leaves the cursor where it was. */
function lastPlace(L: string[], es: Edit[]): Pos {
  let row = 0, col = es.at(-1)!.s
  while (row < L.length - 1 && col > L[row].length) col -= L[row++].length + 1
  return { row, col }
}
export function* substitute(v: Vim, from: number, to: number, arg: string, keepFlags = false): Gen<string> {
  const s = parseSub(v, arg, keepFlags), L = v.buf.lines
  if (s.rep.startsWith('\\=')) throw notYet('\\= in :s')
  if (s.count) { from = to; to = Math.min(L.length - 1, from + s.count - 1) }
  v.lastSub = { pat: s.pat, rep: s.rep, flags: s.flags }
  v.search = { pat: s.pat, dir: v.search?.dir ?? 1, off: '', noScs: false }
  v.addHistory('/', s.pat)
  const icase = s.flags.includes('i') ? '\\c' : s.flags.includes('I') ? '\\C' : ''
  const re = compile(v, icase + s.pat), es = edits(L, from, to, re, s.rep, s.flags.includes('g'))
  v.hl = true
  if (!es.length) {
    if (s.flags.includes('e') || v.quiet) return s.next
    throw new Fail(`There is no match for ${s.pat}`, `E486: Pattern not found: ${s.pat}`)
  }
  let subs = es.length, rows: number
  if (s.flags.includes('n')) {
    rows = groups(L, es).length
    v.cur.col = firstNonBlank(v.line)
    v.msg(`${subs} match${subs === 1 ? '' : 'es'} on ${rows} line${rows === 1 ? '' : 's'}`)
    return s.next
  }
  if (!v.quiet) { v.setJump(); v.win.prevPc = lastPlace(L, es) }
  const report = () => {
    if (v.globalSubs) { v.globalSubs.subs += subs; v.globalSubs.rows += rows } else if (subs > 2) v.msg(`${subs} substitution${subs === 1 ? '' : 's'} on ${rows} line${rows === 1 ? '' : 's'}`)
  }
  if (s.flags.includes('c')) {
    const r = yield* confirm(v, es, s.rep)
    subs = r.subs; rows = r.rows
    report()
    return s.next
  }
  if (s.pat === '\\n' && !s.rep) {
    // Neovim turns this into a join
    const n = Math.min(to + 2, L.length) - from
    v.cur = { row: from, col: 0 }
    join(v, from, n, false)
    subs = n - 1; rows = 1
    report()
    return s.next
  }
  const gs = groups(L, es)
  rows = gs.length
  let delta = 0, uline: typeof v.buf.uline | undefined
  for (const g of gs) {
    const row = g.row + delta
    v.cur = { row, col: 0 }
    v.buf.splice(row, g.rows, g.out, v.cur)
    uline === undefined ? uline = v.buf.uline : v.buf.uline = uline // U restores the first line only
    delta += g.out.length - g.rows
    v.cur.row = row + g.out.length - 1
  }
  const b = v.buf, change = b.lines.length - L.length
  b.marks.set('[', { row: from, col: 0 }); b.marks.set(']', { row: Math.max(from, Math.min(b.lines.length - 1, to + change)), col: 0 }); b.marks.set('.', { row: gs[0].row, col: 0 })
  v.cur.col = firstNonBlank(v.line)
  if (v.buf.lines.length !== L.length) v.moreLines(v.buf.lines.length - L.length)
  report()
  return s.next
}
/** The c flag: ask about every match. */
function* confirm(v: Vim, es: Edit[], rep: string): Gen<{ subs: number; rows: number }> {
  let shift = 0, subs = 0, all = false, k = 'y'
  const rows = new Set<number>(), clean = !v.buf.modified
  for (const e of es) {
    const s = e.s + shift, t = e.e + shift, L = v.buf.lines
    const pos = (n: number) => { let row = 0; while (row < L.length - 1 && n > L[row].length) n -= L[row++].length + 1; return { row, col: n } }
    const a = pos(s), b = pos(t), m: Match = { ...a, end: b }
    if (!all) {
      v.cur = at(a); v.shown = m
      v.showModified = !clean || [...rows].some(r => r !== a.row)
      v.cmdl = { type: '', text: `replace with ${rep}? (y)es/(n)o/(a)ll/(q)uit/(l)ast/scroll up(^E)/down(^Y)`, pos: 0, prompt: true }
      v.cmdl.pos = v.cmdl.text.length
      for (;;) {
        v.fixView()
        k = yield* v.key()
        if (k === '<C-e>') { v.win.top++; continue }
        if (k === '<C-y>') { v.win.top = Math.max(0, v.win.top - 1); continue }
        if (['y', 'n', 'a', 'q', 'l', '<Esc>', '<C-c>'].includes(k)) break
      }
      v.cmdl = null; v.shown = null; v.showModified = true
    }
    if (k === 'q' || k === '<Esc>' || k === '<C-c>') break
    if (k === 'n') continue
    if (k === 'a') all = true
    const text = L[a.row].slice(0, a.col) + e.text + (L[b.row] ?? '').slice(b.col), out = text.split('\n')
    v.cur = { row: a.row, col: 0 }
    v.buf.splice(a.row, b.row - a.row + 1, out, v.cur)
    v.cur = { row: a.row + out.length - 1, col: 0 }
    shift += e.text.length - (e.e - e.s); subs++; rows.add(a.row)
    if (k === 'l') break
  }
  v.cur.row = Math.min(v.cur.row, v.buf.lines.length - 1)
  if (k === 'y' || k === 'a' || k === 'l') v.cur.col = firstNonBlank(v.line)
  v.clearMsg()
  return { subs, rows: rows.size }
}

/** What the text will look like once the command being typed is run ('inccommand'). */
export function previewSubstitute(v: Vim, text: string): { lines: string[]; hits: Match[]; changed: boolean; /** Where the status line says the cursor is. */ at?: Pos } | null {
  try {
    const r = parseRange(v, text, v.cur.row), m = /^\s*(?:s|su|sub|subs|substitute)([^\w\s"|\\&].*)$/s.exec(r.rest)
    if (!m || m[1].length < 2) return null
    const s = parseSub(v, m[1].replace(/\|.*$/s, '')), L = v.buf.lines
    const re = compile(v, (s.flags.includes('i') ? '\\c' : s.flags.includes('I') ? '\\C' : '') + s.pat)
    if (!s.full || s.flags.includes('n') || s.rep.startsWith('\\=')) {
      const hits = allMatches(L, re).filter(h => h.row >= r.from && h.row <= r.to), row = hits.at(-1)?.row
      return { lines: L, hits, changed: false, at: hits.find(h => h.row >= v.cur.row) ?? hits.find(h => h.row === row) }
    }
    const gs = groups(L, edits(L, r.from, r.to, re, s.rep, s.flags.includes('g'))), lines = [...L], hits: Match[] = []
    let delta = 0
    for (const g of gs) {
      const row = g.row + delta
      lines.splice(row, g.rows, ...g.out)
      const pos = (n: number) => { let k = 0; while (n > g.out[k].length) n -= g.out[k++].length + 1; return { row: row + k, col: n } }
      for (const [a, b] of g.hits) hits.push({ ...pos(a), end: pos(b) })
      delta += g.out.length - g.rows
    }
    const last = hits.at(-1)
    return { lines, hits, changed: hits.length > 0, at: hits.find(h => h.row >= v.cur.row) ?? (last && { row: last.end.row, col: 0 }) }
  } catch { return null }
}
