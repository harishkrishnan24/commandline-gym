/** Operators: turning a motion or a selection into a region, and acting on it. */
import { at, decl, charAt, eq, firstNonBlank, inIndent, isWhite, lt, type Pos } from './buffer.ts'
import { charLen, indentLen, indentText, vend, vlen, vstart, width } from './cols.ts'
import { inComment, toggleComment, withoutLeader } from './comment.ts'
import { insert } from './insert.ts'
import { advance } from './motions.ts'
import { regText, type Reg } from './registers.ts'
import { checkSize, Fail, MAX, notYet, type Cmd, type Gen, type Region } from './types.ts'
import type { Vim } from './vim.ts'

export const operators = new Set(['d', 'c', 'y', '>', '<', 'gu', 'gU', 'g~', 'gc', 'g?', '=', '!', 'gq', 'gw', 'zf', 'g@'])

// ---- Regions
/** Region for an operator with a motion: from `from` to the cursor. */
export function motionRegion(v: Vim, c: Cmd, from: Pos): Region {
  let { incl, line } = c, block = false
  if (c.force === 'v') { incl = line ? false : !incl; line = false }
  else if (c.force === 'V') line = true
  else if (c.force === '^V') { block = true; line = false; incl = true }
  const a = c.start ?? from, b = v.cur
  let start = at(a), end = at(b)
  if (lt(end, start)) [start, end] = [end, start]
  end.col = Math.min(end.col, v.buf.lines[end.row].length)
  v.cur = at(start)
  const r: Region = { start, end, incl, line, block: null, vis: !!c.sel, force: c.force !== '', empty: false, endAdj: false, one: c.one }
  if (block) { setBlock(v, r, false); return r }
  r.empty = !line && (!incl || (c.op === 'y' && charAt(v.buf, end) === '')) && eq(start, end)
  if (!line && !incl && !c.noAdj && end.col === 0 && end.row > start.row) {
    r.endAdj = true
    end.row--
    if (inIndent(v.buf.lines[start.row], start.col)) r.line = true
    else { end.col = v.buf.lines[end.row].length; if (end.col) { end.col--; r.incl = true } }
  }
  return r
}
function setBlock(v: Vim, r: Region, eol: boolean) {
  const ts = v.o.tabstop, L = v.buf.lines, a = L[r.start.row], b = L[r.end.row]
  const l = Math.min(vstart(a, r.start.col, ts), vstart(b, r.end.col, ts))
  let rr = Math.max(vend(a, r.start.col, ts), vend(b, r.end.col, ts))
  if (eol) { rr = 0; for (let i = r.start.row; i <= r.end.row; i++) rr = Math.max(rr, vlen(L[i], ts)) }
  r.block = { l, r: rr, eol }
  const part = blockPart(a, l, rr, ts)
  r.start.col = part.a
  v.cur = at(r.start)
}
/** Region for the Visual area. Also remembers it for gv, '< and '>. */
export function visualRegion(v: Vim, c: Cmd, shown = v.visual!.mode): Region {
  const vis = v.visual!
  v.saveVisual(false, shown) // D or S on part of a line: gv selects that part again
  let start = at(vis.start), end = at(v.cur)
  if (vis.mode === 'V') start.col = 0
  if (lt(end, start)) [start, end] = [end, start]
  const eol = v.win.want === MAX
  c.vis = vis.mode
  v.visual = null
  v.cur = at(start)
  const r: Region = { start, end, incl: true, line: vis.mode === 'V', block: null, vis: true, force: false, empty: false, endAdj: false, one: false }
  const ts = v.o.tabstop, lines = end.row - start.row + 1
  if (vis.mode === '^V') setBlock(v, r, eol)
  const cols = eol ? MAX : r.block ? r.block.r - r.block.l + 1 : lines === 1 ? vend(v.buf.lines[end.row], end.col, ts) - vstart(v.buf.lines[start.row], start.col, ts) + 1 : vend(v.buf.lines[end.row], end.col, ts)
  v.visSize = { mode: vis.mode, lines, cols }
  if (r.line) { r.start.col = 0 }
  if (vis.mode === 'v' && charAt(v.buf, end) === '') {
    r.incl = false
    if (!['>', '<', 'J', 'gJ', 'gc'].includes(c.op) && end.row < v.buf.lines.length - 1) { end.row++; end.col = 0 }
  }
  r.empty = vis.mode === 'v' && !r.incl && eq(start, end)
  return r
}
/** Recreate a Visual area of the remembered size at the cursor, for dot. */
export function reselect(v: Vim, size: NonNullable<Vim['visSize']>) {
  const ts = v.o.tabstop
  v.visual = { mode: size.mode, start: at(v.cur) }
  const s = vstart(v.line, v.cur.col, ts)
  v.cur.row = Math.min(v.buf.lines.length - 1, v.cur.row + size.lines - 1)
  if (size.mode === 'V') { v.win.want = s; advance(v, s); return }
  // Repeating v$ from the third column on, Neovim adds past the largest column and lands in the first one
  const w = size.cols === MAX ? (size.mode === 'v' && size.lines <= 1 && s > 1 ? 0 : MAX) : size.mode === 'v' && size.lines > 1 ? size.cols : s + size.cols - 1
  v.win.want = w
  advance(v, w)
}
/** The part of a line inside a block, and the spaces left behind when a tab is cut in two. */
export function blockPart(l: string, L: number, R: number, ts: number) {
  let pos = 0, i = 0
  const w = (k: number) => width(l.slice(k, k + charLen(l, k)), pos, ts)
  while (i < l.length && pos + w(i) <= L) { pos += w(i); i += charLen(l, i) }
  if (i >= l.length) return { a: l.length, b: l.length, text: '', keep: '', short: pos < L, cols: pos }
  const a = i
  let text = '', keep = 0
  if (pos < L) { const e = pos + w(i) - 1; keep = L - pos; text = ' '.repeat(Math.min(e, R) - L + 1); if (e > R) keep += e - R; pos = e + 1; i += charLen(l, i) }
  while (i < l.length && pos <= R) {
    const n = charLen(l, i), e = pos + w(i) - 1
    if (e > R) { text += ' '.repeat(R - pos + 1); keep += e - R } else text += l.slice(i, i + n)
    pos = e + 1; i += n
  }
  return { a, b: i, text, keep: ' '.repeat(keep), short: false, cols: pos }
}

