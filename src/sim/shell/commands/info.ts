/** Commands about the system, the environment and time; and those that open a full-screen program. */
import { basename as base, dirname as dir } from '../../fs.ts'
import { printable, Pager } from '../pager.ts'
import { SysError } from '../vfs.ts'
import { lines, parseDate, q, strftime } from './types.ts'
import type { Cmd, Ctx, Run } from './types.ts'
import { apropos, manPage } from './docs.ts'

const none = (c: Ctx) => { const o = c.opts(''); if (o.rest.length) c.usage(`extra operand ‘${o.rest[0]}’`) }
export const whoami: Cmd = c => { none(c); c.out(c.vfs.fs.user + '\n') }
export const hostname: Cmd = c => {
  const o = c.opts('sfiI', { short: 's', fqdn: 'f', long: 'f' }, 'aAbdFy')
  if (o.rest.length) c.fail('you must be root to change the host name')
  c.out(o.has('i') ? '127.0.1.1\n' : o.has('I') ? '10.0.2.15 \n' : 'gym\n')
}
export const uname: Cmd = c => {
  const o = c.opts('asnrvmpio', { all: 'a', 'kernel-name': 's', nodename: 'n', 'kernel-release': 'r', 'kernel-version': 'v', machine: 'm', processor: 'p', 'hardware-platform': 'i', 'operating-system': 'o' })
  if (o.rest.length) c.usage(`extra operand ‘${o.rest[0]}’`)
  const v: [string, string][] = [['s', 'Linux'], ['n', 'gym'], ['r', '6.8.0-45-generic'], ['v', '#45-Ubuntu SMP PREEMPT_DYNAMIC Fri Aug 30 12:02:04 UTC 2024'], ['m', 'x86_64'], ['p', 'x86_64'], ['i', 'x86_64'], ['o', 'GNU/Linux']]
  c.out(v.filter(([f]) => o.has('a') || o.has(f) || (!o.list.length && f === 's')).map(x => x[1]).join(' ') + '\n')
}
export const id: Cmd = c => {
  const o = c.opts('ugGnr', { user: 'u', group: 'g', groups: 'G', name: 'n', real: 'r' }, 'zZa')
  const who = o.rest[0] ?? c.vfs.fs.user
  if (who !== c.vfs.fs.user && who !== 'root' && c.vfs.fs.get('/home/' + who)?.type !== 'd') c.fail(`‘${who}’: no such user`)
  const n = c.vfs.uid(who), one = ['u', 'g', 'G'].filter(f => o.has(f))
  if (one.length > 1) c.fail('cannot print "only" of more than one choice')
  if (!one.length && o.has('n')) c.fail('cannot print only names or real IDs in default format')
  c.out(one.length ? `${o.has('n') ? who : n}\n` : `uid=${n}(${who}) gid=${n}(${who}) groups=${n}(${who})\n`)
}
export const date: Cmd = c => {
  const o = c.opts('uRd:I', { utc: 'u', universal: 'u', 'rfc-email': 'R', 'date:': 'd', 'iso-8601?': 'I' }, 'frs --file --reference --set --rfc-3339 --debug')
  const when = o.has('d') ? parseDate(o.get('d')!) ?? c.fail(`invalid date ‘${o.get('d')}’`) : Date.now()
  const f = o.rest[0]
  if (o.rest.length > 1) c.usage(`extra operand ‘${o.rest[1]}’`)
  if (f !== undefined && !f.startsWith('+')) c.fail(/^\d+$/.test(f) ? 'cannot set date: Operation not permitted' : `invalid date ‘${f}’`)
  const iso = { '': '%F', date: '%F', hours: '%FT%H+00:00', minutes: '%FT%H:%M+00:00', seconds: '%FT%H:%M:%S+00:00' }[o.get('I') ?? '']
  c.out(strftime(f !== undefined ? f.slice(1) : o.has('R') ? '%a, %d %b %Y %T %z' : o.has('I') ? iso ?? c.usage(`invalid argument ${q(o.get('I')!)} for ‘--iso-8601’`) : '%a %b %e %H:%M:%S %Z %Y', when) + '\n')
}
const BOOT = Date.now() - (3 * 86400 + 4 * 3600 + 5 * 60) * 1000
export const uptime: Cmd = c => {
  const o = c.opts('ps', { pretty: 'p', since: 's' })
  const now = Date.now(), m = Math.floor((now - BOOT) / 6e4), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24, mi = m % 60
  if (o.has('p')) c.out(`up ${d} days, ${h} hour${h === 1 ? '' : 's'}, ${mi} minute${mi === 1 ? '' : 's'}\n`)
  else if (o.has('s')) c.out(strftime('%F %T', BOOT) + '\n')
  else c.out(` ${strftime('%T', now)} up ${d} days, ${h}:${String(mi).padStart(2, '0')},  1 user,  load average: 0.08, 0.03, 0.01\n`.replace(/up (\d+ days,) (\d):/, 'up $1  $2:'))
}

