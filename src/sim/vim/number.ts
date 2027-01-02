/** Ctrl-A and Ctrl-X */
import { at } from './buffer.ts'
import { blockPart } from './operators.ts'
import { Fail, type Cmd, type Region } from './types.ts'
import type { Vim } from './vim.ts'

/** Find the number at or after `col` (not past `end`) and add to it. Returns the new line and the column of its last digit. */
function bump(l: string, col: number, by: number, from = 0, end = l.length, visual = false): { l: string; last: number } | null {
  for (const m of l.slice(0, end).matchAll(/0[xX][0-9a-fA-F]+|0[bB][01]+|\d+/g)) {
    let s = m.index
    const e = s + m[0].length
    if (e <= col || e <= from) continue
    let t = m[0]
    if (s < from) { t = t.slice(from - s); s = from }
    if (/^0[xXbB]./.test(t)) {
      const hex = /^0[xX]/.test(t), digits = t.slice(2), mod = 1n << 64n
      const n = (((BigInt(t) + BigInt(by)) % mod) + mod) % mod
      let out = n.toString(hex ? 16 : 2)
      if (hex && /[A-F]/.test(digits.replace(/[^a-fA-F]/g, '').slice(-1))) out = out.toUpperCase()
      out = t.slice(0, 2) + out.padStart(digits.length, '0')
      return { l: l.slice(0, s) + out + l.slice(e), last: s + out.length - 1 }
    }
    const neg = s > from && l[s - 1] === '-' && !(visual && s - 1 < from)
    if (neg) s--
    const n = (neg ? -1n : 1n) * BigInt(t) + BigInt(by), abs = (n < 0n ? -n : n).toString()
    const zeros = t.length > 1 && t[0] === '0' ? abs.padStart(t.length, '0') : abs
    const out = (n < 0n ? '-' : '') + zeros
    return { l: l.slice(0, s) + out + l.slice(e), last: s + out.length - 1 }
  }
  return null
}
export function addNumber(v: Vim, by: number) {
  const r = bump(v.line, v.cur.col, by)
  if (!r) v.buf.touch(v.cur.row, v.cur)
  if (!r) throw new Fail('There is no number here or further right on this line')
  v.buf.splice(v.cur.row, 1, [r.l], v.cur)
  v.buf.marks.set('.', { row: v.cur.row, col: 0 })
  v.cur.col = r.last
}
/** On a selection: the first number of every line. `steps` adds one more each time (g Ctrl-A). */
export function blockNumbers(v: Vim, c: Cmd, r: Region, by: number, steps: boolean) {
  let k = 1, hit = false
  const out = v.buf.lines.slice(r.start.row, r.end.row + 1).map((l, i) => {
    const p = r.block && blockPart(l, r.block.l, r.block.r, v.o.tabstop), row = r.start.row + i
    const a = p ? p.a : !r.line && row === r.start.row ? r.start.col : 0, z = p ? p.b : !r.line && row === r.end.row ? r.end.col + 1 : l.length
    const b = bump(l, a, steps ? by * k : by, a, z, true)
    if (!b) return l
    k++; hit = true
    return b.l
  })
  v.setDot(c, true)
  if (k > 3) v.msg(`${k - 1} lines changed`)
  if (hit) v.buf.splice(r.start.row, out.length, out, v.cur)
  v.cur = at(r.start)
}
