/** Line ranges in front of Ex commands: 3 . $ % 'a /pat/ ?pat? +2 -1 and , or ; between them. */
import { compile, nextMatch, splitPat } from './search.ts'
import { Fail } from './types.ts'
import type { Vim } from './vim.ts'

/** Rows are 0-based; `given` is how many addresses were typed. Row -1 stands for address 0. */
export interface Range { from: number; to: number; given: number; rest: string }

export function parseRange(v: Vim, s: string, row: number): Range {
  const last = v.buf.lines.length - 1
  let from = row, to = row, given = 0, here = row
  s = s.replace(/^[\s:]+/, '')
  const find = (c: string, from = here): number => {
    const [pat, rest] = splitPat(s.slice(1), c), p = pat || v.search?.pat
    if (!p) throw new Fail('There is no earlier pattern to reuse', 'E35: No previous regular expression')
    const m = nextMatch(v, compile(v, p), { row: from, col: c === '/' ? Infinity : -1 }, c === '/' ? 1 : -1)
    if (!m) throw new Fail(`There is no match for ${p}`, `E486: Pattern not found: ${p}`)
    s = rest ?? ''
    if (pat) v.search = { pat, dir: 1, off: '', noScs: false }
    return m.m.row
  }
  const address = (): number | null => {
    s = s.trimStart()
    let n: number | null = null
    const c = s[0], num = /^\d+/.exec(s)
    if (num) { n = Number(num[0]) - 1; s = s.slice(num[0].length) }
    else if (c === '.') { n = here; s = s.slice(1) }
    else if (c === '$') { n = last; s = s.slice(1) }
    else if (c === "'") {
      const p = s[1] ? v.getMark(s[1]) : null
      if (!p) throw new Fail(`Mark ${s[1] ?? ''} is not set`, 'E20: Mark not set')
      n = p.row; s = s.slice(2)
    } else if (c === '/' || c === '?') n = find(c)
    // Another pattern after an address is looked for from there
    while (n !== null && (s[0] === '/' || s[0] === '?')) n = find(s[0], n)
    for (let m; (m = /^\s*([+-])\s*(\d*)|^\s*(\d+)/.exec(s)) && (m[1] || n !== null);) {
      n = (n ?? here) + (m[3] ? Number(m[3]) : (m[1] === '-' ? -1 : 1) * Number(m[2] || 1))
      s = s.slice(m[0].length)
    }
    return n
  }
  if (/^\s*%/.test(s)) { from = 0; to = last; given = 2; s = s.trimStart().slice(1) }
  else for (;;) {
    const a = address()
    s = s.trimStart()
    const sep = s[0] === ',' || s[0] === ';' ? s[0] : ''
    if (a !== null || sep) { from = to; to = a ?? here; given++; if (given === 1) from = to }
    if (!sep) break
    if (sep === ';') here = to
    s = s.slice(1)
    if (!/^\s*[\d.$'/?+\-,;]/.test(s)) { from = to; to = here; given++; break }
  }
  return { from, to, given, rest: s }
}
/** Check a range before it is used. */
export function checkRange(v: Vim, r: Range, zero = false) {
  const last = v.buf.lines.length - 1
  if (r.from < (zero ? -1 : 0) && r.given) { if (r.from < -1) throw new Fail('That range is outside the file', 'E16: Invalid range'); r.from = 0; if (r.to < 0) r.to = 0 }
  if (r.to > last || r.from > last) throw new Fail(`The file has only ${last + 1} line${last ? 's' : ''}`, 'E16: Invalid range')
}
