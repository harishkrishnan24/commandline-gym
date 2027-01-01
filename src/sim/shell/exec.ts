/** Runs parsed command lines: variables, redirections, pipes, command lookup. Knows nothing about the screen. */
import type { Fs } from '../fs.ts'
import { cmpName } from '../fs.ts'
import type { Emit } from '../screen.ts'
import type { Program, VimApi, VimOptions } from '../api.ts'
import { expandValue, expandWords } from './expand.ts'
import type { ExpandHost } from './expand.ts'
import { gym, Incomplete, notPart, NotYet, parse, SyntaxErr } from './parse.ts'
import type { Command, List, Pipeline, Redir } from './parse.ts'
import { SysError, Vfs } from './vfs.ts'
import { Ctx, Fail, Source } from './commands/types.ts'
import type { Cmd, Io, Run, Sink } from './commands/types.ts'
import { BUILTINS, COMMANDS, helpText, MISSING } from './commands/index.ts'
import { runProgram } from './commands/programs.ts'

/** Commands whose own options end at the first other word: `env ls --help` is about ls. */
const FIRST_ONLY = new Set(['env', 'bash', 'sh'])
/** What Ubuntu 24.04 ships, which is what this shell behaves like. */
const COREUTILS = 'basename cat chmod chown cp cut date df dirname du env head id ln ls mkdir mktemp mv nl paste printenv readlink realpath rm rmdir seq sleep sort stat tac tail tee touch tr uname uniq wc whoami'.split(' ')
const versionOf = (name: string) => COREUTILS.includes(name) ? `${name} (GNU coreutils) 9.4` : name === 'grep' ? 'grep (GNU grep) 3.11' : name === 'find' ? 'find (GNU findutils) 4.9.0' : null
/** GNU tools accept --help and --version anywhere before a `--`, which matters because aliases put options in front. */
function wants(flag: string, args: string[], name: string, builtin: boolean): boolean {
  if (['echo', 'true', 'false'].includes(name)) return false
  if (builtin) return args[0] === flag && flag === '--help'
  for (const a of args) {
    if (a === flag) return true
    if (a === '--' || (FIRST_ONLY.has(name) && !a.startsWith('-'))) return false
  }
  return false
}
/** `exit` inside a subshell or script. */
export class Exit extends Error {
  code: number
  constructor(code: number) { super('exit'); this.code = code }
}
export interface InterpOptions { fs: Fs; cwd?: string; emit?: Emit; programs?: Record<string, Program>; openVim: (o: VimOptions) => VimApi }
interface Var { v: string; exported: boolean }

export const STUB = '\x7fELF\x02\x01\x01\0'
export const nullSink = (): Sink => ({ tty: false, write() {} })
export const textSink = (): Sink & { text: string } => ({ tty: false, text: '', write(s: string) { this.text += s } })

export class Interp implements ExpandHost {
  readonly vfs: Vfs
  readonly o: InterpOptions
  readonly programs: Map<string, Program>
  readonly history: string[] = []
  /** Names used so far, which bash remembers ("hashes"). */
  readonly hashed = new Set<string>()
  vars = new Map<string, Var>()
  /** Names exported before they had a value. */
  marked = new Set<string>()
  aliases = new Map<string, string>([
    ['grep', 'grep --color=auto'], ['l', 'ls -CF'], ['la', 'ls -A'], ['ll', 'ls -alF'], ['ls', 'ls --color=auto'],
  ])
  cwd: string
  status = 0
  args: string[] = []
  arg0 = 'bash'
  cols = 80
  rows = 24
  /** How many subshells or scripts deep we are; `exit` only works inside one. */
  depth = 0
  /** A command with a name like the last one that was not found; for the game, never printed. */
  near: string | null = null
  clearScreen: () => void = () => {}

