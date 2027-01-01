/** Opening and writing files. */
import { at, firstNonBlank, type Buf } from './buffer.ts'
import { FsError } from '../fs.ts'
import { Fail, notYet } from './types.ts'
import type { Vim } from './vim.ts'

const bytes = (s: string) => new TextEncoder().encode(s).length
/** A path the way Neovim shows it: relative to the current folder, or with ~. */
export function shortName(v: Vim, path: string): string {
  const under = (d: string) => path.startsWith(d === '/' ? '/' : d + '/')
  return under(v.cwd) ? path.slice(v.cwd === '/' ? 1 : v.cwd.length + 1) : under(v.fs.home) ? '~' + path.slice(v.fs.home.length) : path
}
const sizes = (lines: number, text: string) => `${lines}L, ${bytes(text)}B`

/** :e, and the file named on the command line. */
export function openFile(v: Vim, name: string, again = false) {
  const path = v.fs.resolve(v.cwd, name)
  if (v.fs.isDir(path)) throw notYet('Browsing folders in Neovim')
  let b = v.bufs.find(x => x.path === path)
  const fresh = !b
  if (!b) {
    // The unnamed buffer Neovim starts with is used for the first file
    const blank = v.buf
    if (!blank.path && !blank.modified && blank.empty && v.bufs.length === 1) { b = blank; b.path = path } else b = v.newBuf(path)
  }
  if (fresh || again) load(v, b)
  const same = v.buf === b
  v.switchTo(b)
  if (fresh || (again && same)) { v.cur.row = Math.min(v.cur.row, b.lines.length - 1); v.cur.col = fresh ? 0 : firstNonBlank(v.line) }
  if (!same || fresh) { v.visual = null }
}
function load(v: Vim, b: Buf) {
  const name = shortName(v, b.path), node = v.fs.get(b.path)
  b.exists = !!node
  b.warned = false
  b.readonly = !!node && !(node.mode & 0o200)
  try { b.load(node ? v.fs.read(b.path) : '') } catch (e) {
    if (!(e instanceof FsError)) throw e
    b.load(''); b.readonly = true
    v.msg(`"${name}" [Permission Denied]`, 'err')
    return
  }
  if (!node) v.msg(`"${name}" [New]`)
}
const REASONS: [RegExp, string][] = [[/Permission/, 'permission denied'], [/No such/, 'no such file or directory'], [/directory/, 'illegal operation on a directory']]

/** :w. Throws a Fail when nothing was written. */
export function writeFile(v: Vim, o: { name?: string; force?: boolean; from?: number; to?: number; append?: boolean } = {}) {
  const b = v.buf, n = b.lines.length
  if (!o.name && !b.path) throw new Fail('This text has no file name yet: give one with :w name', 'E32: No file name')
  const path = o.name ? v.fs.resolve(v.cwd, o.name) : b.path, own = path === b.path, name = shortName(v, path)
  const from = o.from ?? 0, to = o.to ?? n - 1, whole = from === 0 && to === n - 1
  const node = v.fs.get(path)
  if (node?.type === 'd') throw new Fail(`${name} is a folder`, `E17: "${name}" is a directory`)
  if (own && b.readonly && !o.force) throw new Fail('This file is read-only', "E45: 'readonly' option is set (add ! to override)")
  if (own && !whole && !o.force && !o.append) throw new Fail('That would write only part of the file', 'E140: Use ! to write partial buffer')
  if (!own && node && !o.force && !o.append) throw new Fail(`${name} already exists`, 'E13: File exists (add ! to override)')
  const text = b.empty ? '' : b.lines.slice(from, to + 1).join('\n') + '\n', count = b.empty ? 0 : to - from + 1
  // With ! Neovim lifts the write protection of your own files for a moment
  const mode = node?.mode, mine = path.startsWith(v.fs.home + '/') || path.startsWith('/tmp/')
  if (node && o.force && mine) node.mode |= 0o200
  try { v.fs.write(path, text, o.append) } catch (e) {
    if (!(e instanceof FsError)) throw e
    const why = REASONS.find(r => r[0].test(e.message))?.[1] ?? e.message
    v.more = [{ text: `"${name}"`, kind: '' }, { text: `E212: Can't open file for writing: ${why}`, kind: 'err' }]
    throw new Fail(why === 'permission denied' ? `You are not allowed to write ${name}` : `${name} cannot be written: ${why}`, `E212: Can't open file for writing: ${why}`)
  } finally { if (node && mode !== undefined) node.mode = mode }
  if (!b.path && whole) { b.path = path; b.saved = b.node; b.exists = true }
  else if (own && whole) { b.saved = b.node; b.exists = true; b.eol = true; if (o.force) b.readonly = false }
  b.sync()
  v.msg(`"${name}"${node ? '' : ' [New]'} ${sizes(count, text)} ${o.append ? 'appended' : 'written'}`)
  v.emit({ t: 'write', name })
}
/** :r */
export function readFile(v: Vim, row: number, name: string) {
  const path = v.fs.resolve(v.cwd, name), short = shortName(v, path)
  let text: string
  try { text = v.fs.read(path) } catch { throw new Fail(`${short} cannot be read`, `E484: Can't open file ${short}`) }
  const lines = text === '' ? [] : text.replace(/\n$/, '').split('\n')
  if (lines.length) { v.buf.splice(row, 0, lines, v.cur); v.cur = { row, col: 0 }; v.cur.col = firstNonBlank(v.line) }
  v.msg(`"${short}" ${sizes(lines.length, text)}`)
}
void at