export const env: Cmd = function* (c) {
  c.trouble = 125
  const add: [string, string][] = [], drop: string[] = []
  let i = 0, clean = false
  for (; i < c.args.length; i++) {
    const a = c.args[i]
    if (a === '-i' || a === '-' || a === '--ignore-environment') clean = true
    else if (a === '-u') { const v = c.args[++i]; if (v === undefined) c.usage("option requires an argument -- 'u'"); drop.push(v) }
    else if (a.startsWith('-u')) drop.push(a.slice(2))
    else if (a === '--') { i++; break }
    else if (a.startsWith('-')) c.usage(a.startsWith('--') ? `unrecognized option '${a}'` : `invalid option -- '${a[1]}'`)
    else if (/^[^=]+=/.test(a)) add.push([a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])
    else break
  }
  const argv = c.args.slice(i), sh = c.sh, keep = sh.vars
  return yield* sh.subshell(function* (): Run<number> {
    const base = clean ? new Map<string, { v: string; exported: boolean }>() : new Map([...keep].filter(([, x]) => x.exported))
    for (const d of drop) base.delete(d)
    for (const [k, v] of add) base.set(k, { v, exported: true })
    sh.vars = base
    if (!argv.length) { for (const [k, v] of sh.env()) c.out(`${k}=${v}\n`); return 0 }
    const real = sh.programs.has(argv[0]) ? argv[0] : sh.which(argv[0])[0] ?? (clean && !sh.vars.has('PATH') ? (sh.vfs.peek('/', '/usr/bin/' + argv[0]) ? '/usr/bin/' + argv[0] : undefined) : undefined)
    if (!real) { c.warn(`‘${argv[0]}’: No such file or directory`); return 127 }
    return yield* sh.run([real, ...argv.slice(1)], c.io)
  })
}
export const printenv: Cmd = c => {
  if (!c.args.length) { for (const [k, v] of c.sh.env()) c.out(`${k}=${v}\n`); return }
  for (const a of c.args) { const v = c.sh.vars.get(a); if (v?.exported) c.out(v.v + '\n'); else c.code = 1 }
}
export const which: Cmd = c => {
  const o = c.opts('as')
  for (const a of o.rest) {
    const hits = c.sh.which(a)
    if (!hits.length) c.code = 1
    if (!o.has('s')) for (const h of o.has('a') ? hits : hits.slice(0, 1)) c.out(h + '\n')
  }
}
export const basename: Cmd = c => {
  const o = c.opts('as:', { multiple: 'a', 'suffix:': 's' }, 'z')
  if (!o.rest.length) c.usage('missing operand')
  const many = o.has('a') || o.has('s')
  if (!many && o.rest.length > 2) c.usage(`extra operand ‘${o.rest[2]}’`)
  const suf = many ? o.get('s') ?? '' : o.rest[1] ?? ''
  for (const p of many ? o.rest : o.rest.slice(0, 1)) { const b = p === '' ? '' : base(p); c.out((suf && b !== suf && b.endsWith(suf) ? b.slice(0, -suf.length) : b) + '\n') }
}
export const dirname: Cmd = c => {
  const o = c.opts('', {}, 'z')
  if (!o.rest.length) c.usage('missing operand')
  for (const p of o.rest) c.out((/^\/+$/.test(p) ? '/' : dir(p)) + '\n')
}
export const seq: Cmd = c => {
  const o: { s: string; w: boolean } = { s: '\n', w: false }, rest: string[] = []
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i]
    if (/^-(\d|\.\d)/.test(a) || a[0] !== '-') rest.push(a)
    else if (a === '-w' || a === '--equal-width') o.w = true
    else if (a === '-s' || a === '--separator') o.s = c.args[++i] ?? c.usage("option requires an argument -- 's'")
    else if (a.startsWith('-s')) o.s = a.slice(2)
    else if (a.startsWith('--separator=')) o.s = a.slice(12)
    else if (a.startsWith('-f') || a.startsWith('--format')) c.notYet('option -f')
    else c.usage(`invalid option -- '${a[1] ?? ''}'`)
  }
  if (!rest.length) c.usage('missing operand')
  if (rest.length > 3) c.usage(`extra operand ‘${rest[3]}’`)
  for (const r of rest) if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(r)) c.usage(`invalid floating point argument: ‘${r}’`)
  const places = (s: string) => /\.(\d+)/.exec(s)?.[1].length ?? 0
  const first = rest.length > 1 ? rest[0] : '1', step = rest.length > 2 ? rest[1] : '1', last = rest[rest.length - 1]
  if (Number(step) === 0) c.usage(`invalid Zero increment value: ‘${step}’`)
  const p = Math.max(places(first), places(step)), out: string[] = [], k = 10 ** Math.max(p, places(last))
  const a = Math.round(Number(first) * k), d = Math.round(Number(step) * k), b = Math.round(Number(last) * k)
  for (let x = a; d > 0 ? x <= b : x >= b; x += d) { if (out.length >= 1e6) break; out.push((x / k).toFixed(p)) }
  const w = o.w ? Math.max(first.length + (p && !places(first) ? p + 1 : 0), ...out.map(s => s.length)) : 0
  if (out.length) c.out(out.map(s => (s[0] === '-' ? '-' + s.slice(1).padStart(w - 1, '0') : s.padStart(w, '0'))).join(o.s) + '\n')
}
export const sleep: Cmd = c => {
  const o = c.opts('')
  if (!o.rest.length) c.usage('missing operand')
  for (const a of o.rest) if (!/^(\d+\.?\d*|\.\d+)[smhd]?$/.test(a)) c.usage(`invalid time interval ‘${a}’`)
}
export const clear: Cmd = c => { if (c.tty) c.sh.clearScreen() }

