/** Commands that live inside bash itself. */
import { ansiEscape, gym } from '../parse.ts'
import { Exit } from '../exec.ts'
import { SysError } from '../vfs.ts'
import type { Cmd, Ctx } from './types.ts'
import { BUILTINS, DOCS, helpText } from './index.ts'

/** bash prefixes its own messages with "bash: ". */
const say = (c: Ctx, msg: string, code = 1) => { c.err(`bash: ${c.name}: ${msg}\n`); c.code = code }
const NAME = /^[A-Za-z_]\w*$/

export const cd: Cmd = c => {
  const args = c.args[0] === '--' ? c.args.slice(1) : c.args.filter((a, i) => !(i === 0 && /^-[LP]$/.test(a)))
  const physical = c.args[0] === '-P'
  if (args.length > 1) return say(c, 'too many arguments')
  let to = args[0]
  if (to === undefined) {
    const h = c.sh.get('HOME')
    if (!h) return say(c, 'HOME not set')
    to = h
  } else if (to === '-') {
    const o = c.sh.get('OLDPWD')
    if (!o) return say(c, 'OLDPWD not set')
    to = o
  } else if (/^-./.test(to)) return say(c, `${to.slice(0, 2)}: invalid option\ncd: usage: cd [-L|[-P [-e]] [-@]] [dir]`, 2)
  if (to === '') return
  try {
    // bash tries the path with a/.. removed as text first, which is why `cd ..` leaves a symlinked folder by name
    const logical = c.vfs.fs.resolve(c.cwd, to.replace(/^~/, './~'))
    const h = c.vfs.need('/', physical ? c.vfs.need(c.cwd, to).path : logical)
    // ...but every folder named before a `..` must exist
    let at = to.startsWith('/') ? '/' : c.cwd
    for (const s of to.split('/')) { if (s === '..' && at !== c.cwd && !c.vfs.isDir('/', at)) throw new SysError('ENOENT'); at = c.vfs.fs.resolve(at, s.replace(/^~/, './~')) }
    if (h.node.type !== 'd') throw new SysError('ENOTDIR')
    if (!c.vfs.can(h.node, h.path, 1)) throw new SysError('EACCES')
    const old = c.cwd
    c.sh.cwd = physical ? h.path : logical
    c.sh.set('OLDPWD', old); c.sh.set('PWD', c.sh.cwd)
    if (args[0] === '-') c.out(c.sh.cwd + '\n')
  } catch (e) {
    if (!(e instanceof SysError)) throw e
    say(c, `${to}: ${e.message}`)
  }
}

export const pwd: Cmd = c => {
  for (const a of c.args) if (/^-[^LP]/.test(a)) return say(c, `${a.slice(0, 2)}: invalid option\npwd: usage: pwd [-LP]`, 2)
  c.out((c.args.includes('-P') ? c.vfs.peek('/', c.cwd)?.path ?? c.cwd : c.cwd) + '\n')
}

/** Escapes for echo -e. Returns null in `stop` when \c ends the output. */
function unescape(s: string): { s: string; stop: boolean } {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '\\' || i + 1 >= s.length) { out += s[i]; continue }
    if (s[i + 1] === 'c') return { s: out, stop: true }
    const oct = /^0([0-7]{0,3})/.exec(s.slice(i + 1))
    const e = oct ? ([String.fromCharCode(parseInt(oct[1] || '0', 8) & 255), oct[0].length] as const) : /['"?1-7]/.test(s[i + 1]) ? null : ansiEscape(s, i + 1)
    if (e) { out += e[0]; i += e[1] } else out += '\\'
  }
  return { s: out, stop: false }
}
export const echo: Cmd = c => {
  let nl = true, esc = false, i = 0
  for (; i < c.args.length && /^-[neE]+$/.test(c.args[i]); i++) for (const f of c.args[i].slice(1)) { if (f === 'n') nl = false; else esc = f === 'e' }
  const s = c.args.slice(i).join(' '), r = esc ? unescape(s) : { s, stop: false }
  c.out(r.s + (nl && !r.stop ? '\n' : ''))
}