// ---- Reading and removing text
export function regionReg(v: Vim, r: Region): Reg {
  const L = v.buf.lines, { start: s, end: e } = r
  if (r.line) return { type: 'V', text: L.slice(s.row, e.row + 1), width: 0 }
  if (r.block) {
    const b = r.block
    return { type: '^V', text: L.slice(s.row, e.row + 1).map(l => { const p = blockPart(l, b.l, b.r, v.o.tabstop); return p.short ? ' '.repeat(b.r - b.l + 1) : p.text }), width: b.r - b.l + 1 - (b.eol && b.r > b.l ? 1 : 0) }
  }
  const stop = e.col + (r.incl ? charLen(L[e.row], e.col) : 0)
  if (s.row === e.row) return { type: 'v', text: [L[s.row].slice(s.col, stop)], width: 0 }
  const text = [L[s.row].slice(s.col), ...L.slice(s.row + 1, e.row), L[e.row].slice(0, stop)]
  // "If the deleted region ends in column one it is linewise", see :help exclusive-linewise
  if (s.col === 0 && !r.incl && !r.vis && e.col === 0) return { type: 'V', text: text.slice(0, -1), width: 0 }
  return { type: 'v', text, width: 0 }
}
function yank(v: Vim, c: Cmd, r: Region) {
  if (c.reg === '_') return
  const reg = regionReg(v, r)
  v.regs.set(c.reg || '0', reg)
  const n = reg.text.length, into = c.reg && c.reg !== '"' ? ` into "${c.reg}` : ''
  if (n > 2) v.info(r.block ? `block of ${n} lines yanked${into}` : `${n} lines yanked${into}`)
  const end = r.line ? { row: r.end.row, col: MAX } : at(r.end)
  if (!r.line && !r.block && !r.incl) decl(v.buf, end)
  v.buf.marks.set('[', r.line ? { row: r.start.row, col: 0 } : at(r.start)); v.buf.marks.set(']', end)
  const e = r.line ? Math.max(0, v.buf.lines[r.end.row].length - 1) : Math.max(0, r.end.col - (r.incl ? 0 : 1))
  v.emit({ t: 'yank', row: v.screenRow(r.start.row), s: [r.start.row, r.line ? 0 : r.start.col], e: [r.end.row, e], line: r.line })
}
/** Delete a region and fill the registers. Returns false when there was nothing to delete. */
export function remove(v: Vim, c: Cmd, r: Region, change = false): boolean {
  const b = v.buf, L = b.lines, { start: s, end: e } = r, n = e.row - s.row + 1
  if (b.empty) return true
  if (r.empty) { b.touch(s.row, v.cur); return true }
  if (!r.line && !r.vis && !r.force && n > 1 && !change) {
    const rest = L[e.row].slice(e.col + (r.incl ? charLen(L[e.row], e.col) : 0))
    if (/^[ \t]*$/.test(rest) && inIndent(L[s.row], s.col)) r.line = true
  }
  const nothing = !r.line && n === 1 && L[s.row] === ''
  if (nothing && !change) return true
  const reg = regionReg(v, r)
  if (c.reg !== '_') {
    const named = c.reg !== '' && c.reg !== '"'
    if (named) v.regs.set(c.reg, reg)
    if (r.line || n > 1 || r.one) v.regs.shift(reg, !/[A-Z]/.test(c.reg))
    if (!named && !r.line && n === 1) v.regs.set('-', reg)
  }
  if (nothing) { b.touch(s.row, v.cur); return true }
  const scr = v.screenPos({ row: s.row, col: r.line ? 0 : s.col })
  if (r.block) {
    b.splice(s.row, n, L.slice(s.row, e.row + 1).map(l => { const p = blockPart(l, r.block!.l, r.block!.r, v.o.tabstop); return l.slice(0, p.a) + p.keep + l.slice(p.b) }), v.cur)
    v.cur = { row: s.row, col: s.col + blockPart(L[s.row], r.block.l, r.block.r, v.o.tabstop).keep.length }
    b.marks.set('.', at(s))
  } else if (r.line) {
    if (change) {
      const keep = v.o.autoindent ? L[s.row].slice(0, indentLen(L[s.row])) : ''
      // The other lines go first, which decides where undo puts the cursor
      if (n > 1) b.splice(s.row + 1, n - 1, [], { row: s.row + 1, col: v.cur.col })
      b.splice(s.row, 1, [keep], v.cur)
      v.cur = { row: s.row, col: keep.length }
    } else {
      b.splice(s.row, n, [], v.cur)
      b.forgetLine()
      v.cur = { row: Math.min(s.row, b.lines.length - 1), col: 0 }
      v.cur.col = firstNonBlank(v.line)
    }
  } else {
    const stop = e.col + (r.incl ? charLen(L[e.row], e.col) : 0)
    b.splice(s.row, n, [L[s.row].slice(0, s.col) + L[e.row].slice(stop)], v.cur)
    v.cur = at(s)
    b.marks.set('.', n > 1 ? { row: s.row + 1, col: 0 } : at(s))
  }
  b.marks.set('[', at(s)); b.marks.set(']', { row: Math.min(s.row, b.lines.length - 1), col: r.line ? 0 : s.col })
  v.lessLines(L.length - (b.empty ? 0 : b.lines.length))
  v.emit({ t: 'delete', text: regText(reg), ...scr })
  return true
}

