export interface FNode { type: 'f' | 'd' | 'l'; mode: number; mtime: number; text: string; kids: Map<string, FNode>; target?: string }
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
  }
  /** A trailing "/" or null content makes a directory; "path@755" sets the mode. */
  seed(p: string, c: string | null) {
    const m = /^(.*)@([0-7]{3})$/.exec(p)
    const path = this.resolve(this.home, m ? m[1] : p)
    if (c === null || p.endsWith('/')) this.mkdirp(path)
    else { this.mkdirp(dirname(path)); this.write(path, c) }
    if (m) this.get(path)!.mode = parseInt(m[2], 8)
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
/** Same order as `ls` in a UTF-8 locale: letters first, case and leading dots mostly ignored. */
export function cmpName(a: string, b: string): number {
  const f = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
  const x = f(a), y = f(b)
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0
}
export const dirname = (p: string) => p.replace(/\/+$/, '').replace(/\/?[^/]*$/, '') || (p.startsWith('/') ? '/' : '.')
export const basename = (p: string) => p.replace(/\/+$/, '').replace(/^.*\//, '') || '/'