export const printf: Cmd = c => {
  const args = c.args[0] === '--' ? c.args.slice(1) : c.args
  if (!args.length) { c.err('printf: usage: printf [-v var] format [arguments]\n'); return 2 }
  if (args[0] === '-v') c.notYet('option -v')
  const f = args[0], rest = args.slice(1)
  let k = 0, out = '', stop = false
  const num = (s: string | undefined): number => {
    if (s === undefined || s === '') return 0
    if (/^['"]/.test(s)) return s.codePointAt(1) ?? 0
    const t = s.trim(), m = /^[+-]?(0x[0-9a-f]+|\d+)$/i.exec(t)
    const n = m ? (/^[+-]?0[0-7]+$/.test(t) ? parseInt(t, 8) : t[0] === '-' && /x/i.test(t) ? -Number(t.slice(1)) : Number(t)) : /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : NaN
    if (Number.isNaN(n)) { c.out(out); out = ''; say(c, `${s}: invalid number`); return parseFloat(t) || 0 }
    return n
  }
  do {
    for (let i = 0; i < f.length && !stop; i++) {
      if (f[i] === '\\') {
        if (f[i + 1] === 'c') { stop = true; break }
        const e = ansiEscape(f, i + 1)
        if (e) { out += e[0]; i += e[1] } else out += '\\'
        continue
      }
      if (f[i] !== '%') { out += f[i]; continue }
      if (f[i + 1] === '%') { out += '%'; i++; continue }
      const m = /^%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d*))?(?:[hlLjzt]*)([a-zA-Z])?/.exec(f.slice(i))!
      const conv = m[4] ?? ''
      if (!'sbqcdiuxXofFeEgG'.includes(conv) || !conv) {
        c.out(out); say(c, conv ? `\`${conv}': invalid format character` : "`%': missing format character")
        return 1
      }
      i += m[0].length - 1
      let flags = m[1], width = m[2] === '*' ? num(rest[k++]) : Number(m[2] ?? 0)
      const prec = m[3] === undefined ? undefined : m[3] === '*' ? num(rest[k++]) : Number(m[3] || 0)
      if (width < 0) { flags += '-'; width = -width }
      const a = rest[k++]
      let s: string, numeric = false
      if (conv === 's') s = (a ?? '').slice(0, prec)
      else if (conv === 'c') s = (a ?? '').slice(0, 1)
      else if (conv === 'b') { const u = unescape(a ?? ''); s = u.s; stop = u.stop }
      else if (conv === 'q') s = a === undefined || a === '' ? "''" : a.replace(/[^\w@%+=:,./-]/g, '\\$&')
      else {
        numeric = true
        const n = num(a)
        if ('diu'.includes(conv)) {
          const v = Math.trunc(n)
          if (!Number.isInteger(n)) { c.out(out); out = ''; say(c, `${a}: invalid number`) }
          s = String(Math.abs(v)).padStart(prec ?? 0, '0'); if (v < 0) s = '-' + s
        } else if ('xXo'.includes(conv)) {
          s = (n < 0 ? BigInt.asUintN(64, BigInt(Math.trunc(n))) : BigInt(Math.trunc(n))).toString(conv === 'o' ? 8 : 16)
          if (flags.includes('#') && n) s = (conv === 'o' ? '0' : '0x') + s
          if (conv === 'X') s = s.toUpperCase()
        } else if (conv === 'f' || conv === 'F') s = n.toFixed(prec ?? 6)
        else if (conv === 'e' || conv === 'E') { s = n.toExponential(prec ?? 6).replace(/e([+-])(\d)$/, 'e$10$2'); if (conv === 'E') s = s.toUpperCase() }
        else { const g = Number(n.toPrecision(prec || (prec === 0 ? 1 : 6))), x = g ? Math.floor(Math.log10(Math.abs(g))) : 0; s = x < -4 || x >= (prec ?? 6) ? g.toExponential().replace(/e([+-])(\d)$/, 'e$10$2') : String(g) }
        if (n >= 0 && flags.includes('+')) s = '+' + s; else if (n >= 0 && flags.includes(' ')) s = ' ' + s
      }
      if (flags.includes('-')) s = s.padEnd(width)
      else if (numeric && flags.includes('0')) { const sign = /^[+ -]/.exec(s)?.[0] ?? ''; s = sign + s.slice(sign.length).padStart(width - sign.length, '0') } else s = s.padStart(width)
      out += s
    }
  } while (k < rest.length && k > 0 && !stop)
  c.out(out)
}

