/** What a simulated command sees: its arguments, its input and output, and the shell it runs in. */
import type { App } from '../../screen.ts'
import type { FNode } from '../../fs.ts'
import type { Interp } from '../exec.ts'
import { SysError } from '../vfs.ts'
import { notPart } from '../parse.ts'
import type { Vfs } from '../vfs.ts'

/** Commands that need the keyboard are generators: they yield a request and the shell resumes them. */
export type Req = { t: 'line' } | { t: 'app'; app: App }
/** Resumed with the typed line, or null for end of input (Ctrl-d) and after an app. */
export type Run<T> = Generator<Req, T, string | null>

export interface Sink { tty: boolean; node?: FNode; write(text: string, style?: string): void }
export class Source {
  readonly kind: 'tty' | 'pipe' | 'file'
  readonly node?: FNode
  private text: string
  private pos = 0
  constructor(kind: Source['kind'], from: string | FNode = '') {
    this.kind = kind
    if (typeof from === 'string') this.text = from; else { this.node = from; this.text = '' }
  }
  private get all() { return this.node ? this.node.text : this.text }
  /** Everything not read yet. From the terminal: lines until Ctrl-d. */
  *read(): Run<string> {
    if (this.kind === 'tty') {
      let out = ''
      for (let l = yield { t: 'line' }; l !== null; l = yield { t: 'line' }) out += l + '\n'
      return out
    }
    const s = this.all.slice(this.pos)
    this.pos = this.all.length
    return s
  }
  *line(): Run<string | null> {
    if (this.kind === 'tty') return yield { t: 'line' }
    if (this.pos >= this.all.length) return null
    const e = this.all.indexOf('\n', this.pos), end = e < 0 ? this.all.length : e
    const s = this.all.slice(this.pos, end)
    this.pos = end + 1
    return s
  }
}
export interface Io { in: Source; out: Sink; err: Sink }

/** Ends the command with a message, like error(1, ...) in C. */
export class Fail extends Error {
  code: number
  constructor(msg: string, code = 1) { super(msg); this.code = code }
}
export interface Opts { has(f: string): boolean; get(f: string): string | undefined; list: [string, string][]; rest: string[] }

export class Ctx {
  readonly name: string
  readonly args: string[]
  readonly sh: Interp
  readonly io: Io
  /** Exit code so far; warn() raises it. */
  code = 0
  /** What this command uses for failures that are not warnings: 2 for ls, grep and sort. */
  trouble = 1
  constructor(sh: Interp, name: string, args: string[], io: Io) { this.sh = sh; this.name = name; this.args = args; this.io = io }
  get cwd() { return this.sh.cwd }
  get vfs(): Vfs { return this.sh.vfs }
  get tty() { return this.io.out.tty }
  get cols() { return this.sh.cols }
  out(s: string, style?: string) { if (s) this.io.out.write(s, style) }
  err(s: string) { this.io.err.write(s) }
  warn(msg: string, code = this.trouble) { this.err(`${this.name}: ${msg}\n`); this.code = Math.max(this.code, code) }
  fail(msg: string, code = this.trouble): never { throw new Fail(`${this.name}: ${msg}`, code) }
  /** A mistake in how the command was typed. */
  usage(msg: string): never { throw new Fail(`${this.name}: ${msg}\nTry '${this.name} --help' for more information.`, this.trouble) }
  badValue(v: string, opt: string, valid: string[] = []): never {
    throw new Fail(`${this.name}: invalid argument ‘${v}’ for ‘${opt}’\n${valid.length ? 'Valid arguments are:\n' + valid.map(x => `  - ‘${x}’\n`).join('') : ''}Try '${this.name} --help' for more information.`, this.trouble)
  }
  notYet(what: string): never { throw new Fail(notPart(`${this.name}: ${what}`), this.trouble) }
  /** Runs f; a filesystem error becomes a warning built from its text. */
  try<T>(f: () => T, msg: (why: string) => string): T | undefined {
    try { return f() } catch (e) { if (!(e instanceof SysError)) throw e; this.warn(msg(e.message)); return undefined }
  }
  *ask(q: string): Run<boolean> {
    this.err(q)
    return /^[yY]/.test((yield* this.io.in.line()) ?? '')
  }
  /** Contents of a file operand ('-' is standard input), or undefined after a warning. */
  *input(p: string, msg: (why: string) => string = why => `${p}: ${why}`): Run<string | undefined> {
    if (p === '-') return yield* this.io.in.read()
    return this.try(() => this.vfs.read(this.cwd, p), msg)
  }

