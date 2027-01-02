/** gc: toggling comments, after Neovim's _comment.lua; and comment leaders for J. */
import { Fail } from './types.ts'
import type { Vim } from './vim.ts'
import { filetype } from './syntax.ts'

const STRINGS: Record<string, string> = {
  lua: '-- %s', sql: '-- %s', javascript: '// %s', typescript: '// %s', c: '// %s', go: '// %s', rust: '// %s', java: '// %s', python: '# %s', sh: '# %s', conf: '# %s',
  toml: '# %s', yaml: '# %s', make: '# %s', dosini: '; %s', html: '<!-- %s -->', markdown: '<!-- %s -->', css: '/* %s */', vim: '"%s',
}
const LEADERS: Record<string, RegExp> = { lua: /--+/, python: /#/, sh: /#/, conf: /#/, toml: /#/, yaml: /#/, javascript: /\/\//, typescript: /\/\//, c: /\/\//, go: /\/\//, rust: /\/\//, vim: /"/ }

export const commentString = (v: Vim) => v.buf.commentstring ?? STRINGS[filetype(v.buf.path, v.buf.lines[0])] ?? ''
/**
 * Where the text starts after a comment leader, or -1. With `anywhere` a comment later on the line counts
 * too: J only strips a leader when the line above is a comment.
 */
export function leaderEnd(v: Vim, l: string, anywhere: boolean): number {
  const re = LEADERS[filetype(v.buf.path, v.buf.lines[0])]
  if (!re) return -1
  const m = new RegExp(anywhere ? `(?:^|[ \\t])${re.source}` : `^[ \\t]*${re.source}[ \\t]*`).exec(l)
  return m ? m.index + m[0].length : -1
}
export function toggleComment(v: Vim, from: number, to: number) {
  const cs = commentString(v)
  if (!cs) { v.buf.touch(from, v.cur); throw new Fail('This kind of file has no comment style', "Option 'commentstring' is empty.") }
  const [left, right] = cs.split('%s'), L = v.buf.lines.slice(from, to + 1)
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const check = new RegExp(`^\\s*${esc(left.trim())}.*${esc(right.trim())}\\s*$`)
  let indent: string | null = null, commented = true
  for (const l of L) {
    const w = /^\s*/.exec(l)![0]
    if (w.length === l.length) continue
    if (indent === null || w.length < indent.length) indent = w
    commented &&= check.test(l)
  }
  indent ??= ''
  const un = (l: string) => {
    const m = new RegExp(`^(\\s*)${esc(left)}(.*)${esc(right)}(\\s*)$`).exec(l) ?? new RegExp(`^(\\s*)${esc(left.trim())}(.*)${esc(right.trim())}(\\s*)$`).exec(l)
    return m ? (m[2].trim() === '' ? m[2].trim() : m[1] + m[2] + m[3]) : l
  }
  const add = (l: string) => (l.trim() === '' ? indent + left.trim() + right.trim() : indent + left + l.slice(indent!.length) + right)
  v.buf.splice(from, L.length, L.map(commented && L.some(l => l.trim()) ? un : add), v.cur)
}
/** The comment block around the cursor, for the gc text object. */
export function commentBlock(v: Vim): [number, number] {
  const cs = commentString(v), [left, right] = cs.split('%s')
  const is = (r: number) => { const l = v.buf.lines[r]?.trim(); return !!cs && l !== undefined && l !== '' && l.startsWith(left.trim()) && l.endsWith(right.trim()) }
  if (!is(v.cur.row)) throw new Fail('The cursor is not on a comment')
  let a = v.cur.row, z = a
  while (is(a - 1)) a--
  while (is(z + 1)) z++
  return [a, z]
}