// ---- Changing lines in place
/** Apply `f` to the characters of a region. */
/** Change the text inside a block. r also replaces the part of a tab that the block covers, and leaves spaces for the rest. */
function blockText(l: string, L: number, R: number, ts: number, f: (s: string) => string, whole: boolean) {
  const p = blockPart(l, L, R, ts)
  if (whole || !l.slice(p.a, p.b).includes('\t')) return l.slice(0, p.a) + f(l.slice(p.a, p.b)) + l.slice(p.b)
  const from = vstart(l, p.a, ts), to = vlen(l.slice(0, p.b), ts), end = Math.min(to, R + 1)
  return l.slice(0, p.a) + ' '.repeat(Math.max(0, L - from)) + f(' '.repeat(end - Math.max(L, from))) + ' '.repeat(to - end) + l.slice(p.b)
}
function mapText(v: Vim, r: Region, f: (s: string) => string, report = true) {
  const L = v.buf.lines, s = r.line ? { row: r.start.row, col: 0 } : r.start
  if (r.empty) {
    // Neovim looks one character back for the end, and so still changes text at the start of a line
    if (s.col) return
    r = { ...r, incl: false, end: { row: s.row, col: s.row ? L[s.row].length : charLen(L[0], 0) } }
  }
  const out = L.slice(s.row, r.end.row + 1).map((l, i) => {
    if (r.block) { return blockText(l, r.block.l, r.block.r, v.o.tabstop, f, report) }
    const a = i === 0 ? s.col : 0, z = r.line || s.row + i < r.end.row ? l.length : r.end.col + (r.incl ? charLen(l, r.end.col) : 0)
    return l.slice(0, a) + f(l.slice(a, z)) + l.slice(z)
  })
  const i = out.findIndex((l, i) => l !== L[s.row + i])
  if (i < 0) { if (report) v.buf.touch(s.row, v.cur); else v.buf.splice(s.row, 1, [L[s.row]], v.cur) }
  else { v.buf.splice(s.row, out.length, out, v.cur); if (!r.line && i === 0) v.buf.marks.set('.', at(s)) }
  const end = r.line ? { row: r.end.row, col: Math.max(0, L[r.end.row].length - 1) } : at(r.end)
  if (!r.line && !r.block && !r.incl) decl(v.buf, end)
  v.buf.marks.set('[', at(s)); v.buf.marks.set(']', end)
  if (report && out.length > 2) v.msg(`${out.length} lines changed`)
}
export const swapCase = (s: string) => [...s].map(c => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join('')
const rot13 = (s: string) => s.replace(/[a-z]/gi, c => String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() < 'n' ? 13 : -13)))
const upper = (s: string) => [...s].map(c => (c === 'ß' ? 'ẞ' : c.toUpperCase())).join('')

