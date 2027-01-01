/** Word expansion in bash's order: braces, tilde, variables and $( ), word splitting, globs. */
import type { List, Part, Word } from './parse.ts'
import type { Run } from './commands/types.ts'
import type { Vfs } from './vfs.ts'
import { join } from './vfs.ts'

export interface ExpandHost {
  get(name: string): string | undefined
  readonly args: string[]
  readonly cwd: string
  readonly vfs: Vfs
  readonly compare: (a: string, b: string) => number
  capture(body: List): Run<string>
}
/** A piece of a field. Quoted pieces are never split or globbed. */
interface Seg { v: string; q: boolean }

// ---------- braces ----------

type Unit = string | Part // one unquoted character, or something opaque
const units = (ps: Part[]): Unit[] => ps.flatMap((p): Unit[] => (p.t === 'lit' && !p.q ? [...p.v] : [p]))
const parts = (us: Unit[]): Part[] => {
  const out: Part[] = []
  for (const u of us) {
    const l = out[out.length - 1]
    if (typeof u !== 'string') out.push(u)
    else if (l?.t === 'lit' && !l.q) out[out.length - 1] = { ...l, v: l.v + u }
    else out.push({ t: 'lit', v: u, q: false })
  }
  return out
}
function sequence(body: string): string[] | null {
  const m = /^(?:(-?\d+)\.\.(-?\d+)|([A-Za-z])\.\.([A-Za-z]))(?:\.\.(-?\d+))?$/.exec(body)
  if (!m) return null
  const chars = m[3] !== undefined
  const a = chars ? m[3].charCodeAt(0) : parseInt(m[1], 10), b = chars ? m[4].charCodeAt(0) : parseInt(m[2], 10)
  const step = Math.abs(parseInt(m[5] ?? '1', 10)) || 1
  const pad = !chars && [m[1], m[2]].some(x => /^-?0\d/.test(x)) ? Math.max(m[1].length, m[2].length) : 0
  const out: string[] = []
  for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? step : -step) {
    if (out.length >= 100000) break
    out.push(chars ? String.fromCharCode(x) : x < 0 ? '-' + String(-x).padStart(pad - 1, '0') : String(x).padStart(pad, '0'))
  }
  return out
}
function braceUnits(us: Unit[]): Unit[][] {
  for (let i = 0; i < us.length; i++) {
    if (us[i] !== '{') continue
    let depth = 0, end = -1
    const commas: number[] = []
    for (let j = i; j < us.length; j++) {
      if (us[j] === '{') depth++
      else if (us[j] === '}' && --depth === 0) { end = j; break }
      else if (us[j] === ',' && depth === 1) commas.push(j)
    }
    if (end < 0) continue
    const inner = us.slice(i + 1, end)
    let alts: Unit[][] | null = null
    if (commas.length) {
      const cuts = [i, ...commas, end]
      alts = cuts.slice(1).flatMap((c, k) => braceUnits(us.slice(cuts[k] + 1, c)))
    } else if (inner.every(u => typeof u === 'string')) alts = sequence(inner.join(''))?.map(s => [...s]) ?? null
    if (!alts) continue
    const post = braceUnits(us.slice(end + 1))
    return alts.flatMap(a => post.map(p => [...us.slice(0, i), ...a, ...p]))
  }
  return [us]
}
export function braces(w: Word): Part[][] {
  if (!w.parts.some(p => p.t === 'lit' && !p.q && p.v.includes('{'))) return [w.parts]
  return braceUnits(units(w.parts)).map(parts)
}

// ---------- globs ----------