// ---------- full-screen programs ----------

const pagerCmd = (kind: 'less' | 'more'): Cmd => function* (c) {
  let atEnd = false, pattern = ''
  const plus = c.args.findIndex(a => a.startsWith('+'))
  if (plus >= 0) { const p = c.args.splice(plus, 1)[0]; if (/^\+[G>]$/.test(p)) atEnd = true; else if (/^\+\/./.test(p)) pattern = p.slice(2); else c.notYet(`starting with ${p}`) }
  const o = c.opts('NSiIRrFXeEMm', { 'LINE-NUMBERS': 'N', 'chop-long-lines': 'S', 'ignore-case': 'i', 'RAW-CONTROL-CHARS': 'R', 'quit-if-one-screen': 'F', 'no-init': 'X' }, 'abBcCdDfgGhjJkKLnoOpPqQstTuUVwWxyz')
  if (!o.rest.length && c.io.in.kind === 'tty') {
    if (kind === 'more') c.usage('bad usage')
    c.err('Missing filename ("less --help" for help)\n')
    return 1
  }
  if (o.rest.length > 1) c.notYet('opening more than one file')
  const p = o.rest[0] ?? '-'
  let text: string
  try {
    if (p !== '-' && c.vfs.isDir(c.cwd, p)) { c.err(kind === 'less' ? `${p} is a directory\n` : `\n*** ${p}: directory ***\n\n`); return kind === 'less' ? 1 : 0 }
    text = p === '-' ? yield* c.io.in.read() : c.vfs.read(c.cwd, p)
  } catch (e) {
    if (!(e instanceof SysError)) throw e
    c.err(kind === 'less' ? `${p}: ${e.message}\n` : `more: cannot open ${p}: ${e.message}\n`)
    return 1
  }
  if (!c.tty) { c.out(text); return }
  const ls = lines(text)
  const fits = ls.reduce((a, l) => a + Math.max(1, Math.ceil(printable(l).length / c.cols)), 0) < c.sh.rows
  if (fits && (kind === 'more' || o.has('F'))) { c.out(text && !text.endsWith('\n') ? text + '\n' : text); return }
  const app = new Pager({ kind, name: p === '-' ? undefined : p, lines: ls.map(printable), numbers: o.has('N'), chop: o.has('S'), icase: o.has('i') || o.has('I'), atEnd })
  app.resize(c.cols, c.sh.rows)
  if (pattern) for (const k of ['/', ...pattern, '<CR>']) app.feed(k)
  yield { t: 'app', app }
}
export const less = pagerCmd('less')
export const more = pagerCmd('more')

