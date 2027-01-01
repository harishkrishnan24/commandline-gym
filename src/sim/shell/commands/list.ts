/** Commands that look at the file tree: ls, tree, find, du, df, stat, file, realpath, readlink. */
import type { FNode } from '../../fs.ts'
import { basename } from '../../fs.ts'
import { globRegex } from '../expand.ts'
import { blocksOf, join, links, modeString, sizeOf, SysError } from '../vfs.ts'
import { columns, versionOrder, human, parseDate, q, qIfNeeded, strftime } from './types.ts'
import type { Cmd, Run } from "./types.ts"
import { kind } from './files.ts'

const styleOf = (n: FNode) => (n.type === 'd' ? 'dir' : n.type === 'l' ? 'link' : n.mode & 0o111 ? 'exe' : '')
const suffix = (n: FNode) => (n.type === 'd' ? '/' : n.type === 'l' ? '@' : n.mode & 0o111 ? '*' : '')
const SIX_MONTHS = 31556952 / 2 * 1000
const lsDate = (ms: number) => strftime(Date.now() - ms < SIX_MONTHS && ms <= Date.now() ? '%b %e %H:%M' : '%b %e  %Y', ms)

interface Entry { name: string; path: string; n: FNode }

export const ls: Cmd = c => {
  c.trouble = 2
  const o = c.opts('alAh1RrtSdFCxinopGgsUXQNkvmBI:w:', {
    all: 'a', 'almost-all': 'A', 'human-readable': 'h', recursive: 'R', reverse: 'r', directory: 'd', classify: 'F', 'color?': '9', 'no-group': 'G',
    inode: 'i', 'numeric-uid-gid': 'n', size: 's', literal: 'N', 'quote-name': 'Q', 'time-style:': '8', 'group-directories-first': '7', 'sort:': '6', 'format:': '5', 'full-time': '4', 'ignore:': 'I', 'hide:': '3', 'ignore-backups': 'B', 'width:': 'w',
    'file-type': '2', 'indicator-style:': '0', kibibytes: 'k',
  }, 'bcfDHLquTZ --time --si --author --block-size --zero --dereference --context --escape --hyperlink')
  // --sort=size and --format=long are other ways to write -S and -l
  const word = (f: string, opt: string, map: Record<string, string>) => map[o.get(f) ?? ''] ?? (o.has(f) ? c.badValue(o.get(f)!, '--' + opt, Object.keys(map)) : '')
  const sortWord = word('6', 'sort', { none: 'U', size: 'S', time: 't', version: 'v', extension: 'X', name: '6', width: 'W' })
  const formatWord = word('5', 'format', { long: 'l', verbose: 'l', commas: 'm', horizontal: 'x', across: 'x', vertical: 'C', 'single-column': '1' })
  const markWord = word('0', 'indicator-style', { none: 'none', slash: 'p', 'file-type': '2', classify: 'F' })
  const order = o.list.map(x => (x[0] === '6' ? sortWord : x[0] === '5' ? formatWord : x[0] === '4' ? 'l' : x[0] === '0' ? markWord : x[0]))
  const pick = (set: string) => order.findLast(x => set.includes(x))
  const long = order.some(x => 'lnog'.includes(x)) && !'Cxm'.includes(order.findLast(x => 'lnogCxm'.includes(x))!)
  const colorArg = o.get('9')
  const color = colorArg !== undefined && colorArg !== 'never' && (colorArg === 'auto' ? c.tty : true)
  const layout = long ? 'l' : pick('1Cxm') ?? (c.tty ? 'C' : '1')
  const all = pick('aA'), sort = pick('tSUXvW6'), marks = order.findLast(x => 'Fp2'.includes(x) || x === 'none'), rev = o.has('r') ? -1 : 1
  const quote = (s: string) => (o.has('Q') ? `"${s.replace(/["\\]/g, '\\$&')}"` : o.has('N') || !c.tty ? s : qIfNeeded(s))

  const cmp = (a: Entry, b: Entry) => {
    const ext = (s: string) => /\.[^.]*$/.exec(s)?.[0] ?? ''
    const d = sort === 't' ? b.n.mtime - a.n.mtime : sort === 'S' ? sizeOf(b.n) - sizeOf(a.n) : sort === 'X' ? c.sh.compare(ext(a.name), ext(b.name)) : sort === 'v' ? versionOrder(a.name, b.name) : sort === 'W' ? a.name.length - b.name.length : 0
    return (o.has('7') ? Number(b.n.type === 'd') - Number(a.n.type === 'd') : 0) || (d || c.sh.compare(a.name, b.name)) * rev
  }
  const order_ = (es: Entry[]) => (sort === 'U' ? es : es.sort(cmp))
  const counts = long ? c.vfs.linkCounts() : null
  const style = order.findLast(x => x === '8' || x === '4') === '4' || (o.has('4') && !o.has('8')) ? 'full-iso' : o.get('8')
  const styles: Record<string, string> = { 'long-iso': '%Y-%m-%d %H:%M', 'full-iso': '%Y-%m-%d %H:%M:%S.%N %z', iso: '%Y-%m-%d ' }
  if (style !== undefined && style !== 'locale' && style[0] !== '+' && !styles[style]) c.badValue(style, 'time style', ['full-iso', 'long-iso', 'iso', 'locale', '+FORMAT (e.g., +%H:%M) for a \'date\'-style format'])
  const when = (ms: number) => (style === undefined || style === 'locale' ? lsDate(ms) : strftime(style[0] === '+' ? style.slice(1) : style === 'iso' && Date.now() - ms < SIX_MONTHS ? '%m-%d %H:%M' : styles[style], ms))

  const show = (es: Entry[], dir: boolean) => {
    if (long || o.has('s')) { if (dir) { const t = es.reduce((a, e) => a + blocksOf(e.n), 0); c.out(`total ${o.has('h') ? (t ? human(t * 1024) : '0') : t}\n`) } }
    const names = es.map(e => quote(e.name))
    // ls lines names up when some of them are shown in quotes
    const pad = c.tty && (long || layout !== '1') && !o.has('Q') && names.some((s, i) => s !== es[i].name)
    const shift = (i: number) => (pad && names[i] === es[i].name ? ' ' : '')
    const tail = es.map(e => (marks === 'F' ? suffix(e.n) : marks === '2' ? suffix(e.n).replace('*', '') : marks === 'p' && e.n.type === 'd' ? '/' : ''))
    const ino = es.map(e => (o.has('i') ? String(c.vfs.inode(e.n)) : '')), blk = es.map(e => (o.has('s') ? String(blocksOf(e.n)) : ''))
    const wi = Math.max(0, ...ino.map(s => s.length)), wb = Math.max(0, ...blk.map(s => s.length))
    const lead = (i: number) => (wi ? ino[i].padStart(wi) + ' ' : '') + (wb ? blk[i].padStart(wb) + ' ' : '')
    const name = (i: number) => { c.out(lead(i) + shift(i)); c.out(names[i], color ? styleOf(es[i].n) : '') }
    if (!long) {
      const width = es.map((_, i) => lead(i).length + shift(i).length + [...names[i]].length + tail[i].length)
      if (layout === '1') { es.forEach((_, i) => { name(i); c.out(tail[i] + '\n') }); return }
      const wide = o.has('w') ? (/^\d+$/.test(o.get('w')!) ? Number(o.get('w')) || Infinity : c.fail(`invalid line width: ‘${o.get('w')}’`)) : c.tty ? c.cols : 80
      if (layout === 'm') {
        let x = 0
        es.forEach((_, i) => {
          const end = i === es.length - 1
          if (i) { if (x + 1 + width[i] + (end ? 0 : 1) >= wide) { c.out('\n'); x = 0 } else { c.out(' '); x++ } }
          name(i); c.out(tail[i] + (end ? '' : ','))
          x += width[i] + 1
        })
        if (es.length) c.out('\n')
        return
      }
      for (const r of columns(width, Math.min(wide, 10000), layout === 'x')) { for (const { i, pad: p } of r) { name(i); c.out(tail[i] + ' '.repeat(p)) } c.out('\n') }
      return
    }
    const cols = es.map(e => {
      const own = o.has('n') ? String(c.vfs.uid(c.vfs.owner(e.path))) : c.vfs.owner(e.path)
      return [String(links(e.n, counts!)), o.has('g') ? null : own, o.has('G') || o.has('o') ? null : own, o.has('h') ? human(sizeOf(e.n)) : String(sizeOf(e.n))]
    })
    const w = [0, 1, 2, 3].map(k => Math.max(0, ...cols.map(r => r[k]?.length ?? 0)))
    es.forEach((e, i) => {
      const [ln, u, g, size] = cols[i]
      c.out(`${lead(i)}${modeString(e.n)} ${ln!.padStart(w[0])} ${u === null ? '' : u.padEnd(w[1]) + ' '}${g === null ? '' : g.padEnd(w[2]) + ' '}${size!.padStart(w[3])} ${when(e.n.mtime)} ${shift(i)}`)
      c.out(names[i], color ? styleOf(e.n) : '')
      if (e.n.type === 'l') {
        const t = c.vfs.peek(e.path.replace(/[^/]*$/, '') || '/', e.n.target!)
        c.out(' -> ')
        c.out(quote(e.n.target!), color && t ? styleOf(t.node) : '')
        c.out((marks === 'F' && t ? suffix(t.node).replace('@', '') : '') + '\n')
      } else c.out(tail[i] + '\n')
    })
  }

  const files: Entry[] = [], dirs: Entry[] = []
  for (const p of o.rest.length ? o.rest : ['.']) {
    const h = c.try(() => {
      const l = c.vfs.need(c.cwd, p, false)
      // a link to a folder is followed on the command line, except with -l, -d and -F
      if (l.node.type === 'l' && !long && !o.has('d') && !o.has('F')) return c.vfs.peek(c.cwd, p) ?? l
      return l
    }, why => `cannot access ${q(p)}: ${why}`)
    if (h) (h.node.type === 'd' && !o.has('d') ? dirs : files).push({ name: p, path: h.path, n: h.node })
  }
  order_(files); order_(dirs)
  if (files.length) show(files, false)
  const skip = [...o.list.filter(x => x[0] === 'I').map(x => globRegex(x[1])), ...(o.has('B') ? [/~$/] : []), ...(all ? [] : o.list.filter(x => x[0] === '3').map(x => globRegex(x[1])))]
  const heads = o.has('R') || (o.rest.length || 1) > 1
  let first = !files.length
  const visit = (d: Entry) => {
    if (!first) c.out('\n')
    first = false
    if (!c.vfs.can(d.n, d.path, 4)) { c.warn(`cannot open directory ${q(d.name)}: Permission denied`, o.rest.includes(d.name) || d.name === '.' ? 2 : 1); return }
    if (heads) c.out(`${quote(d.name)}:\n`)
    const kids: Entry[] = [...d.n.kids].filter(([k]) => (all || !k.startsWith('.')) && !skip.some(r => r.test(k))).map(([name, n]) => ({ name, n, path: join(d.path, name) }))
    if (all === 'a') {
      const up = c.vfs.peek(d.path, '..')
      kids.push({ name: '.', path: d.path, n: d.n }, { name: '..', path: up?.path ?? '/', n: up?.node ?? d.n })
    }
    order_(kids)
    show(kids, true)
    if (o.has('R')) for (const k of kids) if (k.n.type === 'd' && k.name !== '.' && k.name !== '..') visit({ ...k, name: join(d.name, k.name) })
  }
  for (const d of dirs) visit(d)
}