export function shiftLine(v: Vim, l: string, dir: 1 | -1, times: number): string {
  const i = indentLen(l), now = vstart(l, i, v.o.tabstop)
  return indentText(Math.max(0, now + dir * times * (v.o.shiftwidth || v.o.tabstop)), v.o.expandtab, v.o.tabstop) + l.slice(i)
}
/** White space from one screen column to another, with tabs where they fit. */
function gap(from: number, to: number, et: boolean, ts: number) {
  let out = ''
  for (let n = from; !et && (n = n - (n % ts) + ts) <= to; from = n) out += '\t'
  return out + ' '.repeat(to - from)
}
function shift(v: Vim, r: Region, dir: 1 | -1, times: number) {
  const L = v.buf.lines, s = r.start.row, n = r.end.row - s + 1, by = times * (v.o.shiftwidth || v.o.tabstop), ts = v.o.tabstop
  if (dir === 1) checkSize(by * n)
  v.buf.splice(s, n, L.slice(s, s + n).map(l => {
    if (!r.block) return l === '' ? l : shiftLine(v, l, dir, times)
    const p = blockPart(l, r.block.l, r.block.r, ts)
    if (p.a >= l.length) return l
    let e = p.a
    while (isWhite(l[e] ?? '')) e++
    const from = vstart(l, p.a, ts), to = vstart(l, e, ts)
    if (dir === 1) {
      // The white space in front of the block is written anew too
      let a = p.a
      while (a > 0 && isWhite(l[a - 1])) a--
      return l.slice(0, a) + gap(vstart(l, a, ts), to + by, v.o.expandtab, ts) + l.slice(e)
    }
    return l.slice(0, p.a) + ' '.repeat(Math.max(0, to - from - by)) + l.slice(e)
  }), v.cur)
  v.cur = r.block ? at(r.start) : { row: s, col: 0 }
  v.buf.marks.set('.', { row: s, col: 0 })
  v.buf.marks.set('[', at(r.start)); v.buf.marks.set(']', { row: r.end.row, col: Math.max(0, v.buf.lines[r.end.row].length - 1) })
  if (n > 2) v.msg(`${n} lines ${dir === 1 ? '>' : '<'}ed ${times} time${times === 1 ? '' : 's'}`)
}
/** J and gJ: join `n` lines starting at `row`. */
export function join(v: Vim, row: number, n: number, space: boolean) {
  const L = v.buf.lines
  let out = L[row], col = 0, last = out.at(-1) ?? '', comment = inComment(v, out)
  for (let i = 1; i < n; i++) {
    let t = L[row + i]
    const was = comment
    comment = inComment(v, t)
    if (was) t = withoutLeader(v, t)
    if (space) {
      t = t.replace(/^[ \t]+/, '')
      col = out.length
      if (t !== '' && t[0] !== ')' && out !== '') {
        if (last !== ' ' && last !== '\t') out += ' '
      }
      last = t.at(-1) ?? ''
    } else col = out.length
    out += t
  }
  v.buf.splice(row, n, [out], v.cur)
  v.cur = { row, col: Math.min(col, Math.max(0, out.length - 1)) }
  v.buf.marks.set('[', { row, col: L[row].length }); v.buf.marks.set(']', { row, col: out.length })
  if (n > 1) v.buf.marks.set('.', { row: row + 1, col: 0 })
}