  constructor(o: InterpOptions) {
    this.o = o
    this.vfs = new Vfs(o.fs)
    this.cwd = o.cwd ?? o.fs.home
    this.programs = new Map(Object.entries(o.programs ?? {}).map(([k, p]) => [k.replace(/^.*\//, ''), p]))
    const env: Record<string, string> = {
      SHELL: '/bin/bash', PWD: this.cwd, LOGNAME: o.fs.user, HOME: o.fs.home, LANG: 'en_US.UTF-8', TERM: 'xterm-256color',
      USER: o.fs.user, SHLVL: '1', PATH: '/usr/local/bin:/usr/bin:/bin', EDITOR: 'nvim',
    }
    for (const [k, v] of Object.entries(env)) this.vars.set(k, { v, exported: true })
    this.install()
  }
  /** Puts the commands on disk, so `which ls` and `ls /usr/bin` tell the truth. */
  private install() {
    const fs = this.o.fs
    if (fs.get('/tmp')) fs.get('/tmp')!.mode = 0o1777
    if (!fs.get('/bin', false)) fs.link('/bin', 'usr/bin')
    fs.mkdirp('/usr/local/bin')
    fs.mkdirp('/dev')
    if (!fs.get('/root')) { fs.mkdirp('/root'); fs.get('/root')!.mode = 0o700 }
    if (!fs.get('/dev/null')) { fs.write('/dev/null', ''); fs.get('/dev/null')!.mode = 0o666 }
    const old = Date.UTC(2024, 3, 5, 9, 14)
    // commands that a quest adds live where an administrator would put them
    const added = [...this.programs.keys()].filter(k => !Object.hasOwn(COMMANDS, k))
    for (const p of [...Object.keys(COMMANDS).map(k => '/usr/bin/' + k), ...added.map(k => '/usr/local/bin/' + k)]) {
      const name = p.replace(/^.*\//, '')
      if (fs.get(p)) continue
      fs.write(p, STUB + name + '\0')
      const n = fs.get(p)!
      n.mode = 0o755; n.mtime = old
    }
  }

  // ---------- variables ----------

  get(name: string): string | undefined {
    switch (name) {
      case '?': return String(this.status)
      case '$': return '4242'
      case '#': return String(this.args.length)
      case '0': return this.arg0
      case '@': case '*': return this.args.join(' ')
      case '!': return undefined
      case '-': return this.depth ? 'hB' : 'himBHs'
      case 'RANDOM': return String(Math.floor(Math.random() * 32768))
      case 'HOSTNAME': return this.vars.get(name)?.v ?? 'gym'
    }
    return /^\d+$/.test(name) ? this.args[Number(name) - 1] : this.vars.get(name)?.v
  }
  set(name: string, v: string, exported?: boolean) {
    const old = this.vars.get(name)
    this.vars.set(name, { v, exported: exported ?? old?.exported ?? this.marked.has(name) })
  }
  env(): [string, string][] { return [...this.vars].filter(([, x]) => x.exported).map(([k, x]) => [k, x.v]) }
  /** Sort order of the current locale: plain character codes for C, dictionary order otherwise. */
  get compare(): (a: string, b: string) => number {
    const l = this.get('LC_ALL') || this.get('LC_COLLATE') || this.get('LANG') || 'C'
    return /^(C|POSIX)(\.|$)/.test(l) ? (a, b) => (a < b ? -1 : a > b ? 1 : 0) : cmpName
  }

  // ---------- running ----------

  /** Throws Incomplete when the line needs another one, as after an open quote. */
  check(text: string) { try { parse(text, this.aliases) } catch (e) { if (e instanceof Incomplete) throw e } }
  /** Runs source text. Syntax problems are reported, not thrown. */
  *source(text: string, io: Io): Run<number> {
    let list: List
    try { list = parse(text, this.depth ? new Map() : this.aliases) } catch (e) {
      if (e instanceof Incomplete) {
        io.err.write('bash: syntax error: unexpected end of file\n')
      } else if (e instanceof SyntaxErr) io.err.write(`bash: ${e.message}\n`)
      else if (e instanceof NotYet) io.err.write(e.message + '\n')
      else throw e
      return (this.status = 2)
    }
    return yield* this.list(list, io)
  }
  *list(l: List, io: Io): Run<number> {
    for (const { op, pipe } of l.items) {
      if ((op === '&&' && this.status !== 0) || (op === '||' && this.status === 0)) continue
      this.status = yield* this.pipeline(pipe, io)
    }
    return this.status
  }
  private *pipeline(p: Pipeline, io: Io): Run<number> {
    let code = 0, src = io.in
    for (let i = 0; i < p.cmds.length; i++) {
      if (i === p.cmds.length - 1) {
        const last: Io = { ...io, in: src }
        code = p.cmds.length > 1 ? yield* this.subshell(() => this.command(p.cmds[i], last)) : yield* this.command(p.cmds[i], last)
      } else {
        const out = textSink(), stage: Io = { ...io, in: src, out }
        yield* this.subshell(() => this.command(p.cmds[i], stage))
        src = new Source('pipe', out.text)
      }
    }
    return p.bang ? (code ? 0 : 1) : code
  }
  /** Runs with a copy of the shell's state: cd, variables and exit do not leak out. */
  *subshell(f: () => Run<number>): Run<number> {
    const { vars, aliases, marked, cwd, args, arg0 } = this
    this.marked = new Set(marked)
    this.vars = new Map([...vars].map(([k, x]) => [k, { ...x }]))
    this.aliases = new Map(aliases)
    this.depth++
    try { return yield* f() } catch (e) { if (e instanceof Exit) return e.code; throw e } finally {
      this.depth--
      Object.assign(this, { vars, aliases, marked, cwd, args, arg0 })
    }
  }
  private captureIo: Io | null = null
  /** Number of $( ) run so far: `x=$(false)` reports the substitution's exit code. */
  private subs = 0;
  *capture(body: List): Run<string> {
    const out = textSink(), io = this.captureIo!
    this.subs++
    this.status = yield* this.subshell(() => this.list(body, { ...io, out }))
    return out.text.replace(/\n+$/, '')
  }
  *runScript(text: string, arg0: string, args: string[], io: Io): Run<number> {
    const sh = this
    return yield* this.subshell(function* () {
      sh.args = args; sh.arg0 = arg0; sh.status = 0
      return yield* sh.source(text, io)
    })
  }

  private *command(cmd: Command, io: Io): Run<number> {
    const before = this.subs
    const keep = this.captureIo
    this.captureIo = io
    try {
      const argv = yield* expandWords(cmd.words, this)
      const assigns: [string, string][] = []
      for (const a of cmd.assigns) {
        const v = yield* expandValue(a.value, this)
        const val = a.add ? (this.get(a.name) ?? '') + v : v
        if (argv.length) assigns.push([a.name, val]); else this.set(a.name, val)
      }
      const inner = yield* this.redirect(cmd.redirs, io)
      if (!inner) return 1
      if (!argv.length) return this.subs === before ? 0 : this.status
      if (!assigns.length) return yield* this.run(argv, inner)
      // X=1 cmd: the variable exists only while cmd runs
      const saved = assigns.map(([k]) => [k, this.vars.get(k)] as const)
      for (const [k, v] of assigns) this.set(k, v, true)
      try { return yield* this.run(argv, inner) } finally { for (const [k, v] of saved) if (v) this.vars.set(k, v); else this.vars.delete(k) }
    } finally { this.captureIo = keep }
  }

  private *redirect(rs: Redir[], io: Io): Run<Io | null> {
    const fd = { ...io }
    for (const r of rs) {
      if (r.op === '<<<') { fd.in = new Source('pipe', (yield* expandValue(r.to, this, false)) + '\n'); continue }
      const to = yield* expandWords([r.to], this)
      if (to.length !== 1) { io.err.write(`bash: ${r.to.raw}: ambiguous redirect\n`); return null }
      const [name] = to
      if (r.op === '>&' || r.op === '<&') {
        if (name === '-') { if (r.fd === 1) fd.out = nullSink(); else if (r.fd === 2) fd.err = nullSink(); else fd.in = new Source('pipe'); continue }
        if (/^[012]$/.test(name) && (r.op === '<&' || r.fd > 2 || name === '0')) { io.err.write(notPart('this way of copying a file descriptor') + '\n'); return null }
        if (!/^[12]$/.test(name)) { io.err.write(`bash: ${name}: Bad file descriptor\n`); return null }
        const s = name === '1' ? fd.out : name === '2' ? fd.err : null
        if (s) { if (r.fd === 1) fd.out = s; else if (r.fd === 2) fd.err = s }
        continue
      }
      if (r.fd > 2) { io.err.write(notPart('file descriptors above 2', true) + '\n'); return null }
      try {
        if (r.op === '<') {
          if (name === '/dev/null') { fd.in = new Source('pipe'); continue }
          const h = this.vfs.need(this.cwd, name)
          if (!this.vfs.can(h.node, h.path, 4)) throw new SysError('EACCES')
          fd.in = new Source('file', h.node)
          continue
        }
        const sink = this.open(name, r.op.endsWith('>>'), fd)
        if (r.op[0] === '&') fd.out = fd.err = sink
        else if (r.fd === 2) fd.err = sink
        else fd.out = sink
      } catch (e) {
        if (!(e instanceof SysError)) throw e
        fd.err.write(`bash: ${name}: ${e.message}\n`)
        return null
      }
    }
    return fd
  }
  open(name: string, append: boolean, io?: Io): Sink {
    if (name === '/dev/null') return nullSink()
    if (name === '/dev/stdout' && io) return io.out
    if (name === '/dev/stderr' && io) return io.err
    const node = this.vfs.open(this.cwd, name, !append)
    return { tty: false, node, write(s) { node.text += s; node.mtime = Date.now() } }
  }

  /** Where a command name leads. */
  find(name: string): { t: 'program'; p: Program } | { t: 'builtin'; f: Cmd } | { t: 'file'; path: string } | null {
    const p = this.programs.get(name)
    if (p) return { t: 'program', p }
    if (Object.hasOwn(BUILTINS, name)) return { t: 'builtin', f: BUILTINS[name] }
    const path = this.which(name)[0]
    return path ? { t: 'file', path } : null
  }
  /** Executable files called `name` along PATH. */
  which(name: string): string[] {
    if (!name) return []
    if (name.includes('/')) { const h = this.vfs.peek(this.cwd, name); return h && h.node.type === 'f' && this.vfs.can(h.node, h.path, 1) ? [name] : [] }
    return (this.get('PATH') ?? '').split(':').map(d => (d || '.') + '/' + name).filter(p => {
      const h = this.vfs.peek(this.cwd, p)
      return h?.node.type === 'f' && this.vfs.can(h.node, h.path, 1)
    })
  }

  *run(argv: string[], io: Io): Run<number> {
    const [name, ...args] = argv
    const say = (msg: string, code: number) => { io.err.write(msg + '\n'); return code }
    if (name.includes('/')) {
      let hit
      try { hit = this.vfs.need(this.cwd, name) } catch (e) {
        if (!(e instanceof SysError)) throw e
        return say(`bash: ${name}: ${e.message}`, e.code === 'ENOENT' ? 127 : 126)
      }
      if (hit.node.type === 'd') return say(`bash: ${name}: Is a directory`, 126)
      if (!this.vfs.can(hit.node, hit.path, 1)) return say(`bash: ${name}: Permission denied`, 126)
      return yield* this.runFile(hit.path, argv, io)
    }
    const f = this.find(name)
    if (!f) {
      if (MISSING.has(name)) return say(notPart(`\`${name}\``), 127)
      this.near = name ? this.nearest(name) : null
      return say(`${name}: command not found`, 127)
    }
    if (f.t === 'program') return yield* runProgram(new Ctx(this, name, args, io), f.p)
    if (f.t === 'file') { this.hashed.add(name); return yield* this.runFile(f.path, argv, io) }
    return yield* this.call(f.f, new Ctx(this, name, args, io))
  }
  private *runFile(path: string, argv: string[], io: Io): Run<number> {
    const base = path.replace(/^.*\//, '')
    const p = this.programs.get(base)
    if (p) return yield* runProgram(new Ctx(this, argv[0], argv.slice(1), io), p)
    const text = this.vfs.need(this.cwd, path).node.text
    if (text.startsWith(STUB)) {
      const real = text.slice(STUB.length, -1)
      if (Object.hasOwn(COMMANDS, real)) return yield* this.call(COMMANDS[real], new Ctx(this, argv[0], argv.slice(1), io))
    }
    if (text.startsWith('#!') && !/^#!\s*\S*\/(env\s+)?(ba|da)?sh\b/.test(text)) {
      io.err.write(notPart(`running scripts with ${/^#!\s*(.*)/.exec(text)![1]}`) + '\n')
      return 126
    }
    return yield* this.runScript(text, argv[0], argv.slice(1), io)
  }
  private *call(f: Cmd, c: Ctx): Run<number> {
    try {
      const short = c.name.replace(/^.*\//, '')
      const builtin = BUILTINS[short] === f, v = versionOf(short)
      if (wants('--help', c.args, short, builtin)) { c.out(helpText(short, builtin)); return 0 }
      if (v && wants('--version', c.args, short, builtin)) { c.out(v + '\n' + gym('simulated from the documented behaviour of this version') + '\n'); return 0 }
      const r = f(c)
      const code = typeof r === 'object' ? yield* r : r
      return code ?? c.code
    } catch (e) {
      if (!(e instanceof Fail)) throw e
      c.err(e.message + '\n')
      return e.code
    }
  }

  /** Every name that can be typed as a command. */
  commandNames(): string[] {
    const s = new Set([...Object.keys(BUILTINS), ...this.aliases.keys(), ...this.programs.keys()])
    for (const d of (this.get('PATH') ?? '').split(':')) {
      const h = this.vfs.peek(this.cwd, d || '.')
      if (h?.node.type === 'd') for (const [k, n] of h.node.kids) if (n.type === 'f' && this.vfs.can(n, h.path + '/' + k, 1)) s.add(k)
    }
    return [...s]
  }
  private nearest(name: string): string | null {
    const low = name.toLowerCase(), key = (s: string) => [...s].sort().join('')
    let best: [number, string] | null = null
    for (const n of this.commandNames()) {
      if (n.length < 2) continue
      const d = distance(low, n)
      if (d > (Math.min(low.length, n.length) <= 3 ? 1 : 2) || low.length < 2) continue
      const score = d + (key(low) === key(n) ? -0.5 : 0) + (n[0] === low[0] ? -0.25 : 0)
      if (!best || score < best[0]) best = [score, n]
    }
    return best?.[1] ?? null
  }
}

/** Edit distance where swapping two neighbours counts as one. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