export const tree: Cmd = c => {
  const o = c.opts('adfFL:hpsugDtrinCI:P:', { noreport: 'z', dirsfirst: 'y', all: 'a' }, 'lxqNQvcUoRHTJXSA --du --prune --filelimit --inodes --device --gitignore --sort --charset')
  for (const f of 'hpsugDtnCiIP') if (o.has(f) && !'CnIP'.includes(f)) c.notYet(`option -${f}`)
  const max = o.has('L') ? Number(o.get('L')) : Infinity
  if (!(max > 0)) c.fail('Invalid level, must be greater than 0.')
  let nd = 0, nf = 0
  const color = c.tty && !o.has('n')
  const label = (e: Entry, shown: string) => {
    c.out(shown, color ? styleOf(e.n) : '')
    if (o.has('F')) c.out(suffix(e.n))
    if (e.n.type === 'l') { const t = c.vfs.peek(e.path.replace(/[^/]*$/, '') || '/', e.n.target!); c.out(' -> '); c.out(e.n.target!, color && t ? styleOf(t.node) : '') }
    c.out('\n')
  }
  const visit = (d: Entry, shown: string, indent: string, depth: number) => {
    let kids: Entry[] = [...d.n.kids].map(([name, n]) => ({ name, n, path: join(d.path, name) }))
    kids = kids.filter(k => (o.has('a') || !k.name.startsWith('.')) && (!o.has('d') || k.n.type === 'd')
      && !(o.has('I') && o.get('I')!.split('|').some(p => globRegex(p).test(k.name))) && !(o.has('P') && k.n.type !== 'd' && !o.get('P')!.split('|').some(p => globRegex(p).test(k.name))))
    kids.sort((a, b) => ((o.has('y') ? Number(b.n.type === 'd') - Number(a.n.type === 'd') : 0) || c.sh.compare(a.name, b.name)) * (o.has('r') ? -1 : 1))
    kids.forEach((k, i) => {
      const end = i === kids.length - 1, full = join(shown, k.name)
      c.out(indent + (end ? '└── ' : '├── '))
      if (k.n.type === 'd') nd++; else if (c.vfs.peek('/', k.path)?.node.type === 'd') nd++; else nf++
      label(k, o.has('f') ? full : k.name)
      if (k.n.type === 'd' && depth < max) visit(k, full, indent + (end ? '    ' : '│   '), depth + 1)
    })
  }
  for (const p of o.rest.length ? o.rest : ['.']) {
    const h = c.vfs.peek(c.cwd, p)
    if (h?.node.type !== 'd') { c.out(`${p}  [error opening dir]\n`); c.code = 2; continue }
    const e = { name: p, path: h.path, n: h.node }
    nd++
    label(e, p)
    visit(e, p, '', 1)
  }
  if (!o.has('z')) c.out(`\n${nd} director${nd === 1 ? 'y' : 'ies'}${o.has('d') ? '' : `, ${nf} file${nf === 1 ? '' : 's'}`}\n`)
}