  /**
   * GNU getopt. `short` is like "aln:" (colon: takes a value). `long` maps names to short letters, "lines:" takes a value, "color?" may.
   * `real` lists options the real command has but this one does not, so the message can be honest.
   */
  opts(short: string, long: Record<string, string> = {}, real = ''): Opts {
    const list: [string, string][] = [], rest: string[] = []
    const names = Object.keys(long)
    for (let i = 0; i < this.args.length; i++) {
      const a = this.args[i]
      if (a === '--') { rest.push(...this.args.slice(i + 1)); break }
      if (a.startsWith('--')) {
        const eq = a.indexOf('='), name = eq < 0 ? a.slice(2) : a.slice(2, eq)
        const bare = (n: string) => n.replace(/[:?]$/, '')
        const hit = names.find(n => bare(n) === name) ?? names.filter(n => bare(n).startsWith(name))
        if (Array.isArray(hit) && new Set(hit.map(n => long[n])).size > 1) this.usage(`option '--${name}' is ambiguous; possibilities: ${hit.map(n => `'--${bare(n)}'`).join(' ')}`)
        const n = Array.isArray(hit) ? hit[0] : hit
        if (!n) {
          if (name === 'version' || real.split(' ').includes('--' + name)) this.notYet(`option --${name}`)
          this.usage(`unrecognized option '--${name}'`)
        }
        let v = eq < 0 ? '' : a.slice(eq + 1)
        if (n.endsWith(':') && eq < 0) {
          if (i + 1 >= this.args.length) this.usage(`option '--${bare(n)}' requires an argument`)
          v = this.args[++i]
        } else if (!/[:?]$/.test(n) && eq >= 0) this.usage(`option '--${bare(n)}' doesn't allow an argument`)
        list.push([long[n], v])
      } else if (a.length > 1 && a[0] === '-') {
        for (let j = 1; j < a.length; j++) {
          const f = a[j], at = short.indexOf(f)
          if (at < 0 || f === ':') {
            if (real.split(' ')[0].includes(f)) this.notYet(`option -${f}`)
            this.usage(`invalid option -- '${f}'`)
          }
          if (short[at + 1] !== ':') { list.push([f, '']); continue }
          let v = a.slice(j + 1)
          if (!v) {
            if (i + 1 >= this.args.length) this.usage(`option requires an argument -- '${f}'`)
            v = this.args[++i]
          }
          list.push([f, v])
          break
        }
      } else rest.push(a)
    }
    return { list, rest, has: f => list.some(o => o[0] === f), get: f => list.findLast(o => o[0] === f)?.[1] }
  }
}
export type Cmd = (c: Ctx) => number | void | Run<number | void>

// ---------- small shared helpers ----------

