/** Filters: commands that read text and print text. */
import { posixRegex } from '../../regex.ts'
import { basename } from '../../fs.ts'
import { bytes, join, SysError } from '../vfs.ts'
import { globRegex } from '../expand.ts'
import { lines, q, versionOrder } from './types.ts'
import type { Cmd, Ctx, Opts, Run } from './types.ts'

const utf8 = new TextEncoder(), from8 = new TextDecoder()
const reading = (p: string) => (why: string) => (why === 'Is a directory' ? `error reading ${q(p)}: ${why}` : `cannot open ${q(p)} for reading: ${why}`)
const colored = (c: Ctx, o: Opts) => { const v = o.get('9'); return v !== undefined && v !== 'never' && (v === 'auto' || v === '' ? c.tty : true) }

export const cat: Cmd = function* (c) {
  const o = c.opts('nbsETAvetu', { number: 'n', 'number-nonblank': 'b', 'squeeze-blank': 's', 'show-ends': 'E', 'show-tabs': 'T', 'show-all': 'A', 'show-nonprinting': 'v' })
  const ends = o.has('E') || o.has('A') || o.has('e'), tabs = o.has('T') || o.has('A') || o.has('t'), ctl = o.has('v') || o.has('A') || o.has('e') || o.has('t')
  const plain = !o.list.some(([f]) => f !== 'u')
  let n = 0, fresh = true, blanks = 0
  const put = (text: string) => {
    if (plain) { c.out(text); return }
    for (const l of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
      let body = l.replace(/\n$/, '')
      if (fresh) {
        blanks = l === '\n' ? blanks + 1 : 0
        if (o.has('s') && blanks > 1) continue
        if (o.has('b') ? l !== '\n' : o.has('n')) c.out(String(++n).padStart(6) + '\t')
      }
      if (ctl) body = body.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, x => (x === '\x7f' ? '^?' : '^' + String.fromCharCode(x.charCodeAt(0) + 64)))
      if (tabs) body = body.replaceAll('\t', '^I')
      fresh = l.endsWith('\n')
      c.out(body + (fresh ? (ends ? '$\n' : '\n') : ''))
    }
  }
  for (const p of o.rest.length ? o.rest : ['-']) {
    if (p === '-' && c.io.in.kind === 'tty') { for (let l = yield* c.io.in.line(); l !== null; l = yield* c.io.in.line()) put(l + '\n'); continue }
    const node = p === '-' ? c.io.in.node : c.vfs.peek(c.cwd, p)?.node
    if (node && node === c.io.out.node && node.text) { c.warn(`${p}: input file is output file`); continue }
    const t = yield* c.input(p)
    if (t !== undefined) put(t)
  }
}
export const tac: Cmd = function* (c) {
  const o = c.opts('', {}, 'brs --before --regex --separator')
  for (const p of o.rest.length ? o.rest : ['-']) {
    const t = yield* c.input(p, why => (why === 'Is a directory' ? `${p}: read error: ${why}` : `failed to open ${q(p)} for reading: ${why}`))
    if (t) c.out((t.match(/[^\n]*\n|[^\n]+$/g) ?? []).reverse().join(''))
  }
}