// ---------- find ----------

type Test = (e: Entry & { depth: number }) => boolean | Run<boolean>
const SIZE: Record<string, number> = { c: 1, w: 2, b: 512, k: 1024, M: 1048576, G: 1073741824 }

export const find: Cmd = function* (c) {
  const args = [...c.args]
  const starts: string[] = []
  while (args.length && /^-[HLPO]/.test(args[0])) { if (args[0] !== '-P') c.notYet(`option ${args[0]}`); args.shift() }
  while (args.length && !/^(-.|[!(),]$)/.test(args[0])) starts.push(args.shift()!)
  let min = 0, max = Infinity, acts = false, postorder = false, quit = false
  const fail = (m: string): never => c.fail(m)
  const value = (op: string) => args.shift() ?? fail(`missing argument to \`${op}'`)
  const num = (op: string, v: string): ((x: number) => boolean) => {
    const m = /^([+-]?)(\d+)$/.exec(v)
    if (!m) return fail(`invalid argument \`${v}' to \`${op}'`)
    const n = Number(m[2])
    return m[1] === '+' ? x => x > n : m[1] === '-' ? x => x < n : x => x === n
  }
  const now = Date.now()
  const batches: { cmd: string[]; paths: string[] }[] = []

  let patternOp = ''
  const stray = (a: string) => fail(`paths must precede expression: \`${a}'` + (patternOp ? `\nfind: possible unquoted pattern after predicate \`${patternOp}'?` : ''))
  function primary(): Test {
    const op = args.shift()
    if (op && /^-i?(name|path)$/.test(op)) patternOp = op
    if (op === undefined) return fail("expected an expression after the last operator")
    switch (op) {
      case '!': case '-not': { const t = primary(); return function* (e) { const r = t(e); return !(typeof r === 'object' ? yield* r : r) } }
      case '(': {
        const t = or()
        if (args.shift() !== ')') fail("invalid expression; I was expecting to find a ')' somewhere but did not see one.")
        return t
      }
      case '-name': case '-iname': { const r = globRegex(value(op), op === '-iname'); return e => r.test(basename(e.name)) }
      case '-path': case '-wholename': case '-ipath': { const r = globRegex(value(op), op === '-ipath'); return e => r.test(e.name) }
      case '-type': {
        const v = value(op), ts = v.split(',')
        if (ts.some(t => !/^[bcdpflsD]$/.test(t))) fail(`Unknown argument to -type: ${v.replace(/[bcdpflsD,]/g, '')[0] ?? v}`)
        return e => ts.includes(e.n.type)
      }
      case '-empty': return e => (e.n.type === 'd' ? !e.n.kids.size : e.n.type === 'f' && !e.n.text)
      case '-size': {
        const v = value(op), m = /^([+-]?\d+)([cwbkMG]?)$/.exec(v)
        if (!m) return fail(`invalid -size type \`${v.slice(-1)}'`)
        const unit = SIZE[m[2] || 'b'], t = num(op, m[1])
        return e => t(Math.ceil(sizeOf(e.n) / unit))
      }
      case '-mtime': case '-mmin': case '-atime': case '-ctime': case '-amin': case '-cmin': {
        if (!op.startsWith('-m')) return c.notYet(`test ${op}`)
        const t = num(op, value(op))
        return op === '-mtime' ? e => t(Math.floor((now - e.n.mtime) / 864e5)) : e => t(Math.ceil((now - e.n.mtime) / 6e4))
      }
      case '-newer': {
        const p = value(op), h = c.vfs.peek(c.cwd, p)
        if (!h) return fail(`‘${p}’: No such file or directory`)
        return e => e.n.mtime > h.node.mtime
      }
      case '-newermt': { const v = value(op), d = parseDate(v); if (d === null) return fail(`I cannot figure out how to interpret ‘${v}’ as a date or time`); return e => e.n.mtime > d }
      case '-perm': {
        const v = value(op), m = /^([-/]?)([0-7]{1,4})$/.exec(v)
        if (!m) return c.notYet(`-perm ${v}`)
        const b = parseInt(m[2], 8)
        return e => (m[1] === '-' ? (e.n.mode & b) === b : m[1] === '/' ? !b || !!(e.n.mode & b) : (e.n.mode & 0o7777) === b)
      }
      case '-executable': return e => c.vfs.can(e.n, e.path, 1)
      case '-user': { const u = value(op); return e => c.vfs.owner(e.path) === u }
      case '-true': return () => true
      case '-false': return () => false
      case '-prune': return e => { pruned = true; return !!e }
      case '-quit': acts = true; return () => { quit = true; return true }
      case '-print': acts = true; return e => { c.out(e.name + '\n'); return true }
      case '-print0': acts = true; return e => { c.out(e.name + '\0'); return true }
      case '-delete':
        acts = postorder = true
        return e => {
          if (e.name === '.') return true
          return c.try(() => { const h = c.vfs.need(c.cwd, e.name, false); if (e.n.kids.size) throw new SysError('ENOTEMPTY'); c.vfs.remove(h); return true }, why => `cannot delete ‘${e.name}’: ${why}`) ?? false
        }
      case '-exec': case '-ok': {
        acts = true
        const cmd: string[] = []
        for (;;) {
          const a = args.shift()
          if (a === undefined) return fail(`missing argument to \`${op}'`)
          if (a === ';') break
          if (a === '+' && cmd[cmd.length - 1] === '{}') {
            const b = { cmd: cmd.slice(0, -1), paths: [] as string[] }
            batches.push(b)
            return e => { b.paths.push(e.name); return true }
          }
          cmd.push(a)
        }
        if (!cmd.length) fail(`missing argument to \`${op}'`)
        return function* (e) {
          const argv = cmd.map(a => a.replaceAll('{}', e.name))
          if (op === '-ok' && !(yield* c.ask(`< ${cmd[0]} ... ${e.name} > ? `))) return false
          return (yield* exec(argv)) === 0
        }
      }
      case '-maxdepth': case '-mindepth': case '-depth': {
        if (op === '-depth') { postorder = true; return () => true }
        const v = value(op)
        if (!/^\d+$/.test(v)) fail(`Expected a positive decimal integer argument to ${op}, but got ‘${v}’`)
        if (op === '-maxdepth') max = Number(v); else min = Number(v)
        return () => true
      }
    }
    if (/^-(regex|iregex|inum|links|samefile|group|gid|uid|readable|writable|ls|fprint|printf|fprintf|xdev|mount|regextype|execdir|okdir|daystart|lname|used|nouser|nogroup|anewer|cnewer|fstype)$/.test(op)) return c.notYet(op)
    if (!op.startsWith('-')) return stray(op)
    return fail(`unknown predicate \`${op}'`)
  }
  function* exec(argv: string[]): Run<number> {
    if (!c.sh.which(argv[0]).length && !c.sh.programs.has(argv[0])) { c.warn(`‘${argv[0]}’: No such file or directory`, 0); return 127 }
    return yield* c.sh.run(c.sh.programs.has(argv[0]) ? argv : [c.sh.which(argv[0])[0], ...argv.slice(1)], c.io)
  }
  function and(): Test {
    let l = primary()
    while (args.length && !['-o', '-or', ')', ','].includes(args[0])) {
      if (args[0] === '-a' || args[0] === '-and') args.shift()
      const a = l, b = primary()
      l = function* (e) { const x = a(e); if (!(typeof x === 'object' ? yield* x : x)) return false; const y = b(e); return typeof y === 'object' ? yield* y : y }
    }
    return l
  }
  function or(): Test {
    let l = and()
    while (args[0] === '-o' || args[0] === '-or') {
      args.shift()
      const a = l, b = and()
      l = function* (e) { const x = a(e); if (typeof x === 'object' ? yield* x : x) return true; const y = b(e); return typeof y === 'object' ? yield* y : y }
    }
    return l
  }
  let pruned = false
  const test: Test = args.length ? or() : () => true
  if (args.length) { if (args[0] === ')') fail("invalid expression; you have too many ')'"); stray(args[0]) }

  function* visit(e: Entry & { depth: number }): Run<void> {
    const run = function* (): Run<void> {
      if (e.depth < min || quit) return
      const r = test(e), ok = typeof r === 'object' ? yield* r : r
      if (ok && !acts) c.out(e.name + '\n')
    }
    pruned = false
    if (!postorder) yield* run()
    if (e.n.type === 'd' && e.depth < max && !pruned && !quit) {
      if (!c.vfs.can(e.n, e.path, 4)) c.warn(`‘${e.name}’: Permission denied`)
      else for (const k of c.vfs.fs.list(e.path)) {
        const n = e.n.kids.get(k)
        if (n && !quit) yield* visit({ name: join(e.name, k), path: join(e.path, k), n, depth: e.depth + 1 })
      }
    }
    if (postorder) yield* run()
  }
  for (const s of starts.length ? starts : ['.']) {
    const h = c.try(() => c.vfs.need(c.cwd, s, false), why => `‘${s}’: ${why}`)
    if (h) yield* visit({ name: s, path: h.path, n: h.node, depth: 0 })
  }
  for (const b of batches) if (b.paths.length && (yield* exec([...b.cmd, ...b.paths])) !== 0) c.code = 1
}

