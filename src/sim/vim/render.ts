/** Drawing: line numbers, text, status line and the bottom line. */
import { Screen } from '../screen.ts'
import { showCtl } from '../keys.ts'
import { lt, type Pos } from './buffer.ts'
import { charLen, vend, vlen, vstart, width } from './cols.ts'
import { previewSubstitute } from './substitute.ts'
import { shortName } from './files.ts'
import { onTab } from './motions.ts'
import { allMatches, compile, type Match } from './search.ts'
import { filetype, highlight } from './syntax.ts'
import { MAX } from './types.ts'
import type { Vim } from './vim.ts'

const HIT_ENTER = 'Press ENTER or type command to continue'

export function draw(v: Vim, cols: number, rows: number): Screen {
  const s = new Screen(cols, rows), w = v.win, h = Math.max(1, rows - 2), { o } = v
  w.cols = cols; w.height = h
  const gutter = w.gutter = o.number || o.relativenumber ? Math.max(4, String(v.buf.lines.length).length + 1) : 0
  w.width = Math.max(1, cols - gutter)
  v.fixView()
  const sub = v.cmdl?.type === ':' ? previewSubstitute(v, v.cmdl.text) : null
  const lines = sub?.lines ?? v.buf.lines, syn = highlight(filetype(v.buf.path, lines[0]), lines), ts = o.tabstop
  const marks = sub?.hits ?? matches(v, lines), selected = selection(v)
  const byRow = new Map<number, Match[]>()
  for (const m of marks) for (let r = Math.max(m.row, w.top); r <= Math.min(m.end.row, w.top + h); r++) { const a = byRow.get(r); if (a) a.push(m); else byRow.set(r, [m]) }
  const isCur = (m: Match) => (v.shown ? m.row === v.shown.row && m.col === v.shown.col : !sub && !lt(v.cur, m) && lt(v.cur, m.end))

  let y = 0
  for (let r = w.top; r < lines.length && y < h; r++) {
    const l = lines[r]
    if (gutter) {
      const rel = Math.abs(r - v.cur.row), here = r === v.cur.row
      const n = o.relativenumber && !here ? String(rel) : o.relativenumber && !o.number ? '0' : String(r + 1)
      s.put(0, y, o.relativenumber && o.number && here ? n.padEnd(gutter - 1) : n.padStart(gutter - 1), here ? 'nr-cur' : 'nr')
    }
    const hits = byRow.get(r) ?? [], trail = l.trimEnd().length
    const styleAt = (i: number, vc: number, base: string) => {
      let st = base
      const p: Pos = { row: r, col: i }
      const m = hits.find(x => !lt(p, x) && lt(p, x.end))
      if (m) st += isCur(m) ? ' match-cur' : ' match'
      if (selected(r, i, vc)) st += ' sel'
      return st.trim()
    }
    let vc = 0
    const put = (c: string, st: string) => {
      const x = o.wrap ? vc % w.width : vc - w.left, yy = o.wrap ? y + Math.floor(vc / w.width) : y
      if (x >= 0 && x < w.width && yy < h) s.cells[yy][gutter + x] = { c, s: st }
      vc++
    }
    for (let i = 0; i < l.length;) {
      const n = charLen(l, i), c = l.slice(i, i + n), cw = width(c, vc, ts), st = (b: string) => styleAt(i, vc, b)
      if (c === '\t') { const a = st(o.list ? 'dim' : ''); for (let k = 0; k < cw; k++) put(o.list && k === 0 ? '>' : ' ', a) }
      else if (cw === 2 && c.charCodeAt(0) <= 127) { const a = st('dim'), t = showCtl(c); put(t[0], a); put(t[1] ?? ' ', a) }
      else if (o.list && ((c === ' ' && i >= trail) || c === '\u00a0')) put(c === ' ' ? '-' : '+', st('dim'))
      else { put(c, st(syn[r]?.[i] ?? '')); if (cw === 2) put('', st('')) }
      i += n
    }
    if (selected(r, l.length, vc)) put(' ', 'sel')
    y += o.wrap ? Math.max(1, Math.ceil(vlen(l, ts) / w.width)) : 1
  }
  for (; y < h; y++) s.put(0, y, '~', 'tilde')

  status(v, s, rows - 2, lines, !!sub?.changed, sub?.at ?? (v.cmdl && !v.cmdl.prompt && v.shown ? v.shown : v.cur))
  bottom(v, s, rows - 1)
  if (v.more) return pager(v, s)
  if (!s.cursor) {
    const vc = cursorCol(v)
    let cy = v.cur.row - w.top
    if (o.wrap) { cy = Math.floor(vc / w.width); for (let r = w.top; r < v.cur.row; r++) cy += Math.max(1, Math.ceil(vlen(v.buf.lines[r], ts) / w.width)) }
    s.cursor = { x: Math.min(cols - 1, gutter + (o.wrap ? vc % w.width : vc - w.left)), y: Math.min(h - 1, cy), shape: v.cursorShape() }
    if (v.waiting) s.cells[s.cursor.y][s.cursor.x] = { c: v.waiting.mark, s: 'dim' }
  }
  return s
}
/** Screen column of the cursor: on the end of a tab in Normal mode, else on the first cell of a character. */
function cursorCol(v: Vim) {
  const l = v.line
  return onTab(v) && !v.o.list ? vend(l, v.cur.col, v.o.tabstop) : vstart(l, v.cur.col, v.o.tabstop)
}
function matches(v: Vim, lines: string[]): Match[] {
  if (!v.o.hlsearch && !v.shown) return []
  const c = v.cmdl
  const typing = c && (c.type === '/' || c.type === '?') && v.o.incsearch ? c.text : ''
  if (c?.prompt && v.shown) return [v.shown]
  if (typing ? !v.shown : !v.hl || !v.search) return []
  try {
    const re = typing ? compile(v, splitAt(typing, c!.type)) : compile(v, v.search!.pat, v.search!.noScs)
    return v.o.hlsearch ? allMatches(lines, re) : v.shown ? [v.shown] : []
  } catch { return [] }
}
const splitAt = (t: string, d: string) => { for (let i = 0; i < t.length; i++) { if (t[i] === '\\') i++; else if (t[i] === d) return t.slice(0, i) } return t }

