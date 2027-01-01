/** Kernel-like path handling on top of Fs: real `..` and symlink resolution, errno errors, owners and permissions. */
import { Fs } from '../fs.ts'
import type { FNode } from '../fs.ts'

export type Errno = 'ENOENT' | 'ENOTDIR' | 'EACCES' | 'EISDIR' | 'EEXIST' | 'ENOTEMPTY' | 'ELOOP' | 'EPERM'
const TEXT: Record<Errno, string> = {
  ENOENT: 'No such file or directory', ENOTDIR: 'Not a directory', EACCES: 'Permission denied', EISDIR: 'Is a directory',
  EEXIST: 'File exists', ENOTEMPTY: 'Directory not empty', ELOOP: 'Too many levels of symbolic links', EPERM: 'Operation not permitted',
}
export class SysError extends Error {
  code: Errno
  constructor(code: Errno) { super(TEXT[code]); this.code = code }
}
/** Result of a lookup. `node` is null when only the last part of the path is missing. */
export interface Hit { node: FNode | null; parent: FNode; name: string; path: string; slash: boolean }

export const join = (dir: string, name: string) => (dir.endsWith('/') ? dir + name : dir + '/' + name)
const utf8 = new TextEncoder()
export const bytes = (s: string) => utf8.encode(s).length
export const sizeOf = (n: FNode) => (n.type === 'd' ? 4096 : bytes(n.type === 'l' ? n.target! : n.text))
/** Disk use in 1K blocks: whole 4K blocks, as on ext4. */
export const blocksOf = (n: FNode) => (n.type === 'l' ? 0 : Math.ceil(sizeOf(n) / 4096) * 4)
export const newNode = (type: FNode['type'], mode: number, text = ''): FNode => ({ type, mode, mtime: Date.now(), text, kids: new Map() })

export class Vfs {
  readonly fs: Fs
  private inodes = new WeakMap<FNode, number>()
  private nextInode = 262145
  constructor(fs: Fs) { this.fs = fs }

  inode(n: FNode): number {
    let i = this.inodes.get(n)
    if (!i) this.inodes.set(n, (i = this.nextInode++))
    return i
  }
  owner(path: string) { return this.fs.owner(path) }
  mine(path: string) { return this.fs.owner(path) === this.fs.user }
  /** 0 for root, 1000 for the learner, then the other people with a home folder. */
  uid(name: string) { return name === 'root' ? 0 : name === this.fs.user ? 1000 : 1001 + [...this.fs.get('/home')?.kids.keys() ?? []].filter(k => k !== this.fs.user).indexOf(name) }
  /** bit: 4 read, 2 write, 1 enter/execute */
  can(n: FNode, path: string, bit: number) {
    return !!((this.mine(path) ? n.mode >> 6 : n.mode) & bit)
  }

  /** Walks like the kernel does. Throws when anything but the last part is missing. */
  look(cwd: string, p: string, follow = true): Hit {
    if (p === '') throw new SysError('ENOENT')
    const slash = /\/\.?$/.test(p) && !/^\/+$/.test(p)
    const parts = (p.startsWith('/') ? p : cwd + '/' + p).split('/').filter(s => s && s !== '.')
    let stack: { n: FNode; path: string }[] = [{ n: this.fs.root, path: '/' }]
    let hops = 0
    for (let i = 0; i < parts.length; i++) {
      const cur = stack[stack.length - 1]
      if (cur.n.type !== 'd') throw new SysError('ENOTDIR')
      if (!this.can(cur.n, cur.path, 1)) throw new SysError('EACCES')
      if (parts[i] === '..') { if (stack.length > 1) stack.pop(); continue }
      const last = i === parts.length - 1, kid = cur.n.kids.get(parts[i]), path = join(cur.path, parts[i])
      if (!kid) {
        if (last) return { node: null, parent: cur.n, name: parts[i], path, slash }
        throw new SysError('ENOENT')
      }
      if (kid.type === 'l' && (!last || follow || slash)) {
        if (++hops > 40) throw new SysError('ELOOP')
        const t = kid.target!
        if (t.startsWith('/')) stack = [stack[0]]
        parts.splice(i, 1, ...t.split('/').filter(s => s && s !== '.'))
        i--
        continue
      }
      stack.push({ n: kid, path })
    }
    const end = stack[stack.length - 1]
    if (slash && end.n.type !== 'd') throw new SysError('ENOTDIR')
    return { node: end.n, parent: (stack[stack.length - 2] ?? end).n, name: end.path.slice(end.path.lastIndexOf('/') + 1), path: end.path, slash }
  }
  /** The existing thing at a path, or an error. */
  need(cwd: string, p: string, follow = true): Hit & { node: FNode } {
    const h = this.look(cwd, p, follow)
    if (!h.node) throw new SysError('ENOENT')
    return h as Hit & { node: FNode }
  }
  /** Same, but null instead of any error. */
  peek(cwd: string, p: string, follow = true): (Hit & { node: FNode }) | null {
    try { return this.need(cwd, p, follow) } catch (e) { if (e instanceof SysError) return null; throw e }
  }
  isDir(cwd: string, p: string) { return this.peek(cwd, p)?.node.type === 'd' }