export const du: Cmd = c => {
  const o = c.opts('shacbkmd:S', { summarize: 's', 'human-readable': 'h', all: 'a', total: 'c', bytes: 'b', 'max-depth:': 'd', 'apparent-size': '9' }, 'BDHLPtxlX0 --exclude --time --si --block-size --threshold')
  if (o.has('s') && o.has('a')) c.usage('cannot both summarize and show all entries')
  const max = o.has('s') ? 0 : o.has('d') ? Number(o.get('d')) : Infinity
  if (Number.isNaN(max)) c.usage(`invalid maximum depth ${q(o.get('d')!)}`)
  const fmt = (b: number) => (o.has('b') ? String(b) : o.has('h') ? (b ? human(b) : '0') : o.has('m') ? String(Math.ceil(b / 1048576)) : String(Math.ceil(b / 1024)))
  const size = (n: FNode) => (o.has('b') || o.has('9') ? sizeOf(n) : blocksOf(n) * 1024)
  const seen = new Set<FNode>()
  let total = 0
  const visit = (name: string, path: string, n: FNode, depth: number): number => {
    if (seen.has(n)) return 0
    seen.add(n)
    let sum = size(n)
    if (n.type === 'd') {
      if (!c.vfs.can(n, path, 4)) c.warn(`cannot read directory ${q(name)}: Permission denied`)
      else for (const k of c.vfs.fs.list(path)) { const s = visit(join(name, k), join(path, k), n.kids.get(k)!, depth + 1); if (!o.has('S') || n.kids.get(k)!.type !== 'd') sum += s }
    }
    if (depth <= max && (n.type === 'd' || o.has('a') || depth === 0)) c.out(`${fmt(sum)}\t${name}\n`)
    return sum
  }
  for (const p of o.rest.length ? o.rest : ['.']) {
    const h = c.try(() => c.vfs.need(c.cwd, p, false), why => `cannot access ${q(p)}: ${why}`)
    if (h) total += visit(p, h.path, h.node, 0)
  }
  if (o.has('c')) c.out(`${fmt(total)}\ttotal\n`)
}