/** Quotes a name the way GNU tools do in messages: always in quotes, safe to paste. */
export const q = (s: string) => (s.includes("'") ? (/["$`\\]/.test(s) ? `'${s.replaceAll("'", "'\\''")}'` : `"${s}"`) : `'${s}'`)
/** Quotes only when the shell would need it, as `ls` does on a terminal. */
export const qIfNeeded = (s: string) => (s === '' || /[\s'"$&()*;<=>[^`|?!\\]/.test(s) || /^[#~]/.test(s) || s === '{' || s === '}' ? q(s) : s)
/** Compares digits as numbers, so v1.9 comes before v1.10. */
export function versionOrder(a: string, b: string): number {
  const x = a.match(/\d+|\D+/g) ?? [], y = b.match(/\d+|\D+/g) ?? []
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return -1
    if (y[i] === undefined) return 1
    const d = /^\d/.test(x[i]) && /^\d/.test(y[i]) ? Number(x[i]) - Number(y[i]) : x[i] < y[i] ? -1 : x[i] > y[i] ? 1 : 0
    if (d) return d
  }
  return 0
}
/** Lines without their newlines; a missing final newline still gives a last line. */
export function lines(text: string): string[] {
  const l = text.split('\n')
  if (l[l.length - 1] === '') l.pop()
  return l
}
/** 1536 -> "1.5K", rounding up like ls -h, du -h and df -h. */
export function human(n: number): string {
  if (n < 1024) return String(n)
  let u = -1
  while (n >= 1024 && u < 5) { n /= 1024; u++ }
  let s = n < 10 ? (Math.ceil(n * 10 - 1e-9) / 10).toFixed(1) : String(Math.ceil(n - 1e-9))
  if (s === '10.0') s = '10'
  if (s === '1024' && u < 5) { s = '1.0'; u++ }
  return s + 'KMGTPE'[u]
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** date(1) formats. The simulated machine runs in UTC, like most servers. */
export function strftime(f: string, ms: number): string {
  const d = new Date(ms), p = (n: number, w = 2, c = '0') => String(n).padStart(w, c)
  const h12 = d.getUTCHours() % 12 || 12
  const yday = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1
  const one = (c: string): string | null => {
    switch (c) {
      case 'Y': return String(d.getUTCFullYear())
      case 'y': return p(d.getUTCFullYear() % 100)
      case 'C': return p(Math.floor(d.getUTCFullYear() / 100))
      case 'm': return p(d.getUTCMonth() + 1)
      case 'd': return p(d.getUTCDate())
      case 'e': return p(d.getUTCDate(), 2, ' ')
      case 'H': return p(d.getUTCHours())
      case 'k': return p(d.getUTCHours(), 2, ' ')
      case 'I': return p(h12)
      case 'l': return p(h12, 2, ' ')
      case 'M': return p(d.getUTCMinutes())
      case 'S': return p(d.getUTCSeconds())
      case 'N': return p(d.getUTCMilliseconds(), 3) + '000000'
      case 's': return String(Math.floor(ms / 1000))
      case 'j': return p(yday, 3)
      case 'p': return d.getUTCHours() < 12 ? 'AM' : 'PM'
      case 'P': return d.getUTCHours() < 12 ? 'am' : 'pm'
      case 'a': return DAYS[d.getUTCDay()].slice(0, 3)
      case 'A': return DAYS[d.getUTCDay()]
      case 'b': case 'h': return MONTHS[d.getUTCMonth()].slice(0, 3)
      case 'B': return MONTHS[d.getUTCMonth()]
      case 'u': return String(d.getUTCDay() || 7)
      case 'w': return String(d.getUTCDay())
      case 'U': return p(Math.floor((yday + 6 - d.getUTCDay()) / 7))
      case 'W': return p(Math.floor((yday + 6 - ((d.getUTCDay() + 6) % 7)) / 7))
      case 'V': case 'G': {
        const th = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 4 - (d.getUTCDay() || 7)))
        return c === 'G' ? String(th.getUTCFullYear()) : p(Math.ceil(((th.getTime() - Date.UTC(th.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7))
      }
      case 'Z': return 'UTC'
      case 'z': return '+0000'
      case 'F': return strftime('%Y-%m-%d', ms)
      case 'T': case 'X': return strftime('%H:%M:%S', ms)
      case 'R': return strftime('%H:%M', ms)
      case 'D': case 'x': return strftime('%m/%d/%y', ms)
      case 'r': return strftime('%I:%M:%S %p', ms)
      case 'c': return strftime('%a %b %e %H:%M:%S %Y', ms)
      case 'n': return '\n'
      case 't': return '\t'
      case '%': return '%'
    }
    return null
  }
  return f.replace(/%(-?)(.)/gs, (all, minus: string, c: string) => {
    const v = one(c)
    return v === null ? all : minus ? v.replace(/^[0 ]+(?=\d)/, '') : v
  })
}
/** The dates `date -d` and `touch -d` understand here. Null when not recognised. */
export function parseDate(s: string, now = Date.now()): number | null {
  const t = s.trim().toLowerCase()
  if (t === '' || t === 'now' || t === 'today') return now
  if (t === 'yesterday') return now - 864e5
  if (t === 'tomorrow') return now + 864e5
  let m = /^@(-?\d+)$/.exec(t)
  if (m) return Number(m[1]) * 1000
  m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[t ]+(\d\d?):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?\s*(?:z|utc)?$/.exec(t)
  if (m) {
    const [y, mo, d, h, mi, sec] = m.slice(1).map(x => Number(x ?? 0))
    const r = new Date(Date.UTC(y, mo - 1, d, h, mi, sec))
    return r.getUTCMonth() === mo - 1 && r.getUTCDate() === d && h < 24 && mi < 60 && sec < 61 ? r.getTime() : null
  }
  m = /^([+-]?\d+|next|last|a|an)\s*(sec|second|min|minute|hour|day|week|fortnight|month|year)s?(\s+ago)?$/.exec(t)
  if (!m) return null
  const n = (m[1] === 'last' ? -1 : /^[na]/.test(m[1]) ? 1 : Number(m[1])) * (m[3] ? -1 : 1)
  const d = new Date(now)
  if (m[2] === 'month') return d.setUTCMonth(d.getUTCMonth() + n)
  if (m[2] === 'year') return d.setUTCFullYear(d.getUTCFullYear() + n)
  const unit = { sec: 1, second: 1, min: 60, minute: 60, hour: 3600, day: 86400, week: 604800, fortnight: 1209600 }[m[2]]!
  return now + n * unit * 1000
}
/** Lays names out in columns like ls: read downwards, or across for ls -x. Returns rows of indexes with the padding after each. */
export function columns(widths: number[], total: number, across = false): { i: number; pad: number }[][] {
  const n = widths.length
  for (let cols = Math.max(1, Math.min(n, Math.ceil(total / 3))); cols >= 1; cols--) {
    const rows = Math.ceil(n / cols), w = Array.from({ length: cols }, () => 3)
    const col = (i: number) => (across ? i % cols : Math.floor(i / rows))
    widths.forEach((x, i) => { w[col(i)] = Math.max(w[col(i)], x + (col(i) === cols - 1 ? 0 : 2)) })
    if (cols > 1 && w.reduce((a, b) => a + b, 0) >= total) continue
    const out: { i: number; pad: number }[][] = Array.from({ length: n ? rows : 0 }, () => [])
    widths.forEach((x, i) => {
      const end = across ? i % cols === cols - 1 || i === n - 1 : i + rows >= n
      out[across ? Math.floor(i / cols) : i % rows].push({ i, pad: end ? 0 : w[col(i)] - x })
    })
    return out
  }
  return []
}