  read(cwd: string, p: string): string {
    const h = this.need(cwd, p)
    if (!this.can(h.node, h.path, 4)) throw new SysError('EACCES')
    if (h.node.type === 'd') throw new SysError('EISDIR')
    return h.node.text
  }
  /** Opens for writing, creating the file if needed. */
  open(cwd: string, p: string, truncate: boolean): FNode {
    const h = this.look(cwd, p)
    if (!h.node) {
      if (h.slash) throw new SysError('EISDIR')
      return this.add(h, newNode('f', 0o644))
    }
    if (h.node.type === 'd') throw new SysError('EISDIR')
    if (!this.can(h.node, h.path, 2)) throw new SysError('EACCES')
    if (truncate) { h.node.text = ''; h.node.mtime = Date.now() }
    return h.node
  }
  private dirOf(path: string) { return path.replace(/\/[^/]*$/, '') || '/' }
  /** May entries be added to or removed from the folder that holds this path? */
  canChange(h: Hit) { const d = this.dirOf(h.path); return this.can(h.parent, d, 2) && this.can(h.parent, d, 1) }
  add(h: Hit, n: FNode): FNode {
    if (!this.canChange(h)) throw new SysError('EACCES')
    n.owner ??= this.fs.user
    h.parent.kids.set(h.name, n); h.parent.mtime = Date.now()
    return n
  }
  /** Removing needs write access to the folder; in a sticky folder such as /tmp, also owning the entry. */
  checkRemove(h: Hit) {
    if (!this.canChange(h)) throw new SysError('EACCES')
    if (h.parent.mode & 0o1000 && !this.mine(h.path) && !this.mine(this.dirOf(h.path))) throw new SysError('EPERM')
  }
  /** Writes down who owns a tree, so that a move does not change it. */
  keepOwner(n: FNode, path: string) {
    n.owner = this.owner(path)
    for (const [k, x] of n.kids) this.keepOwner(x, join(path, k))
  }
  remove(h: Hit) {
    this.checkRemove(h)
    h.parent.kids.delete(h.name); h.parent.mtime = Date.now()
  }
  /** How many names each node has, for the link count in `ls -l`. */
  linkCounts(): Map<FNode, number> {
    const m = new Map<FNode, number>()
    const go = (n: FNode) => {
      for (const k of n.kids.values()) { m.set(k, (m.get(k) ?? 0) + 1); if (k.type === 'd') go(k) }
    }
    go(this.fs.root)
    return m
  }
}
export const links = (n: FNode, counts: Map<FNode, number>) =>
  n.type === 'd' ? 2 + [...n.kids.values()].filter(k => k.type === 'd').length : counts.get(n) ?? 1

const rwx = (b: number) => (b & 4 ? 'r' : '-') + (b & 2 ? 'w' : '-') + (b & 1 ? 'x' : '-')
/** 0o755 -> "rwxr-xr-x", including setuid, setgid and sticky. */
export function modeBits(mode: number): string {
  const s = [rwx(mode >> 6), rwx(mode >> 3), rwx(mode)]
  const mark = (i: number, c: string) => { s[i] = s[i].slice(0, 2) + (s[i][2] === 'x' ? c : c.toUpperCase()) }
  if (mode & 0o4000) mark(0, 's')
  if (mode & 0o2000) mark(1, 's')
  if (mode & 0o1000) mark(2, 't')
  return s.join('')
}
export const modeString = (n: FNode) => (n.type === 'd' ? 'd' : n.type === 'l' ? 'l' : '-') + modeBits(n.mode)