const DISKS: [string, number, number, string][] = [ // device, 1K blocks, used, mount point
  ['tmpfs', 401240, 1092, '/run'], ['/dev/sda1', 40581564, 12043220, '/'], ['tmpfs', 2006200, 0, '/dev/shm'], ['tmpfs', 5120, 0, '/run/lock'],
]
export const df: Cmd = c => {
  const o = c.opts('hkTm', { 'human-readable': 'h', 'print-type': 'T' }, 'aBHilPtx --total --output --si --inodes --sync')
  let rows = DISKS
  if (o.rest.length) {
    rows = []
    for (const p of o.rest) if (c.try(() => c.vfs.need(c.cwd, p), why => `${p}: ${why}`)) rows.push(DISKS[1])
    if (!rows.length) return
  }
  const size = (k: number) => (o.has('h') ? (k ? human(k * 1024) : '0') : o.has('m') ? String(Math.ceil(k / 1024)) : String(k))
  const cells = [['Filesystem', ...(o.has('T') ? ['Type'] : []), o.has('h') ? 'Size' : o.has('m') ? '1M-blocks' : '1K-blocks', 'Used', o.has('h') ? 'Avail' : 'Available', 'Use%', 'Mounted on']]
  for (const [dev, total, used, at] of rows) {
    const avail = dev === 'tmpfs' ? total - used : Math.round(total * 0.95) - used
    cells.push([dev, ...(o.has('T') ? [dev === 'tmpfs' ? 'tmpfs' : 'ext4'] : []), size(total), size(used), size(avail), Math.ceil((used / (used + avail)) * 100) + '%', at])
  }
  const last = cells[0].length - 1, left = (k: number) => k === 0 || (o.has('T') && k === 1)
  const w = cells[0].map((_, k) => Math.max(k === 0 ? 14 : k === last || left(k) ? 0 : k === last - 1 ? 4 : 5, ...cells.map(r => r[k].length)))
  for (const r of cells) c.out(r.map((x, k) => (k === last ? x : left(k) ? x.padEnd(w[k]) : x.padStart(w[k]))).join(' ') + '\n')
}