/** head -5 is an old way to write head -n 5. */
function oldCount(c: Ctx): Ctx {
  const m = /^-(\d+)([cqv]*)$/.exec(c.args[0] ?? '')
  if (!m) return c
  c.args.splice(0, 1, m[2].includes('c') ? '-c' : '-n', m[1], ...(m[2].match(/[qv]/g) ?? []).map(f => '-' + f))
  return c
}
const MULT: Record<string, number> = { '': 1, b: 512, K: 1024, k: 1024, kB: 1000, KB: 1000, M: 1048576, MB: 1e6, G: 1073741824 }
function amount(c: Ctx, v: string, what: string): number {
  const m = /^(\d+)(kB|KB|MB|[bkKMG]?)$/.exec(v)
  return m ? Number(m[1]) * MULT[m[2]] : c.fail(`invalid number of ${what}: ‘${v}’`)
}
function* headTail(c: Ctx, o: Opts, cut: (t: string) => string): Run<void> {
  const files = o.rest.length ? o.rest : ['-'], heads = o.has('v') || (files.length > 1 && !o.has('q'))
  let first = true
  for (const p of files) {
    const dir = heads && c.vfs.isDir(c.cwd, p)
    const title = () => { c.out(`${first ? '' : '\n'}==> ${p === '-' ? 'standard input' : p} <==\n`); first = false }
    if (dir) title()
    const t = yield* c.input(p, reading(p))
    if (t === undefined) continue
    if (heads) title()
    c.out(cut(t))
  }
}
export const head: Cmd = function* (c) {
  const o = oldCount(c).opts('n:c:qv', { 'lines:': 'n', 'bytes:': 'c', quiet: 'q', silent: 'q', verbose: 'v' }, 'z')
  const [what, v] = o.list.findLast(x => x[0] === 'n' || x[0] === 'c') ?? ['n', '10']
  const minus = v.startsWith('-'), n = amount(c, v.replace(/^[-+]/, ''), what === 'n' ? 'lines' : 'bytes')
  yield* headTail(c, o, t => {
    if (what === 'c') { const b = utf8.encode(t); return from8.decode(minus ? b.slice(0, Math.max(0, b.length - n)) : b.slice(0, n)) }
    const l = t.match(/[^\n]*\n|[^\n]+$/g) ?? []
    return l.slice(0, minus ? Math.max(0, l.length - n) : n).join('')
  })
}
export const tail: Cmd = function* (c) {
  if (/^\+\d+$/.test(c.args[0] ?? '') && c.args.length <= 2) c.args.splice(0, 1, '-n', c.args[0])
  const o = oldCount(c).opts('n:c:qv', { 'lines:': 'n', 'bytes:': 'c', quiet: 'q', silent: 'q', verbose: 'v' }, 'fFsz --follow --pid --retry --sleep-interval')
  const [what, v] = o.list.findLast(x => x[0] === 'n' || x[0] === 'c') ?? ['n', '10']
  const plus = v.startsWith('+'), n = amount(c, v.replace(/^[-+]/, ''), what === 'n' ? 'lines' : 'bytes')
  yield* headTail(c, o, t => {
    if (what === 'c') { const b = utf8.encode(t); return from8.decode(plus ? b.slice(Math.max(0, n - 1)) : n ? b.slice(-n) : new Uint8Array()) }
    const l = t.match(/[^\n]*\n|[^\n]+$/g) ?? []
    return (plus ? l.slice(Math.max(0, n - 1)) : n ? l.slice(-n) : []).join('')
  })
}

export const wc: Cmd = function* (c) {
  const o = c.opts('lwcmL', { lines: 'l', words: 'w', bytes: 'c', chars: 'm', 'max-line-length': 'L', 'total:': '9' }, ' --files0-from')
  const totals = o.get('9') ?? 'auto'
  if (!['auto', 'always', 'only', 'never'].includes(totals)) c.badValue(totals, '--total', ['auto', 'always', 'only', 'never'])
  const want = ['l', 'w', 'm', 'c', 'L'].filter(f => (o.list.some(x => x[0] !== '9') ? o.has(f) : 'lwc'.includes(f)))
  const count = (t: string): number[] => want.map(f => {
    switch (f) {
      case 'l': return t.split('\n').length - 1
      case 'w': return t.match(/\S+/g)?.length ?? 0
      case 'c': return bytes(t)
      case 'm': return [...t].length
      default: return Math.max(0, ...lines(t).map(l => { let n = 0; for (const ch of l) n += ch === '\t' ? 8 - (n % 8) : 1; return n }))
    }
  })
  const files = o.rest.length ? o.rest : ['-']
  let width = 1
  if (files.length > 1 || want.length > 1) {
    let total = 0, min = 1
    for (const p of files) {
      const n = p === '-' ? c.io.in.node : c.vfs.peek(c.cwd, p)?.node
      if (n?.type === 'f') total += bytes(n.text); else if (n || p === '-') min = 7
    }
    width = Math.max(min, String(total).length)
  }
  const sum = want.map(() => 0)
  const row = (ns: number[], name: string) => c.out(ns.map(n => String(n).padStart(width)).join(' ') + (name ? ' ' + name : '') + '\n')
  for (const p of files) {
    const t = yield* c.input(p)
    if (t === undefined && !c.vfs.isDir(c.cwd, p)) continue
    const ns = count(t ?? '')
    ns.forEach((n, i) => { sum[i] = want[i] === 'L' ? Math.max(sum[i], n) : sum[i] + n })
    if (totals !== 'only') row(ns, o.rest.length ? p : '')
  }
  if (totals === 'only') c.out(sum.join(' ') + '\n')
  else if (totals === 'always' || (totals === 'auto' && files.length > 1)) row(sum, 'total')
}