const dq = (s: string) => `"${s.replace(/[\\"$`]/g, '\\$&')}"`
const sq = (s: string) => `'${s.replaceAll("'", "'\\''")}'`
export const export_: Cmd = c => {
  const args = c.args.filter(a => a !== '-p' && a !== '--')
  const un = args[0] === '-n'
  if (un) args.shift()
  else if (/^-./.test(args[0] ?? '')) return say(c, `${args[0].slice(0, 2)}: invalid option\nexport: usage: export [-n] [name[=value] ...] or export -p`, 2)
  if (!args.length) {
    for (const [k, v] of c.sh.env().sort((a, b) => (a[0] < b[0] ? -1 : 1))) c.out(`declare -x ${k}=${dq(v)}\n`)
    return
  }
  for (const a of args) {
    const eq = a.indexOf('='), name = eq < 0 ? a : a.slice(0, eq)
    if (!NAME.test(name)) { say(c, `\`${a}': not a valid identifier`); continue }
    if (eq >= 0) c.sh.set(name, a.slice(eq + 1), !un)
    else { const v = c.sh.vars.get(name); if (v) v.exported = !un; else if (un) c.sh.marked.delete(name); else c.sh.marked.add(name) }
  }
}
export const unset: Cmd = c => {
  for (const a of c.args) {
    if (a === '-v') continue
    if (!NAME.test(a)) say(c, `\`${a}': not a valid identifier`); else { c.sh.vars.delete(a); c.sh.marked.delete(a) }
  }
}
export const alias: Cmd = c => {
  const show = (k: string, v: string) => c.out(`alias ${k}=${sq(v)}\n`)
  const args = c.args.filter(a => a !== '-p')
  if (!args.length) for (const [k, v] of [...c.sh.aliases].sort((a, b) => (a[0] < b[0] ? -1 : 1))) show(k, v)
  for (const a of args) {
    const eq = a.indexOf('=', 1)
    if (eq > 0) {
      const k = a.slice(0, eq)
      if (/[\s/$`=|&;()<>'"\\]/.test(k)) say(c, `\`${k}': invalid alias name`); else c.sh.aliases.set(k, a.slice(eq + 1))
    } else if (c.sh.aliases.has(a)) show(a, c.sh.aliases.get(a)!)
    else say(c, `${a}: not found`)
  }
}
export const unalias: Cmd = c => {
  if (!c.args.length) { c.err('unalias: usage: unalias [-a] name [name ...]\n'); return 2 }
  if (c.args[0] === '-a') { c.sh.aliases.clear(); return }
  for (const a of c.args) if (!c.sh.aliases.delete(a)) say(c, `${a}: not found`)
}
export const history: Cmd = c => {
  const h = c.sh.history, a = c.args[0]
  if (a === '-c') { h.length = 0; return }
  if (a !== undefined && /^-/.test(a)) c.notYet(`option ${a}`)
  if (a !== undefined && !/^\d+$/.test(a)) return say(c, `${a}: numeric argument required`, 2)
  const from = a === undefined ? 0 : Math.max(0, h.length - Number(a))
  for (let i = from; i < h.length; i++) c.out(`${String(i + 1).padStart(5)}  ${h[i]}\n`)
}
const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'function', 'select', 'time', '{', '}', '!', '[[', ']]', 'in', 'coproc'])
export const type: Cmd = c => {
  const flag = /^-[atpP]+$/.test(c.args[0] ?? '') ? c.args[0] : '', all = flag.includes('a'), t = flag.includes('t')
  for (const n of flag ? c.args.slice(1) : c.args) {
    const hits: [string, string][] = []
    const a = c.sh.aliases.get(n), paths = c.sh.which(n)
    if (a !== undefined && !c.sh.depth) hits.push(['alias', `${n} is aliased to \`${a}'`])
    if (KEYWORDS.has(n)) hits.push(['keyword', `${n} is a shell keyword`])
    if (Object.hasOwn(BUILTINS, n)) hits.push(['builtin', `${n} is a shell builtin`])
    for (const p of paths) hits.push(['file', !all && c.sh.hashed.has(n) ? `${n} is hashed (${p})` : `${n} is ${p}`])
    if (!hits.length) { if (t) c.code = 1; else say(c, `${n}: not found`); continue }
    for (const h of all ? hits : hits.slice(0, 1)) c.out((t ? h[0] : h[1]) + '\n')
  }
}
export const true_: Cmd = () => 0
export const false_: Cmd = () => 1
export const exit: Cmd = c => {
  const a = c.args[0]
  if (c.sh.depth) {
    if (a !== undefined && !/^[+-]?\d+$/.test(a)) { say(c, `${a}: numeric argument required`, 2); throw new Exit(2) }
    throw new Exit(a === undefined ? c.sh.status : Number(a) & 255)
  }
  c.out(LOGOUT + '\n')
  return 0
}
export const LOGOUT = gym('logging out is switched off on this simulated machine, so the shell stays open')

export const source: Cmd = function* (c) {
  if (!c.args.length) { say(c, `filename argument required\n${c.name}: usage: ${c.name} filename [arguments]`, 2); return }
  let text: string
  try { text = c.vfs.read(c.cwd, c.args[0]) } catch (e) {
    if (!(e instanceof SysError)) throw e
    c.err(`bash: ${e.code === 'EISDIR' ? c.name + ': ' : ''}${c.args[0]}: ${e.code === 'EISDIR' ? 'is a directory' : e.message}\n`)
    return 1
  }
  const keep = c.sh.args
  if (c.args.length > 1) c.sh.args = c.args.slice(1)
  c.sh.status = 0
  try { return yield* c.sh.source(text, c.io) } finally { c.sh.args = keep }
}
export const help: Cmd = c => {
  const name = c.args[0]
  if (name !== undefined) {
    if (Object.hasOwn(BUILTINS, name)) { c.out(helpText(name, true)); return }
    c.err(`bash: help: no help topics match \`${name}'.  Try \`help help' or \`man -k ${name}' or \`info ${name}'.\n`)
    return 1
  }
  c.out('GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)\nThese shell commands are defined internally.  Type `help\' to see this list.\nType `help name\' to find out more about the function `name\'.\n\n')
  for (const n of Object.keys(BUILTINS).sort()) c.out(` ${DOCS[n]?.syn[0] ?? DOCS[n === '.' ? 'source' : 'exit'].syn.at(-1)!.replace(/^exit/, n)}\n`)
  c.out(gym('this list has only the built-in commands of this simulated machine; for programs such as ls, use man') + '\n')
}