export const stat: Cmd = c => {
  const o = c.opts('c:Lt', { 'format:': 'c', dereference: 'L' }, 'ft --file-system --terse --printf --cached')
  if (o.has('t')) c.notYet('option -t')
  if (!o.rest.length) c.usage('missing operand')
  const counts = c.vfs.linkCounts()
  const time = (ms: number) => strftime('%Y-%m-%d %H:%M:%S.%N %z', ms)
  for (const p of o.rest) {
    const h = c.try(() => c.vfs.need(c.cwd, p, o.has('L')), why => `cannot statx ${q(p)}: ${why}`)
    if (!h) continue
    const n = h.node, own = c.vfs.owner(h.path), id = c.vfs.uid(own), t = time(n.mtime)
    const blocks = blocksOf(n) * 2, oct = n.mode.toString(8)
    if (o.has('c')) {
      const v: Record<string, string> = {
        n: p, N: q(p) + (n.type === 'l' ? ` -> ${q(n.target!)}` : ''), s: String(sizeOf(n)), a: oct, A: modeString(n), U: own, G: own, u: String(id), g: String(id),
        F: kind(n), y: t, x: t, z: t, w: t, Y: String(Math.floor(n.mtime / 1000)), X: String(Math.floor(n.mtime / 1000)), Z: String(Math.floor(n.mtime / 1000)), h: String(links(n, counts)), i: String(c.vfs.inode(n)), b: String(blocks), B: '512', o: '4096', '%': '%',
      }
      c.out(o.get('c')!.replace(/%(.)/g, (all, f: string) => v[f] ?? all) + '\n')
      continue
    }
    c.out(`  File: ${p}${n.type === 'l' ? ` -> ${n.target}` : ''}\n  Size: ${String(sizeOf(n)).padEnd(10)}\tBlocks: ${String(blocks).padEnd(10)} IO Block: 4096   ${kind(n)}\n`
      + `Device: 8,1\tInode: ${String(c.vfs.inode(n)).padEnd(11)} Links: ${links(n, counts)}\n`
      + `Access: (${oct.padStart(4, '0')}/${modeString(n)})  Uid: (${String(id).padStart(5)}/${own.padStart(8)})   Gid: (${String(id).padStart(5)}/${own.padStart(8)})\n`
      + `Access: ${t}\nModify: ${t}\nChange: ${t}\n Birth: ${t}\n`)
  }
}