// ---- Running an operator
export function* applyOp(v: Vim, c: Cmd, r: Region): Gen {
  if (v.buf.empty && c.op !== 'c' && c.op !== 'y') return v.buf.newStep(v.cur)
  const shown = v.before, want = c.old, b = v.buf, last = b.visual, stays = last && eq(last.end, v.cur)
  if (c.op !== 'y') v.setDot(c, r.vis)
  const keepCol = () => { if (r.line && !r.endAdj) advance(v, want) }
  switch (c.op) {
    case 'y': yank(v, c, r); if (r.vis && stays) c.want = false; break
    case 'd':
      if (!remove(v, c, r)) break
      clamp(v)
      keepCol()
      break
    case 'c': {
      const first = at(r.start), line = r.line
      const before = r.block ? b.lines.slice(r.start.row, r.end.row + 1) : []
      if (!b.empty) { if (r.empty) b.touch(r.start.row, v.cur); else remove(v, c, r, true) }
      const col = v.cur.col, row = first.row, l0 = b.lines[row], count = b.lines.length
      v.told = v.message === shown ? null : v.message
      const done = yield* insert(v, { ai: line && v.o.autoindent })
      if (v.told && !v.message) v.message = v.told // such as "3 fewer lines"
      if (r.block && before.length > 1 && done === '<Esc>' && b.lines.length === count) {
        const text = b.lines[row].slice(col, col + b.lines[row].length - l0.length)
        if (text) for (let i = 1; i < before.length; i++) {
          const p = blockPart(before[i], r.block.l, r.block.r, v.o.tabstop), t = b.lines[row + i]
          if (!p.short) b.splice(row + i, 1, [t.slice(0, p.a + p.keep.length) + text + t.slice(p.a + p.keep.length)], v.cur)
        }
      }
      break
    }
    case '>': case '<': shift(v, r, c.op === '>' ? 1 : -1, r.vis ? c.n : 1); if (!r.block) advance(v, r.line ? want : v.win.want); break
    case 'gu': mapText(v, r, s => s.toLowerCase()); break
    case 'gU': mapText(v, r, upper); break
    case 'g~': mapText(v, r, swapCase); break
    case 'g?': mapText(v, r, rot13); break
    case 'r': mapText(v, r, s => [...s].map(() => c.arg).join(''), false); if (r.line) v.cur.col = 0; break
    case 'gc': toggleComment(v, r.start.row, r.end.row); break
    case 'J': case 'gJ': {
      const n = Math.max(2, r.end.row - r.start.row + 1)
      if (r.start.row + n > b.lines.length) throw new Fail('There is no line below to join')
      join(v, r.start.row, n, c.op === 'J')
      break
    }
    default: throw notYet(c.op)
  }
  clamp(v)
}
export function clamp(v: Vim) {
  v.cur.row = Math.max(0, Math.min(v.cur.row, v.buf.lines.length - 1))
  const max = v.visual || v.mode === 'i' || v.mode === 'R' ? v.line.length : Math.max(0, v.line.length - 1)
  v.cur.col = Math.max(0, Math.min(v.cur.col, max))
}
/** I and A on a block: type once, repeat on every line. */
export function* blockInsert(v: Vim, c: Cmd, r: Region, append: boolean): Gen {
  const b = v.buf, blk = r.block!, ts = v.o.tabstop, row = r.start.row, rows = r.end.row - row + 1
  v.setDot(c, true)
  /** Column for the text on a line, and the line padded so that it reaches there; null to skip it. */
  const place = (l: string): { l: string; col: number } | null => {
    const p = blockPart(l, blk.l, blk.r, ts)
    if (!append) return p.short ? null : { l, col: p.a }
    if (blk.eol) return { l, col: l.length }
    if (vlen(l, ts) <= blk.r) { const s = l + ' '.repeat(blk.r + 1 - vlen(l, ts)); return { l: s, col: s.length } }
    return { l, col: p.b }
  }
  const first = place(v.line) ?? { l: v.line, col: v.line.length }
  const orig = b.lines.slice(row, row + rows)
  if (first.l !== v.line) b.splice(row, 1, [first.l], v.cur)
  v.cur = { row, col: first.col }
  const count = b.lines.length, len = first.l.length
  const done = yield* insert(v, { count: c.n })
  const now = b.lines[row]
  if (done === '<Esc>' && b.lines.length === count && now.length > len) {
    const text = now.slice(first.col, first.col + now.length - len)
    for (let i = 1; i < rows; i++) { const p = place(orig[i]); if (p) b.splice(row + i, 1, [p.l.slice(0, p.col) + text + p.l.slice(p.col)], v.cur) }
    v.cur = { row, col: append ? Math.min(first.col, r.start.col) : first.col }
  }
  clamp(v)
}
