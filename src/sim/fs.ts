export interface FNode { type: 'f' | 'd' | 'l'; mode: number; mtime: number; text: string; kids: Map<string, FNode>; target?: string
  /** Set when it differs from what the path suggests; see Fs.owner. */
  owner?: string }
const mk = (type: FNode['type'], mode: number, text = ''): FNode => ({ type, mode, mtime: Date.now(), text, kids: new Map() })
export class FsError extends Error {}

export class Fs {
  root = mk('d', 0o755)
  readonly user: string
  readonly home: string
  constructor(user = 'guest', files: Record<string, string | null> = {}) {
    this.user = user; this.home = '/home/' + user
    for (const d of [this.home, '/tmp', '/etc', '/usr/bin', '/var/log']) this.mkdirp(d)
    this.write('/etc/hostname', 'gym\n')
    for (const [p, c] of Object.entries(files)) this.seed(p, c)
    // Filling a folder changes its time, so the times asked for are set once everything is in place.
    for (const p of Object.keys(files)) { const s = seedSpec(p); if (s.time !== undefined) this.get(this.resolve(this.home, s.path))!.mtime = s.time }
  }
  /** A trailing "/" or null content makes a directory. "path@644,wren,2026-03-11T02:00" sets mode, owner and time (UTC), each optional. */
  seed(p: string, c: string | null) {
    const s = seedSpec(p), path = this.resolve(this.home, s.path)
    if (c === null || s.path.endsWith('/')) this.mkdirp(path)
    else { this.mkdirp(dirname(path)); this.write(path, c) }
    const n = this.get(path)!
    if (s.mode !== undefined) n.mode = s.mode
    if (s.owner) n.owner = s.owner
    if (s.time !== undefined) n.mtime = s.time
  }
  /** Who owns a path: homes belong to their user, /tmp's contents to the learner, the rest to root. An owner set on a folder covers what is in it. */
  owner(path: string): string {
    const parts = path.split('/').filter(Boolean)
    let n: FNode | undefined = this.root, o = this.root.owner ?? 'root'
    parts.forEach((s, i) => {
      n = n?.kids.get(s)
      o = n?.owner ?? (i !== 1 ? o : parts[0] === 'home' ? s : parts[0] === 'tmp' ? this.user : o)
    })
    return o
  }
  /** May the learner do this? bit: 4 read, 2 write, 1 enter or run. For a new file, ask about its folder. */
  allows(path: string, bit: number): boolean {
    const n = this.get(path)
    return !!n && !!((this.owner(path) === this.user ? n.mode >> 6 : n.mode) & bit)
  }
  resolve(cwd: string, p: string): string {
    if (p === '~' || p.startsWith('~/')) p = this.home + p.slice(1)
    const parts: string[] = []
    for (const s of (p.startsWith('/') ? p : cwd + '/' + p).split('/')) {
      if (s === '' || s === '.') continue
      if (s === '..') parts.pop(); else parts.push(s)
    }
    return '/' + parts.join('/')
  }
  get(path: string, follow = true, depth = 0): FNode | null {
    let n = this.root, at = ''
    const parts = path.split('/').filter(Boolean)
    for (let i = 0; i < parts.length; i++) {
      if (n.type !== 'd') return null
      const k = n.kids.get(parts[i])
      if (!k) return null
      if (k.type === 'l' && (follow || i < parts.length - 1)) {
        if (depth > 8) return null
        const t = this.get(this.resolve(at || '/', k.target!), true, depth + 1)
        if (!t) return null
        n = t
      } else n = k
      at += '/' + parts[i]
    }
    return n
  }
  isDir(p: string) { return this.get(p)?.type === 'd' }
  exists(p: string) { return !!this.get(p) }
  read(p: string): string {
    const n = this.get(p)
    if (!n) throw new FsError('No such file or directory')
    if (n.type === 'd') throw new FsError('Is a directory')
    if (!(n.mode & 0o400)) throw new FsError('Permission denied')
    return n.text
  }
  write(p: string, text: string, append = false) {
    const ex = this.get(p)
    if (ex) {
      if (ex.type === 'd') throw new FsError('Is a directory')
      if (!(ex.mode & 0o200)) throw new FsError('Permission denied')
      ex.text = append ? ex.text + text : text; ex.mtime = Date.now(); return
    }
    const d = this.get(dirname(p))
    if (!d || d.type !== 'd') throw new FsError('No such file or directory')
    if (!(d.mode & 0o200)) throw new FsError('Permission denied')
    d.kids.set(basename(p), mk('f', 0o644, text))
  }
  put(p: string, n: FNode) {
    const d = this.get(dirname(p))
    if (!d || d.type !== 'd') throw new FsError('No such file or directory')
    d.kids.set(basename(p), n); d.mtime = Date.now()
  }
  link(p: string, target: string) { const n = mk('l', 0o777); n.target = target; this.put(p, n) }
  mkdir(p: string) { this.put(p, mk('d', 0o755)) }
  mkdirp(p: string) {
    let at = ''
    for (const s of p.split('/').filter(Boolean)) {
      at += '/' + s
      const n = this.get(at)
      if (!n) this.mkdir(at); else if (n.type !== 'd') throw new FsError('File exists')
    }
  }
  rm(p: string) { this.get(dirname(p))?.kids.delete(basename(p)) }
  list(p: string): string[] { return [...(this.get(p)?.kids.keys() ?? [])].sort(cmpName) }
  copyNode(n: FNode): FNode {
    return { ...n, mtime: Date.now(), kids: new Map([...n.kids].map(([k, v]) => [k, this.copyNode(v)])) }
  }
  *walk(p: string): Generator<string> {
    yield p
    const n = this.get(p, false)
    if (n?.type === 'd') for (const k of this.list(p)) yield* this.walk(p === '/' ? '/' + k : p + '/' + k)
  }
}
/** Splits "path@mode,owner,time". An @ that is not followed by exactly those belongs to the name. */
export function seedSpec(p: string): { path: string; mode?: number; owner?: string; time?: number } {
  const at = p.lastIndexOf('@')
  if (at < 1) return { path: p }
  const out: ReturnType<typeof seedSpec> = { path: p.slice(0, at) }
  for (const part of p.slice(at + 1).split(',')) {
    const time = /^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?)?$/.test(part) ? Date.parse(part.includes('T') ? part + 'Z' : part) : NaN
    if (/^[0-7]{3,4}$/.test(part) && out.mode === undefined) out.mode = parseInt(part, 8)
    else if (!Number.isNaN(time) && out.time === undefined) out.time = time
    else if (/^[a-z_][\w-]*$/i.test(part) && out.owner === undefined) out.owner = part
    else return { path: p }
  }
  return out
}
const collator = new Intl.Collator('en-US'), plain = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '')
/** Same order as `ls` in en_US.UTF-8 on Ubuntu 24.04 (glibc 2.39): letters and digits decide, "a" before "A", and punctuation only breaks ties. */
export function cmpName(a: string, b: string): number {
  return collator.compare(plain(a), plain(b)) || (a < b ? -1 : a > b ? 1 : 0)
}
export const dirname = (p: string) => p.replace(/\/+$/, '').replace(/\/?[^/]*$/, '') || (p.startsWith('/') ? '/' : '.')
export const basename = (p: string) => p.replace(/\/+$/, '').replace(/^.*\//, '') || '/'