/** A small version of file(1)'s guesses. */
export function fileType(n: FNode): string {
  if (n.type === 'd') return n.mode & 0o1000 ? 'sticky, directory' : 'directory'
  const t = n.text
  if (!t) return 'empty'
  if (t.startsWith('\x7fELF')) return 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, for GNU/Linux 3.2.0, stripped'
  if (t.startsWith('%PDF-')) return `PDF document, version ${t.slice(5, 8)}`
  if (/[\x00-\x06\x0e-\x1a\x1c-\x1f]/.test(t)) return 'data'
  const enc = /^[\x00-\x7f]*$/.test(t) ? 'ASCII text' : 'Unicode text, UTF-8 text'
  const ls = t.split('\n'), longest = Math.max(...ls.map(l => l.length)), crlf = t.includes('\r\n')
  const more = (longest > 300 ? `, with very long lines (${longest})` : '') + (!t.includes('\n') ? ', with no line terminators' : crlf ? ', with CRLF line terminators' : '') + (t.includes('\x1b') ? ', with escape sequences' : '')
  const sh = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(t)
  if (sh) {
    const prog = basename(basename(sh[1]) === 'env' && sh[2] ? sh[2] : sh[1])
    const name = prog === 'bash' ? 'Bourne-Again shell script' : prog === 'sh' ? 'POSIX shell script' : /^python/.test(prog) ? 'Python script' : prog === 'node' ? 'Node.js script' : prog === 'perl' ? 'Perl script' : `a ${sh[1]}${sh[2] ? ' ' + sh[2] : ''} script`
    return `${name}, ${enc} executable${more}`
  }
  if (/^\s*[[{]/.test(t)) { try { JSON.parse(t); return 'JSON text data' } catch { /* not JSON */ } }
  if (/^\s*<!doctype html|^\s*<html/i.test(t)) return `HTML document, ${enc}${more}`
  const commas = ls.slice(0, 10).filter((l, i) => l || i < ls.length - 1).map(l => l.replace(/"[^"]*"/g, '').split(',').length - 1)
  return (commas.length > 1 && commas[0] > 0 && commas.every(n => n === commas[0]) ? 'CSV ' : '') + enc + more
}
export const file: Cmd = c => {
  const o = c.opts('bL', { brief: 'b', dereference: 'L' }, 'cCefFhiklmnNprsSvzZ0 --mime --mime-type --mime-encoding')
  if (!o.rest.length) { c.err('Usage: file [-bcCdEhikLlNnprsSvzZ0] [--apple] [--extension] [--mime-encoding]\n            [--mime-type] [-e <testname>] [-F <separator>]  [-f <namefile>]\n            [-m <magicfiles>] [-P <parameter=value>] [--exclude-quiet]\n            <file> ...\n       file -C [-m <magicfiles>]\n       file [--help]\n'); return 1 }
  const w = Math.max(...o.rest.map(p => p.length))
  for (const p of o.rest) {
    let d: string
    try {
      const h = c.vfs.need(c.cwd, p, o.has('L'))
      if (h.node.type === 'l') d = `${c.vfs.peek(c.cwd, p) ? '' : 'broken '}symbolic link to ${h.node.target}`
      else d = h.node.type === 'f' && !c.vfs.can(h.node, h.path, 4) ? 'regular file, no read permission' : fileType(h.node)
    } catch (e) { if (!(e instanceof SysError)) throw e; d = `cannot open \`${p}' (${e.message})` }
    c.out((o.has('b') ? '' : (p + ':').padEnd(w + 2)) + d + '\n')
  }
}

export const realpath: Cmd = c => {
  const o = c.opts('emsqz', { 'canonicalize-existing': 'e', 'canonicalize-missing': 'm', 'no-symlinks': 's', strip: 's', quiet: 'q' }, 'LP --relative-to --relative-base')
  if (!o.rest.length) c.usage('missing operand')
  for (const p of o.rest) {
    if (o.has('m') || o.has('s')) { c.out(c.vfs.fs.resolve(c.cwd, p.replace(/^~/, './~')) + '\n'); continue }
    const h = c.try(() => (o.has('e') ? c.vfs.need(c.cwd, p) : c.vfs.look(c.cwd, p)), why => `${p}: ${why}`)
    if (h) c.out(h.path + '\n')
  }
}
export const readlink: Cmd = c => {
  const o = c.opts('fenv', { canonicalize: 'f', 'canonicalize-existing': 'e', 'no-newline': 'n' }, 'mqsz')
  if (!o.rest.length) c.usage('missing operand')
  for (const p of o.rest) {
    if (o.has('f') || o.has('e')) { try { c.out((o.has('e') ? c.vfs.need(c.cwd, p) : c.vfs.look(c.cwd, p)).path + '\n') } catch (e) { if (!(e instanceof SysError)) throw e; c.code = 1 } continue }
    const h = c.vfs.peek(c.cwd, p, false)
    if (h?.node.type === 'l') c.out(h.node.target + (o.has('n') ? '' : '\n')); else c.code = 1
  }
}