function selection(v: Vim): (row: number, col: number, vc: number) => boolean {
  const s = v.visual
  if (!s) return () => false
  const [a, b] = lt(v.cur, s.start) ? [v.cur, s.start] : [s.start, v.cur], ts = v.o.tabstop, L = v.buf.lines
  if (s.mode === 'V') return (r, c) => r >= a.row && r <= b.row && (c < L[r].length || L[r] === '')
  if (s.mode === 'v') return (r, c) => !lt({ row: r, col: c }, a) && !lt(b, { row: r, col: c })
  const l = Math.min(vstart(L[a.row], a.col, ts), vstart(L[b.row], b.col, ts)), r1 = v.win.want === MAX ? MAX : Math.max(vend(L[a.row], a.col, ts), vend(L[b.row], b.col, ts))
  return (r, c, vc) => r >= a.row && r <= b.row && vc >= l && vc <= r1 && c < L[r].length
}
/** `lines` and `changed` come from the preview while a :s is being typed. */
function status(v: Vim, s: Screen, y: number, lines: string[], changed: boolean, cur: Pos) {
  const b = v.buf, w = v.win, l = lines[cur.row] ?? '', n = b.lines.length, mod = changed || (b.modified && v.showModified)
  s.fill(0, y, s.cols, 1, 'status')
  const name = (b.path ? shortName(v, b.path) : '[No Name]') + (mod || b.readonly ? ' ' : '') + (mod ? '[+]' : '') + (b.readonly ? '[RO]' : '')
  s.put(0, y, name, 'status')
  const byte = l === '' && !v.ins ? 0 : new TextEncoder().encode(l.slice(0, cur.col)).length + 1, vc = (cur === v.cur ? cursorCol(v) : vstart(l, cur.col, v.o.tabstop)) + 1
  const pos = `${b.empty ? 0 : cur.row + 1},${byte}${byte === vc ? '' : '-' + vc}`
  const all = w.top === 0 && w.bot >= n - 1
  const where = all ? 'All' : w.top === 0 ? 'Top' : w.bot >= n - 1 ? 'Bot' : `${Math.floor((w.top * 100) / (w.top + n - 1 - w.bot))}%`.padStart(3)
  const ruler = `${pos.padEnd(14)} ${where}`
  if (s.cols >= 40) s.put(s.cols - 18, y, ruler, 'status')
  else s.put(Math.max(name.length + 1, s.cols - pos.length - 1), y, pos, 'status')
}
function bottom(v: Vim, s: Screen, y: number) {
  const c = v.cmdl
  if (c) {
    const mark = v.waiting?.mark ?? '', text = showCtl(c.text.slice(0, c.pos)) + mark + showCtl(c.text.slice(c.pos)), x = c.type.length + showCtl(c.text.slice(0, c.pos)).length, off = Math.max(0, x - s.cols + 1)
    s.put(-off, y, c.type + text, 'msg')
    s.cursor = { x: x - off, y, shape: 'bar' }
    return
  }
  const rec = v.recording ? `recording @${v.recording.reg}` : ''
  const mode = v.ins ? (v.ins === 'R' ? '-- REPLACE --' : '-- INSERT --') : v.visual ? (v.ctrlO ? `-- (insert) ${VIS[v.visual.mode]} --` : `-- ${VIS[v.visual.mode]} --`) : v.ctrlO ? `-- (${v.ctrlO === 'R' ? 'replace' : 'insert'}) --` : ''
  const m = v.message
  if (m) s.put(0, y, m.text, m.kind ? `msg ${m.kind}` : 'msg')
  else s.put(0, y, mode + rec, 'msg bold')
  const show = v.waiting ? v.waiting.keys : v.visual && !v.toks.length ? (m ? '' : visualSize(v)) : v.toks.map(t => t.k).join('').replace(/<C-(.)>/g, (_, k) => '^' + k.toUpperCase())
  if (show) s.put(s.cols - 11, y, showCtl(show).slice(-10).padEnd(11), 'msg')
}
const VIS = { v: 'VISUAL', V: 'VISUAL LINE', '^V': 'VISUAL BLOCK' }
function visualSize(v: Vim): string {
  const s = v.visual!, n = Math.abs(s.start.row - v.cur.row) + 1, ts = v.o.tabstop, a = v.buf.lines[s.start.row]
  if (s.mode === '^V') {
    const l = Math.min(vstart(a, s.start.col, ts), vstart(v.line, v.cur.col, ts)), r = Math.max(vend(a, s.start.col, ts), vend(v.line, v.cur.col, ts))
    return `${n}x${v.win.want === MAX ? vlen(v.line, ts) - l + 1 : r - l + 1}`
  }
  if (s.mode === 'V' || n > 1) return String(n)
  return String(Math.abs(s.start.col - v.cur.col) + 1)
}
/** Messages that do not fit on one line push the text up, as in Neovim. */
function pager(v: Vim, s: Screen): Screen {
  const room = s.rows - 1, text = v.more!.slice(-(room - 1)), from = s.rows - text.length - 1
  s.fill(0, from - 1, s.cols, text.length + 2)
  text.forEach((m, i) => s.put(0, from + i, showCtl(m.text), m.kind ? `msg ${m.kind}` : 'msg'))
  s.put(0, s.rows - 1, HIT_ENTER, 'msg ok')
  s.cursor = { x: Math.min(s.cols - 1, HIT_ENTER.length), y: s.rows - 1, shape: 'block' }
  return s
}
