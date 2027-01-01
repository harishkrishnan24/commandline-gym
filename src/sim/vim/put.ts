/** p and P. Follows do_put() in Vim's source. */
import { at, firstNonBlank } from './buffer.ts'
import { blockPart, clamp } from './operators.ts'
import { vlen, vstart } from './cols.ts'
import { advance } from './motions.ts'
import type { Reg } from './registers.ts'
import { Fail, type Cmd, type Put } from './types.ts'
import type { Vim } from './vim.ts'

export const needReg = (v: Vim, name: string): Reg => {
  const r = v.regs.get(name)
  if (!r) throw new Fail(name ? `Register ${name} is empty` : 'There is nothing to put yet: delete or yank something first', `E353: Nothing in register ${name || '"'}`)
  return r
}
export function put(v: Vim, c: Cmd, r: Reg, dir: 1 | -1, o: Put = {}) {
  const b = v.buf, n = c.n, before = b.empty ? 0 : b.lines.length
  const text = r.text, type = o.line ? 'V' : r.type
  let { row, col } = v.cur
  if (type === 'V') {
    if (o.split) {
      const l = b.lines[row], k = dir === 1 && col < l.length ? col + 1 : col
      b.splice(row, 1, [l.slice(0, k), l.slice(k)], v.cur)
      dir = 1
    }
    if (o.fwd) { row = Math.min(o.fwd.row, b.lines.length - 1); dir = 1 }
    const top = dir === 1 ? row + 1 : row, lines = Array.from({ length: n }, () => text).flat()
    b.splice(top, 0, lines, v.cur)
    b.marks.set('[', { row: top, col: 0 }); b.marks.set(']', { row: top + lines.length - 1, col: 0 })
    if (o.end) v.cur = { row: Math.min(top + lines.length, b.lines.length - 1), col: 0 }
    else v.cur = { row: top, col: firstNonBlank(b.lines[top]) }
  } else if (type === '^V') {
    const ts = v.o.tabstop, line = b.lines[row]
    const w = r.width || Math.max(...text.map(t => t.length))
    let at0 = vstart(line, col, ts)
    if (dir === 1 && line !== '') at0 = vstart(line, col + 1, ts)
    const out: string[] = [], rows = Math.max(text.length, 0)
    for (let i = 0; i < rows; i++) {
      const l = b.lines[row + i] ?? '', have = vlen(l, ts)
      const p = blockPart(l, at0, at0, ts)
      const head = p.short ? l + ' '.repeat(Math.max(0, at0 - have)) : l.slice(0, p.a), rest = p.short ? '' : l.slice(p.a)
      const cell = text[i] + ' '.repeat(Math.max(0, w - vlen(text[i], ts)))
      out.push(head + cell.repeat(n - 1) + (rest === '' ? text[i] : cell) + rest)
    }
    const have = Math.min(rows, b.lines.length - row)
    b.splice(row, have, out, v.cur)
    const c0 = blockPart(out[0], at0, at0, ts).a
    b.marks.set('[', { row, col: c0 }); b.marks.set(']', { row: row + rows - 1, col: Math.max(0, c0 + w * n - 1) })
    v.cur = o.end ? { row: row + rows - 1, col: c0 + w * n } : { row, col: c0 }
  } else {
    const l = b.lines[row]
    if (dir === 1 && l !== '') col++
    const all = text.join('\n').repeat(n).split('\n'), last = all.at(-1)!
    const out = all.length === 1 ? [l.slice(0, col) + all[0] + l.slice(col)] : [l.slice(0, col) + all[0], ...all.slice(1, -1), last + l.slice(col)]
    b.splice(row, 1, out, v.cur)
    const end = { row: row + all.length - 1, col: (all.length === 1 ? col : 0) + last.length }
    b.marks.set('[', { row, col }); b.marks.set(']', { row: end.row, col: Math.max(0, end.col - 1) })
    if (o.end) v.cur = end
    else v.cur = all.length === 1 ? { row, col: Math.max(col, end.col - 1) } : { row, col }
  }
  clampEnd(v, o.end)
  v.moreLines(b.lines.length - before)
  v.emit({ t: 'put' })
}
function clampEnd(v: Vim, end?: boolean) {
  // gp may leave the cursor just past the text; at the line end Normal mode pulls it back
  void end
  clamp(v)
  void advance; void at
}