export const man: Cmd = function* (c) {
  const o = c.opts('kf', { apropos: 'k', whatis: 'f' }, 'aCdDeEHiIKlLmMPrRsStTuwWxXZ7 --all --where')
  const names = o.rest.filter(a => !/^[1-8]$/.test(a))
  if (o.has('k') || o.has('f')) {
    if (!names.length) c.fail('apropos what?')
    const hits = apropos(names, o.has('f'))
    if (!hits.length) { c.err(`${names[0]}: nothing appropriate.\n`); return 16 }
    c.out(hits.join('\n') + '\n')
    return
  }
  if (!names.length) { c.err(`What manual page do you want?\nFor example, try 'man man'.\n`); return 1 }
  for (const n of names) {
    const page = manPage(n, Math.min(c.tty ? c.cols : 80, 100))
    if (!page) { c.err(`No manual entry for ${n}\n`); c.code = 16; continue }
    if (!c.tty) { c.out(page.lines.map(l => l.map(x => x.c).join('').trimEnd()).join('\n') + '\n'); continue }
    const app = new Pager({ kind: 'man', name: page.title, lines: page.lines })
    app.resize(c.cols, c.sh.rows)
    yield { t: 'app', app }
  }
}

export const nvim: Cmd = function* (c) {
  const o = c.opts('', {}, 'bcdelmnoOpqrRsStuUVwWxyzZ --clean --cmd --headless --listen --version --startuptime')
  const files = o.rest.filter(a => !a.startsWith('+'))
  if (files.length < o.rest.length) c.notYet('starting with a + command')
  if (files.length > 1) c.notYet('opening more than one file')
  if (files[0] === '-') c.notYet('reading from standard input')
  if (!c.tty) c.notYet('running without a terminal')
  const p = files[0]
  let path: string | undefined
  if (p !== undefined) {
    const h = c.vfs.peek(c.cwd, p)
    if (h?.node.type === 'd') c.notYet(`opening a folder (${q(p)})`)
    // A new file keeps the name as typed; an existing one is opened where it really is.
    path = h ? h.path : c.vfs.fs.resolve(c.cwd, p)
  }
  yield { t: 'app', app: c.sh.o.openVim({ fs: c.vfs.fs, cwd: c.cwd, path, emit: c.sh.o.emit }) }
}

/** `bash script.sh`: runs a script in a subshell. */
export const bash: Cmd = function* (c) {
  const a = c.args[0]
  if (a === '-c') {
    if (c.args[1] === undefined) { c.err('bash: -c: option requires an argument\n'); return 2 }
    return yield* c.sh.runScript(c.args[1], c.args[2] ?? 'bash', c.args.slice(3), c.io)
  }
  if (a === undefined) { if (c.io.in.kind !== 'tty') return yield* c.sh.runScript(yield* c.io.in.read(), 'bash', [], c.io); c.notYet('a shell inside the shell') }
  if (a.startsWith('-')) c.notYet(`option ${a}`)
  const name = base(a)
  if (c.sh.programs.has(name) && c.vfs.peek(c.cwd, a)) return yield* c.sh.run([name, ...c.args.slice(1)], c.io)
  let text: string
  try { text = c.vfs.read(c.cwd, a) } catch (e) {
    if (!(e instanceof SysError)) throw e
    c.err(`${c.name}: ${a}: ${e.message}\n`)
    return e.code === 'ENOENT' ? 127 : 126
  }
  return yield* c.sh.runScript(text, a, c.args.slice(1), c.io)
}
