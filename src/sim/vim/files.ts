/** Opening and writing files. */
import { firstNonBlank, type Buf } from './buffer.ts'
import { dirname, FsError } from '../fs.ts'
import { Fail, notYet } from './types.ts'
import type { Vim } from './vim.ts'

const bytes = (s: string) => new TextEncoder().encode(s).length
/** A path the way Neovim shows it: relative to the current folder, or with ~. */
export function shortName(v: Vim, path: string): string {
  const under = (d: string) => path.startsWith(d === '/' ? '/' : d + '/')
  return under(v.cwd) ? path.slice(v.cwd === '/' ? 1 : v.cwd.length + 1) : under(v.fs.home) ? '~' + path.slice(v.fs.home.length) : path
}
/** Can the learner get to this path at all? Every folder on the way has to let them in. */
const reachable = (v: Vim, path: string): boolean => { const d = dirname(path); return !v.fs.isDir(d) || (v.fs.allows(d, 1) && (d === '/' || reachable(v, d))) }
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
  b.readonly = !!node && !v.fs.allows(b.path, 2)
  const denied = !reachable(v, b.path) || (node && !v.fs.allows(b.path, 4))
  b.load(node && !denied ? node.text : '')
  if (!denied) return // a file that was read, or a new one, opens without a message
  b.readonly = true
  v.msg(`"${name}" [Permission Denied]`)
}
/** What keeps a path from being written, as the system says it; '' when nothing does. `force` is the ! of :w!. */
function obstacle(v: Vim, path: string, force: boolean): string {
  const { fs } = v, dir = dirname(path), node = fs.get(path)
  if (!fs.isDir(dir)) return 'no such file or directory'
  if (!reachable(v, path)) return 'permission denied'
  if (!node) return fs.allows(dir, 2) ? '' : 'permission denied'
  if (fs.allows(path, 2)) return ''
  if (!force) return 'read-only'
  // With ! Neovim lifts the write protection of your own file for a moment, and otherwise tries to put a
  // new file in place of the old one. In a shared folder such as /tmp only the owner may take a file away.
  if (fs.owner(path) === fs.user) return ''
  const shared = !!(fs.get(dir)!.mode & 0o1000) && fs.owner(dir) !== fs.user
  if (!fs.allows(dir, 2) || shared) return 'permission denied'
  node.owner = fs.user
  return ''
}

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
  if (own && o.force) b.readonly = false // even when the write then fails
  const why = obstacle(v, path, !!o.force)
  if (why === 'read-only') throw new Fail(`${name} is write-protected`, `E505: "${name}" is read-only (add ! to override)`)
  if (why) {
    const msg = `E212: Can't open file for writing: ${why}`
    v.more = [{ text: `"${name}"`, kind: '' }, { text: msg, kind: 'err' }]
    throw new Fail(why === 'permission denied' ? `You are not allowed to write ${name}` : `There is no folder ${shortName(v, dirname(path))}`, msg)
  }
  const mode = node?.mode
  if (node) node.mode |= 0o200
  v.fs.write(path, text, o.append)
  if (node) node.mode = mode!
  if (!b.path && whole) { b.path = path; b.saved = b.node; b.exists = true }
  else if (own && whole) { b.saved = b.node; b.exists = true; b.eol = true }
  b.sync()
  v.msg(`"${name}"${node ? '' : ' [New]'} ${sizes(count, text)} ${o.append ? 'appended' : 'written'}`)
  v.emit({ t: 'write', name })
}
/** :r */
export function readFile(v: Vim, row: number, name: string) {
  const path = v.fs.resolve(v.cwd, name), short = shortName(v, path)
  let text: string
  try { if (!reachable(v, path) || !v.fs.allows(path, 4)) throw new FsError('Permission denied'); text = v.fs.read(path) } catch { throw new Fail(`${short} cannot be read`, `E484: Can't open file ${short}`) }
  const lines = text === '' ? [] : text.replace(/\n$/, '').split('\n')
  if (lines.length) { v.buf.splice(row, 0, lines, v.cur); v.cur = { row, col: 0 }; v.cur.col = firstNonBlank(v.line) }
  v.msg(`"${short}" ${sizes(lines.length, text)}`)
}