const POSIX: Record<string, string> = {
  alpha: '\\p{L}', digit: '0-9', alnum: '\\p{L}0-9', upper: '\\p{Lu}', lower: '\\p{Ll}', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`\\{-~', xdigit: '0-9A-Fa-f',
}
const esc = (c: string) => (/[\\^$.*+?()[\]{}|/]/.test(c) ? '\\' + c : c)
/** Shell pattern -> RegExp source. Backslash quotes the next character. */
export function globSource(p: string): string {
  const cs = [...p]
  let out = ''
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]
    if (c === '*') out += '.*'
    else if (c === '?') out += '.'
    else if (c === '\\' && i + 1 < cs.length) out += esc(cs[++i])
    else if (c === '[') {
      let j = i + 1, cls = ''
      const neg = cs[j] === '!' || cs[j] === '^'
      if (neg) j++
      for (let first = true; j < cs.length && (cs[j] !== ']' || first); j++, first = false) {
        const m = cs[j] === '[' ? /^\[:(\w+):\]/.exec(cs.slice(j, j + 12).join('')) : null
        if (m && POSIX[m[1]]) { cls += POSIX[m[1]]; j += m[0].length - 1; continue }
        if (cs[j] === '\\' && j + 1 < cs.length) j++
        cls += cs[j] === '-' ? '-' : /[\\[\]^]/.test(cs[j]) ? '\\' + cs[j] : esc(cs[j])
      }
      if (j >= cs.length) { out += '\\['; continue }
      out += `[${neg ? '^' : ''}${cls.replace(/^-|-$/g, '\\-')}]`
      i = j
    } else out += esc(c)
  }
  return out
}
export function globRegex(p: string, icase = false): RegExp {
  try { return new RegExp(`^(?:${globSource(p)})$`, icase ? 'sui' : 'su') } catch { return new RegExp(`^${[...p].map(esc).join('')}$`, 'su') }
}
const hasMagic = (p: string) => /(?:^|[^\\])(?:\\\\)*(?:[*?]|\[.*\])/s.test(p)
const unescape = (p: string) => p.replace(/\\(.)/gs, '$1')

function globPaths(pattern: string, h: ExpandHost): string[] {
  const pieces = pattern.split(/(\/+)/)
  let found = ['']
  for (let i = 0; i < pieces.length; i += 2) {
    const comp = pieces[i], sep = pieces[i + 1] ?? ''
    const next: string[] = []
    for (const base of found) {
      if (!hasMagic(comp)) {
        const p = base + unescape(comp)
        if (!comp || h.vfs.peek(h.cwd, p, !!sep)) { if (!sep || !comp || h.vfs.isDir(h.cwd, p)) next.push(p + sep) }
        continue
      }
      const dir = h.vfs.peek(h.cwd, base || '.')
      if (!dir || dir.node.type !== 'd' || !h.vfs.can(dir.node, dir.path, 4)) continue
      const re = globRegex(comp), dots = comp.startsWith('.') || comp.startsWith('\\.')
      for (const k of dir.node.kids.keys()) {
        if (k.startsWith('.') && !dots) continue
        if (re.test(k) && (!sep || h.vfs.isDir(h.cwd, join(dir.path, k)))) next.push(base + k + sep)
      }
    }
    found = next
  }
  return found.sort(h.compare)
}

// ---------- fields ----------

function tilde(ps: Part[], h: ExpandHost, assign: boolean): Part[] {
  const home = h.get('HOME') ?? h.vfs.fs.home
  const one = (v: string, atEnd: boolean): Part[] | null => {
    const m = /^~([^/:]*)/.exec(v)
    if (!m || (!atEnd && m[0].length === v.length)) return null
    const dir = m[1] === '' || m[1] === h.vfs.fs.user ? home : m[1] === '+' ? h.cwd : m[1] === '-' ? h.get('OLDPWD') : m[1] === 'root' ? '/root' : h.vfs.isDir('/', '/home/' + m[1]) ? '/home/' + m[1] : undefined
    if (dir === undefined) return null
    return [{ t: 'lit', v: dir, q: true }, { t: 'lit', v: v.slice(m[0].length), q: false }]
  }
  return ps.flatMap((p, i) => {
    if (p.t !== 'lit' || p.q) return [p]
    if (!assign) return i === 0 && p.v[0] === '~' ? one(p.v, ps.length === 1) ?? [p] : [p]
    // in an assignment, ~ also counts after the = and after each colon
    return p.v.split(/(?<=:|^[A-Za-z_]\w*=)/).flatMap((v, k, all) => (i + k === 0 || k > 0 ? one(v, k < all.length - 1 || i === ps.length - 1) : null) ?? [{ t: 'lit' as const, v, q: false }])
  })
}

function* fields(ps: Part[], h: ExpandHost): Run<Seg[][]> {
  const out: Seg[][] = []
  let cur: Seg[] | null = null
  const ifs = h.get('IFS') ?? ' \t\n'
  const split = (v: string) => {
    for (const c of v) {
      if (!ifs.includes(c)) { (cur ??= []).push({ v: c, q: false }); continue }
      if (cur) { out.push(cur); cur = null } else if (!/\s/.test(c)) out.push([])
    }
  }
  for (const p of ps) {
    if (p.t === 'lit') { if (p.q || p.v) (cur ??= []).push({ v: p.v, q: p.q }); continue }
    if (p.t === 'var' && p.name === '@' && p.q) {
      h.args.forEach((a, i) => { if (i) { out.push(cur ?? []); cur = null } (cur ??= []).push({ v: a, q: true }) })
      continue
    }
    const v: string = p.t === 'var' ? h.get(p.name) ?? '' : yield* h.capture(p.body)
    if (p.q) (cur ??= []).push({ v, q: true }); else split(v)
  }
  if (cur) out.push(cur)
  return out
}

const flat = (f: Seg[]) => f.map(s => s.v).join('')
const pattern = (f: Seg[]) => f.map(s => (s.q ? s.v.replace(/[\\*?[\]]/g, '\\$&') : s.v)).join('')

/** Command words: full expansion, each word may become zero or more fields. */
export function* expandWords(ws: Word[], h: ExpandHost): Run<string[]> {
  const out: string[] = []
  for (const w of ws) for (const ps of braces(w)) {
    for (const f of yield* fields(tilde(ps, h, /^[A-Za-z_]\w*=/.test(w.raw)), h)) {
      const p = pattern(f)
      const hits = f.some(s => !s.q && /[*?[]/.test(s.v)) && hasMagic(p) ? globPaths(p, h) : []
      if (hits.length) for (const x of hits) out.push(x); else out.push(flat(f))
    }
  }
  return out
}
/** Assignment values: no braces, splitting or globs. */
export function* expandValue(w: Word, h: ExpandHost, assign = true): Run<string> {
  let out = ''
  for (const p of tilde(w.parts, h, assign)) out += p.t === 'lit' ? p.v : p.t === 'var' ? h.get(p.name) ?? '' : yield* h.capture(p.body)
  return out
}