// ---------- sort ----------

interface Key { f1: number; c1: number; f2: number; c2: number; flags: string }
export const sort: Cmd = function* (c) {
  c.trouble = 2
  const o = c.opts('nrubfhgsVdzk:t:o:c', {
    'numeric-sort': 'n', reverse: 'r', unique: 'u', 'ignore-leading-blanks': 'b', 'ignore-case': 'f', 'human-numeric-sort': 'h', 'general-numeric-sort': 'g', stable: 's',
    'version-sort': 'V', 'dictionary-order': 'd', 'key:': 'k', 'field-separator:': 't', 'output:': 'o', 'check?': 'c', 'sort:': '6',
  }, 'iMRCmST --month-sort --random-sort --merge --parallel --debug --files0-from --zero-terminated')
  if (o.has('z')) c.notYet('option -z')
  const names: Record<string, string> = { 'general-numeric': 'g', 'human-numeric': 'h', numeric: 'n', version: 'V' }
  const globals = o.list.map(x => (x[0] === '6' ? names[x[1]] ?? c.badValue(x[1], '--sort', Object.keys(names)) : x[0])).filter(f => 'nrbfhgVd'.includes(f)).join('')
  let sep = o.get('t')
  if (sep === '') c.fail('empty tab')
  if (sep === '\\0') sep = '\0'
  if (sep !== undefined && [...sep].length > 1) c.fail(`multi-character tab ‘${sep}’`)
  const keys: Key[] = o.list.filter(x => x[0] === 'k').map(([, v]) => {
    const m = /^(\d+)(?:\.(\d+))?([bdfghnrViMR]*)(?:,(\d+)(?:\.(\d+))?([bdfghnrViMR]*))?$/.exec(v)
    if (!m) return c.fail(/^\d/.test(v) ? `stray character in field spec: invalid field specification ‘${v}’` : `invalid number at field start: invalid count at start of ‘${v}’`)
    if (m[1] === '0') c.fail(`-: invalid field specification ‘${v}’`.replace('-: ', 'field number is zero: '))
    const flags = m[3] + (m[6] ?? '')
    if (/[iMR]/.test(flags)) c.notYet(`sort key option ${/[iMR]/.exec(flags)![0]}`)
    return { f1: Number(m[1]), c1: Number(m[2] ?? 1), f2: Number(m[4] ?? 0), c2: Number(m[5] ?? 0), flags: flags || globals }
  })
  let text = ''
  for (const p of o.rest.length ? o.rest : ['-']) {
    const t = yield* c.input(p, why => (why === 'Is a directory' ? `read failed: ${p}: ${why}` : `cannot read: ${p}: ${why}`))
    if (t === undefined) return 2
    text += t && !t.endsWith('\n') ? t + '\n' : t
  }
  const starts = (l: string): [number, number][] => { // where each field begins and ends
    const out: [number, number][] = []
    if (sep !== undefined) { let i = 0; for (const f of l.split(sep)) { out.push([i, i + f.length]); i += f.length + sep.length } } else for (const m of l.matchAll(/[ \t]*[^ \t]+|[ \t]+$/g)) out.push([m.index, m.index + m[0].length])
    return out
  }
  const extract = (l: string, k: Key): string => {
    const fs = starts(l), skip = k.flags.includes('b')
    const blank = (i: number) => { while (skip && /[ \t]/.test(l[i] ?? '')) i++; return i }
    const a = k.f1 > fs.length ? l.length : Math.min(blank(fs[k.f1 - 1][0]) + k.c1 - 1, l.length)
    const b = !k.f2 || k.f2 > fs.length ? l.length : k.c2 ? Math.min(blank(fs[k.f2 - 1][0]) + k.c2, l.length) : fs[k.f2 - 1][1]
    return l.slice(a, Math.max(a, b))
  }
  const number = (s: string) => parseFloat(/^\s*(-?\d*(?:\.\d*)?)/.exec(s)![1]) || 0
  const size = (s: string) => { const m = /^\s*(-?\d*(?:\.\d*)?)([kKMGTPEZY]?)/.exec(s)!; const n = parseFloat(m[1]) || 0; return [n === 0 ? 0 : Math.sign(n) * (m[2] ? ' KMGTPEZY'.indexOf(m[2].toUpperCase()) : 0), n] }
  const by = (a: string, b: string, f: string): number => {
    let d: number
    if (/[ng]/.test(f)) { const [x, y] = f.includes('g') ? [parseFloat(a) || 0, parseFloat(b) || 0] : [number(a), number(b)]; d = x < y ? -1 : x > y ? 1 : 0 }
    else if (f.includes('h')) { const x = size(a), y = size(b); d = x[0] - y[0] || x[1] - y[1] }
    else {
      if (f.includes('b')) { a = a.trimStart(); b = b.trimStart() }
      if (f.includes('d')) { a = a.replace(/[^\p{L}\p{N}\s]/gu, ''); b = b.replace(/[^\p{L}\p{N}\s]/gu, '') }
      if (f.includes('f')) { a = a.toUpperCase(); b = b.toUpperCase() }
      d = f.includes('V') ? versionOrder(a, b) : c.sh.compare(a, b)
    }
    return f.includes('r') ? -d : d
  }
  const main = (a: string, b: string): number => {
    if (!keys.length) return by(a, b, globals)
    for (const k of keys) { const d = by(extract(a, k), extract(b, k), k.flags); if (d) return d }
    return 0
  }
  const full = (a: string, b: string) => main(a, b) || (o.has('s') || o.has('u') ? 0 : c.sh.compare(a, b) * (globals.includes('r') ? -1 : 1))
  let ls = lines(text)
  if (o.has('c')) {
    const bad = ls.findIndex((l, i) => i > 0 && (o.has('u') ? main(ls[i - 1], l) >= 0 : full(ls[i - 1], l) > 0))
    if (bad > 0) { c.err(`sort: ${o.rest[0] ?? '-'}:${bad + 1}: disorder: ${ls[bad]}\n`); return 1 }
    return 0
  }
  ls.sort(full)
  if (o.has('u')) ls = ls.filter((l, i) => i === 0 || main(ls[i - 1], l) !== 0)
  const result = ls.map(l => l + '\n').join('')
  if (!o.has('o')) { c.out(result); return 0 }
  c.try(() => c.sh.open(o.get('o')!, false).write(result), why => `open failed: ${o.get('o')}: ${why}`)
  return c.code
}

