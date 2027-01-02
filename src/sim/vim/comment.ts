/** gc: toggling comments, after Neovim's _comment.lua; and comment leaders for J. */
import { Fail } from './types.ts'
import type { Vim } from './vim.ts'
import { filetype } from './syntax.ts'

const STRINGS: Record<string, string> = {
  lua: '-- %s', sql: '-- %s', javascript: '// %s', typescript: '// %s', c: '// %s', go: '// %s', rust: '// %s', java: '// %s', python: '# %s', sh: '# %s', conf: '# %s',
  toml: '# %s', yaml: '# %s', make: '# %s', dosini: '; %s', html: '<!-- %s -->', markdown: '<!-- %s -->', css: '/* %s */', vim: '"%s',
}
/** 'comments' as Neovim sets it for each kind of file: flags, a colon and the leader. Used by J. */
const C = 's1:/*,mb:*,ex:*/,://', PLAIN = C + ',b:#,:%,:XCOMM,n:>,fb:-,fb:•'
const LEADERS: Record<string, string> = {
  text: 'fb:-,fb:*,n:>', markdown: 'fb:*,fb:-,fb:+,n:>', json: '', javascript: C, typescript: C, c: C + ',:///', go: C, rust: C + ',:///,://!', java: PLAIN, css: 's1:/*,mb:*,ex:*/', sql: 's1:/*,mb:*,ex:*/,:--,://',
  sh: 'b:#', python: 'b:#,fb:-', lua: ':---,:--', yaml: ':#', toml: ':#', conf: ':#', make: 'b:#', dosini: ':;,:#', vim: ':"', html: 's:<!--,e:-->',
}
const leaders = (v: Vim) => (LEADERS[filetype(v.buf.path, v.buf.lines[0])] ?? PLAIN).split(',').filter(Boolean).map(x => { const i = x.indexOf(':'); return { flags: x.slice(0, i), text: x.slice(i + 1) } })
export const commentString = (v: Vim) => v.buf.commentstring ?? STRINGS[filetype(v.buf.path, v.buf.lines[0])] ?? ''
const blankAt = (l: string, i: number) => i >= l.length || /[ \t]/.test(l[i])
/** Does the line hold a comment that goes on to its end? Follows get_last_leader_offset(): a leader counts anywhere. */
export function inComment(v: Vim, l: string): boolean {
  const all = leaders(v)
  for (let i = l.length - 1; i >= 0; i--) for (const { flags, text } of all) {
    if (!l.startsWith(text, i) || (flags.includes('b') && !blankAt(l, i + text.length))) continue
    if (flags.includes('m') && /[^ \t]/.test(l.slice(0, i))) continue
    return !flags.includes('e')
  }
  return false
}
/** The line without its comment leader, which J leaves out when the line above is a comment. */
export function withoutLeader(v: Vim, l: string): string {
  let i = /^[ \t]*/.exec(l)![0].length, end = 0
  for (const all = leaders(v);;) {
    const m = all.filter(x => l.startsWith(x.text, i) && !(x.flags.includes('b') && !blankAt(l, i + x.text.length))).sort((a, b) => b.text.length - a.text.length)[0]
    if (!m || (!end && /[se]/.test(m.flags))) break
    end = i += m.text.length
    while (/[ \t]/.test(l[i] ?? '')) i++
    if (!m.flags.includes('n')) break
  }
  return l.slice(end)
}
export function toggleComment(v: Vim, from: number, to: number) {
  const cs = commentString(v)
  if (!cs) { v.buf.splice(from, 1, [v.buf.lines[from]], v.cur); throw new Fail('This kind of file has no comment style', "Option 'commentstring' is empty.") }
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