export const uniq: Cmd = function* (c) {
  const o = c.opts('cduif:s:w:', { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i', 'skip-fields:': 'f', 'skip-chars:': 's', 'check-chars:': 'w' }, 'Dz --all-repeated --group')
  if (o.rest.length > 2) c.usage(`extra operand ‘${o.rest[2]}’`)
  const p = o.rest[0] ?? '-'
  const t = yield* c.input(p, why => (why === 'Is a directory' ? `error reading ${q(p)}: ${why}` : `${p}: ${why}`))
  if (t === undefined) return
  const num = (f: string, what: string, none: number) => { const v = o.get(f); return v === undefined ? none : /^\d+$/.test(v) ? Number(v) : c.fail(`${v}: invalid number of ${what}`) }
  const skipF = num('f', 'fields to skip', 0), skipC = num('s', 'bytes to skip', 0), take = num('w', 'bytes to compare', Infinity)
  const part = (l: string) => { for (let i = 0; i < skipF; i++) l = l.replace(/^[ \t]*[^ \t]*/, ''); l = l.slice(skipC, skipC + take); return o.has('i') ? l.toLowerCase() : l }
  const groups: [string, number][] = [], same = (a: string, b: string) => part(a) === part(b)
  for (const l of lines(t)) { const g = groups[groups.length - 1]; if (g && same(g[0], l)) g[1]++; else groups.push([l, 1]) }
  const out = groups.filter(([, n]) => !(o.has('d') && n < 2) && !(o.has('u') && n > 1)).map(([l, n]) => (o.has('c') ? String(n).padStart(7) + ' ' : '') + l + '\n').join('')
  if (o.rest[1] === undefined || o.rest[1] === '-') c.out(out)
  else c.try(() => c.sh.open(o.rest[1], false).write(out), why => `${o.rest[1]}: ${why}`)
}

export const cut: Cmd = function* (c) {
  const o = c.opts('d:f:c:b:sn', { 'delimiter:': 'd', 'fields:': 'f', 'characters:': 'c', 'bytes:': 'b', 'only-delimited': 's', complement: '8', 'output-delimiter:': '7' }, 'z')
  const kinds = o.list.filter(([f]) => 'fcb'.includes(f))
  if (!kinds.length) c.usage('you must specify a list of bytes, characters, or fields')
  if (kinds.length > 1) c.usage('only one type of list may be specified')
  const [k, spec] = kinds[0]
  let d = o.get('d')
  if (d !== undefined && k !== 'f') c.usage('an input delimiter may be specified only when operating on fields')
  if (d !== undefined && [...d].length > 1) c.usage('the delimiter must be a single character')
  d ??= '\t'
  const ranges = spec.split(/[, ]/).map((r): [number, number] => {
    const m = /^(\d*)(-?)(\d*)$/.exec(r)
    if (!m || r === '') return c.usage(k === 'f' ? `invalid field value ‘${r}’` : `invalid byte or character range ‘${r}’`)
    if (r === '-') return c.usage('invalid range with no endpoint: -')
    const a = m[1] === '' ? 1 : Number(m[1]), b = m[2] ? (m[3] === '' ? Infinity : Number(m[3])) : a
    if (a === 0 || b === 0) return c.usage(k === 'f' ? 'fields are numbered from 1' : 'byte/character positions are numbered from 1')
    if (b < a) return c.usage('invalid decreasing range')
    return [a, b]
  })
  const keep = (i: number) => ranges.some(([a, b]) => i >= a && i <= b) !== o.has('8')
  for (const p of o.rest.length ? o.rest : ['-']) {
    const t = yield* c.input(p)
    if (t === undefined) continue
    for (const l of lines(t)) {
      if (k === 'f') {
        const fs = d === '' ? [l] : l.split(d)
        if (fs.length < 2) { if (!o.has('s')) c.out(l + '\n'); continue }
        c.out(fs.filter((_, i) => keep(i + 1)).join(o.get('7') ?? d) + '\n')
      } else {
        // GNU cut -c counts bytes, like -b
        const b = utf8.encode(l), kept = b.filter((_, i) => keep(i + 1))
        if (!o.has('7')) { c.out(from8.decode(kept) + '\n'); continue }
        const runs = ranges.toSorted((x, y) => x[0] - y[0]).map(([a, e]) => from8.decode(b.slice(a - 1, e === Infinity ? undefined : e))).filter(Boolean)
        c.out(runs.join(o.get('7')) + '\n')
      }
    }
  }
}

const SETS: Record<string, string> = {
  digit: '0-9', lower: 'a-z', upper: 'A-Z', alpha: 'A-Za-z', alnum: '0-9A-Za-z', space: '\\t\\n\\v\\f\\r ', blank: '\\t ', punct: '!-/:-@[-`{-~', xdigit: '0-9A-Fa-f', print: ' -~', graph: '!-~', cntrl: '\\000-\\037\\177',
}
function trSet(c: Ctx, s: string): string[] {
  s = s.replace(/\[:(\w+):\]/g, (_, n: string) => SETS[n] ?? c.fail(`invalid character class ‘${n}’`))
  const toks: { ch: string; raw: boolean }[] = []
  for (let i = 0; i < s.length; i++) {
    const m = /^\\([0-7]{1,3}|.)/s.exec(s.slice(i))
    if (m) {
      const e = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v' }[m[1]]
      toks.push({ ch: /^[0-7]/.test(m[1]) ? String.fromCharCode(parseInt(m[1], 8)) : e ?? m[1], raw: false })
      i += m[0].length - 1
    } else { const ch = String.fromCodePoint(s.codePointAt(i)!); toks.push({ ch, raw: true }); i += ch.length - 1 }
  }
  const out: string[] = []
  for (let i = 0; i < toks.length; i++) {
    if (toks[i + 1]?.raw && toks[i + 1].ch === '-' && toks[i + 2]) {
      const a = toks[i].ch.codePointAt(0)!, b = toks[i + 2].ch.codePointAt(0)!
      if (b < a) c.fail(`range-endpoints of '${toks[i].ch}-${toks[i + 2].ch}' are in reverse collating sequence order`)
      for (let x = a; x <= b; x++) out.push(String.fromCodePoint(x))
      i += 2
    } else out.push(toks[i].ch)
  }
  return out
}
export const tr: Cmd = function* (c) {
  const o = c.opts('dscCt', { delete: 'd', 'squeeze-repeats': 's', complement: 'c', 'truncate-set1': 't' })
  const [a, b] = o.rest, del = o.has('d'), squeeze = o.has('s'), comp = o.has('c') || o.has('C')
  if (a === undefined) c.usage('missing operand')
  if (b === undefined && !del && !squeeze) c.usage(`missing operand after ‘${a}’\nTwo strings must be given when translating.`)
  if (b === undefined && del && squeeze) c.usage(`missing operand after ‘${a}’\nTwo strings must be given when both deleting and squeezing repeats.`)
  if (b !== undefined && del && !squeeze) c.usage(`extra operand ‘${b}’\nOnly one string may be given when deleting without squeezing repeats.`)
  if (o.rest.length > 2) c.usage(`extra operand ‘${o.rest[2]}’`)
  const s1 = trSet(c, a), s2 = b === undefined ? null : trSet(c, b)
  const in1 = new Set(s1), has1 = (ch: string) => in1.has(ch) !== comp
  const map = new Map<string, string>()
  const translate = s2 && !del
  if (translate) {
    if (!s2.length) c.fail('when not truncating set1, string2 must be non-empty')
    if (!comp) s1.forEach((ch, i) => { if (i < s2.length || !o.has('t')) map.set(ch, s2[Math.min(i, s2.length - 1)]) })
  }
  const sq = new Set(s2 ?? []), squeezable = (ch: string) => squeeze && (s2 ? sq.has(ch) : has1(ch))
  let out = '', prev = ''
  for (let ch of yield* c.io.in.read()) {
    if (del) { if (has1(ch)) continue } else if (translate) ch = comp ? (in1.has(ch) ? ch : s2[s2.length - 1]) : map.get(ch) ?? ch
    if (ch === prev && squeezable(ch)) continue
    out += ch; prev = ch
  }
  c.out(out)
}

// ---------- grep ----------

export const grep: Cmd = function* (c) {
  c.trouble = 2
  // grep -2 means grep -C 2
  c.args.forEach((a, i) => { if (/^-\d+$/.test(a) && !/^-[eABCmf]$/.test(c.args[i - 1] ?? '')) c.args[i] = '-C' + a.slice(1) })
  const o = c.opts('ivncrRlLwxoEFGe:A:B:C:qshHm:f:', {
    'ignore-case': 'i', 'invert-match': 'v', 'line-number': 'n', count: 'c', recursive: 'r', 'dereference-recursive': 'R', 'files-with-matches': 'l', 'files-without-match': 'L', 'word-regexp': 'w',
    'line-regexp': 'x', 'only-matching': 'o', 'extended-regexp': 'E', 'fixed-strings': 'F', 'basic-regexp': 'G', 'regexp:': 'e', 'after-context:': 'A', 'before-context:': 'B', 'context:': 'C',
    quiet: 'q', silent: 'q', 'no-messages': 's', 'no-filename': 'h', 'with-filename': 'H', 'max-count:': 'm', 'color?': '9', 'colour?': '9', 'include:': '1', 'exclude:': '2', 'exclude-dir:': '3',
  }, 'PabDdITUuVyzZ --perl-regexp --byte-offset --text --binary-files --label --line-buffered --null --no-ignore-case --file')
  const rest = [...o.rest]
  let pats = o.list.filter(x => x[0] === 'e').map(x => x[1])
  if (o.has('f')) { const t = c.try(() => c.vfs.read(c.cwd, o.get('f')!), why => `${o.get('f')}: ${why}`); if (t === undefined) return 2; pats.push(...lines(t)) }
  if (!pats.length && !o.has('f')) {
    const p = rest.shift()
    if (p === undefined) { c.err("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n"); return 2 }
    pats = [p]
  }
  pats = pats.flatMap(p => p.split('\n'))
  const kindOf = o.list.findLast(x => 'EFG'.includes(x[0]))?.[0] ?? (/egrep$/.test(c.name) ? 'E' : /fgrep$/.test(c.name) ? 'F' : 'G')
  const flags = 'g' + (o.has('i') ? 'i' : '')
  const res = pats.map(p => {
    let r: RegExp
    try { r = kindOf === 'F' ? new RegExp(p.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'), flags) : posixRegex(p, kindOf === 'E', flags) } catch (e) { return c.fail((e as Error).message) }
    if (o.has('x')) return new RegExp(`^(?:${r.source})$`, flags)
    return o.has('w') ? new RegExp(`(?<![0-9A-Za-z_])(?:${r.source})(?![0-9A-Za-z_])`, flags) : r
  })
  const num = (f: string) => { const v = o.get(f); if (v === undefined) return undefined; return /^\d+$/.test(v) ? Number(v) : c.fail(`${v}: invalid ${f === 'm' ? 'max count' : 'context length argument'}`) }
  const both = num('C') ?? 0, after = num('A') ?? both, before = num('B') ?? both, limit = num('m') ?? Infinity
  const deep = o.has('r') || o.has('R'), color = colored(c, o)
  const paths = rest.length ? rest : deep ? [''] : ['-']
  const named = o.has('H') ? true : o.has('h') ? false : deep || rest.length > 1
  let any = false, printed = false

  const hits = (l: string): [number, number][] => {
    const out: [number, number][] = []
    for (const r of res) for (const m of (r.lastIndex = 0, l.matchAll(r))) out.push([m.index, m.index + m[0].length])
    out.sort((a, b) => a[0] - b[0] || b[1] - a[1])
    let end = 0
    return out.filter(([a, b]) => { if (a < end || a === b) return false; end = b; return true })
  }
  const matches = (l: string) => res.some(r => { r.lastIndex = 0; return r.test(l) }) !== o.has('v')
  const prefix = (name: string, n: number, sep: string) => {
    if (named) { c.out(name, color ? 'fn' : ''); c.out(sep, color ? 'num' : '') }
    if (o.has('n')) { c.out(String(n), color ? 'ok' : ''); c.out(sep, color ? 'num' : '') }
  }
  const body = (l: string, mark: boolean) => {
    let at = 0
    if (mark && color) for (const [a, b] of hits(l)) { c.out(l.slice(at, a)); c.out(l.slice(a, b), 'match'); at = b }
    c.out(l.slice(at) + '\n')
  }
  const scan = (name: string, text: string) => {
    const ls = lines(text), binary = text.includes('\0')
    let n = 0, lastShown = -1, tail = 0
    const quiet = o.has('q') || o.has('l') || o.has('L') || o.has('c')
    for (let i = 0; i < ls.length; i++) {
      if (n < limit && matches(ls[i])) {
        n++
        if (quiet) { if (!o.has('c')) break; continue }
        if (binary) { c.out(`grep: ${name}: binary file matches\n`); break }
        if (o.has('o')) { if (!o.has('v')) for (const [a, b] of hits(ls[i])) { prefix(name, i + 1, ':'); c.out(ls[i].slice(a, b), color ? 'match' : ''); c.out('\n') } continue }
        const from = Math.max(lastShown + 1, i - before)
        if ((before || after) && printed && (lastShown < 0 || from > lastShown + 1)) c.out('--\n', color ? 'num' : '')
        for (let j = from; j < i; j++) { prefix(name, j + 1, '-'); body(ls[j], false) }
        prefix(name, i + 1, ':'); body(ls[i], !o.has('v'))
        lastShown = i; tail = after; printed = true
      } else if (tail > 0 && !quiet && !o.has('o')) { tail--; prefix(name, i + 1, '-'); body(ls[i], false); lastShown = i } else if (n >= limit && tail <= 0) break
    }
    if (o.has('L') ? !n : n) any = true
    if (o.has('q')) return
    if (o.has('l') || o.has('L')) { if (o.has('L') ? !n : n) c.out(name + '\n', color ? 'fn' : ''); return }
    if (o.has('c')) { if (named) { c.out(name, color ? 'fn' : ''); c.out(':', color ? 'num' : '') } c.out(n + '\n') }
  }
  const list = (k: string) => o.list.filter(x => x[0] === k).map(x => globRegex(x[1]))
  const inc = list('1'), exc = list('2'), excDir = list('3')
  const wanted = (name: string) => (!inc.length || inc.some(r => r.test(basename(name)))) && !exc.some(r => r.test(basename(name)))
  const warn = (m: string) => { if (o.has('s')) c.code = 2; else c.warn(m) }
  const visit = (p: string, top: boolean) => {
    const h = c.vfs.peek(c.cwd, p || '.', top || o.has('R'))
    if (!h) { if (top || !c.vfs.peek(c.cwd, p, false)) warn(`${p}: No such file or directory`); return }
    if (h.node.type === 'l') return
    if (h.node.type === 'd') {
      if (!top && excDir.some(r => r.test(basename(p)))) return
      if (!c.vfs.can(h.node, h.path, 4)) { warn(`${p}: Permission denied`); return }
      for (const k of c.vfs.fs.list(h.path)) visit(p ? join(p, k) : k, false)
      return
    }
    if (!top && !wanted(p)) return
    if (h.node === c.io.out.node && h.node.text) { warn(`${p}: input file is also the output`); return }
    try { scan(p, c.vfs.read(c.cwd, p)) } catch (e) { if (!(e instanceof SysError)) throw e; warn(`${p}: ${e.message}`) }
  }
  for (const p of paths) {
    if (p === '-') { scan('(standard input)', yield* c.io.in.read()); continue }
    if (deep) { visit(p, true); continue }
    try { scan(p, c.vfs.read(c.cwd, p)) } catch (e) { if (!(e instanceof SysError)) throw e; warn(`${p}: ${e.message}`) }
  }
  return any && o.has('q') ? 0 : c.code || (any ? 0 : 1)
}
