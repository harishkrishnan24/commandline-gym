/** Commands that create, copy, move and remove things. */
import type { FNode } from '../../fs.ts'
import { basename, dirname } from '../../fs.ts'
import { join, modeBits, newNode, SysError } from '../vfs.ts'
import type { Hit } from '../vfs.ts'
import { gym } from '../parse.ts'
import { parseDate, q } from './types.ts'
import type { Cmd, Ctx, Opts, Run } from './types.ts'

const UMASK = 0o022
const KIND = { f: 'regular file', d: 'directory', l: 'symbolic link' }
export const kind = (n: FNode) => (n.type === 'f' && !n.text ? 'regular empty file' : KIND[n.type])
const strip = (p: string) => p.replace(/(?<=[^/])\/+$/, '')

/** Symbolic modes such as u+x,go-w. Null when it cannot be read. */
export function applyMode(spec: string, mode: number, dir: boolean): number | null {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8)
  for (const clause of spec.split(',')) {
    const m = /^([ugoa]*)((?:[-+=](?:[rwxXst]*|[ugo]))+)$/.exec(clause)
    if (!m) return null
    const who = m[1] || 'a', mask = m[1] ? 0 : UMASK
    for (const [, op, perm] of m[2].matchAll(/([-+=])([ugo]|[rwxXst]*)/g)) {
      let bits = 0
      if (/^[ugo]$/.test(perm)) bits = (mode >> { u: 6, g: 3, o: 0 }[perm as 'u' | 'g' | 'o']) & 7
      else for (const p of perm) bits |= { r: 4, w: 2, x: 1, X: dir || mode & 0o111 ? 1 : 0, s: 0, t: 0 }[p] ?? 0
      for (const [w, shift, special] of [['u', 6, 0o4000], ['g', 3, 0o2000], ['o', 0, 0o1000]] as const) {
        if (!who.includes(w) && !who.includes('a')) continue
        const b = (bits << shift) & ~mask
        const sp = (w === 'o' ? perm.includes('t') : perm.includes('s')) ? special : 0
        if (op === '+') mode |= b | sp
        else if (op === '-') mode &= ~(b | sp)
        else mode = (mode & ~((7 << shift) | (dir ? 0 : special))) | b | sp
      }
    }
  }
  return mode
}

export const mkdir: Cmd = c => {
  const o = c.opts('pvm:', { parents: 'p', verbose: 'v', 'mode:': 'm' }, 'Z')
  if (!o.rest.length) c.usage('missing operand')
  let mode = 0o777 & ~UMASK
  if (o.has('m')) mode = applyMode(o.get('m')!, 0o777, true) ?? c.fail(`invalid mode ‘${o.get('m')}’`)
  const made = (p: string) => { if (o.has('v')) c.out(`mkdir: created directory ${q(p)}\n`) }
  for (const p of o.rest) {
    c.try(() => {
      if (!o.has('p')) {
        const h = c.vfs.look(c.cwd, strip(p))
        if (h.node) throw new SysError('EEXIST')
        c.vfs.add(h, newNode('d', mode))
        return made(p)
      }
      const parts = strip(p).split('/')
      for (let i = 1; i <= parts.length; i++) {
        const at = parts.slice(0, i).join('/')
        if (!at) continue
        const h = c.vfs.look(c.cwd, at)
        if (h.node) { if (h.node.type !== 'd') throw new SysError(i < parts.length ? 'ENOTDIR' : 'EEXIST'); continue }
        c.vfs.add(h, newNode('d', i === parts.length ? mode : 0o777 & ~UMASK))
        made(at)
      }
    }, why => `cannot create directory ‘${p}’: ${why}`)
  }
}

export const rmdir: Cmd = c => {
  const o = c.opts('pv', { parents: 'p', verbose: 'v', 'ignore-fail-on-non-empty': 'i' })
  if (!o.rest.length) c.usage('missing operand')
  for (const p of o.rest) {
    const all = [p]
    if (o.has('p')) for (let d = dirname(strip(p)); d !== '.' && d !== '/'; d = dirname(d)) all.push(d)
    for (const d of all) {
      if (o.has('v')) c.out(`rmdir: removing directory, ${q(d)}\n`)
      try {
        const h = c.vfs.need(c.cwd, strip(d), false)
        if (h.node.type !== 'd') throw new SysError('ENOTDIR')
        if (h.node.kids.size) { if (o.has('i')) break; throw new SysError('ENOTEMPTY') }
        if (/(^|\/)\.$/.test(d)) { c.warn(`failed to remove ${q(d)}: Invalid argument`); break }
        c.vfs.remove(h)
      } catch (e) {
        if (!(e instanceof SysError)) throw e
        c.warn(`failed to remove ${d === p ? '' : 'directory '}${q(d)}: ${e.message}`)
        break
      }
    }
  }
}

export const touch: Cmd = c => {
  const o = c.opts('camd:r:t:', { 'no-create': 'c', 'date:': 'd', 'reference:': 'r' }, 'fh --time')
  if (!o.rest.length) c.usage('missing file operand')
  let when = Date.now()
  if (o.has('d')) when = parseDate(o.get('d')!) ?? c.fail(`invalid date format ‘${o.get('d')}’`)
  if (o.has('r')) { const r = c.try(() => c.vfs.need(c.cwd, o.get('r')!), why => `failed to get attributes of ${q(o.get('r')!)}: ${why}`); if (!r) return; when = r.node.mtime }
  if (o.has('t')) {
    const m = /^(\d\d)?(\d\d)?(\d\d)(\d\d)(\d\d)(\d\d)(?:\.(\d\d))?$/.exec(o.get('t')!)
    if (!m) return c.fail(`invalid date format ‘${o.get('t')}’`)
    const y = m[2] ? Number((m[1] ?? (Number(m[2]) < 69 ? '20' : '19')) + m[2]) : new Date().getUTCFullYear()
    when = Date.UTC(y, Number(m[3]) - 1, Number(m[4]), Number(m[5]), Number(m[6]), Number(m[7] ?? 0))
  }
  for (const p of o.rest) {
    c.try(() => {
      const h = c.vfs.look(c.cwd, p)
      if (!h.node) {
        if (o.has('c')) return
        if (h.slash) throw new SysError('ENOENT')
        c.vfs.add(h, newNode('f', 0o666 & ~UMASK)).mtime = when
      } else {
        if (!c.vfs.can(h.node, h.path, 2) && !c.vfs.mine(h.path)) throw new SysError('EACCES')
        // mtime is the only time this filesystem stores
        if (!o.has('a') || o.has('m')) h.node.mtime = when
      }
    }, why => `cannot touch ${q(p)}: ${why}`)
  }
}

/** Shared by cp, mv and ln: works out "into this folder" or "to this name". */
function targets(c: Ctx, rest: string[], noDir: boolean, into?: string): { pairs: [string, string][] } | null {
  if (into !== undefined) {
    if (!c.vfs.isDir(c.cwd, into)) c.fail(`target directory ${q(into)}: ${c.vfs.peek(c.cwd, into) ? 'Not a directory' : 'No such file or directory'}`)
    if (rest.length) return { pairs: rest.map(f => [f, join(into, basename(f))]) }
  }
  if (!rest.length) c.usage('missing file operand')
  if (rest.length === 1) c.usage(`missing destination file operand after ${q(rest[0])}`)
  const dest = rest[rest.length - 1], from = rest.slice(0, -1)
  if (noDir) { if (from.length > 1) c.usage(`extra operand ${q(rest[2])}`); return { pairs: [[from[0], dest]] } }
  if (c.vfs.isDir(c.cwd, dest)) return { pairs: from.map(f => [f, join(dest, basename(f))]) }
  if (from.length > 1) c.fail(`target ${q(dest)}: ${c.vfs.peek(c.cwd, dest) ? 'Not a directory' : 'No such file or directory'}`)
  return { pairs: [[from[0], dest]] }
}
const inside = (child: string, parent: string) => child === parent || child.startsWith(parent === '/' ? '/' : parent + '/')

/** What cp and mv do with a file that is in the way: the last of -i, -n, -f and --update decides. */
function overwriting(c: Ctx, o: Opts): { mode: string; older: boolean } {
  let mode = '', older = false
  for (const [f, v] of o.list) {
    // in cp, -f is about files that cannot be opened and does not switch off -i
    if (f === 'i' || f === 'n' || (f === 'f' && c.name.endsWith('mv'))) mode = f
    else if (f === 'u') {
      if (!['', 'older', 'all', 'none'].includes(v)) c.badValue(v, '--update', ['all', 'none', 'older'])
      older = v === '' || v === 'older'
      if (v === 'none') mode = 'n'
    }
  }
  return { mode, older }
}
export const cp: Cmd = function* (c) {
  const o = c.opts('rRaivnfupdPLTt:', {
    recursive: 'r', archive: 'a', interactive: 'i', verbose: 'v', 'no-clobber': 'n', force: 'f', 'update?': 'u', 'no-dereference': 'P', dereference: 'L', 'no-target-directory': 'T', 'target-directory:': 't',
  }, 'bHlsSxZ --parents --backup --link --symbolic-link --preserve --reflink --sparse --attributes-only')
  const deep = o.has('r') || o.has('R') || o.has('a'), keep = o.has('p') || o.has('a')
  const { mode, older } = overwriting(c, o)
  const follow = o.has('L') || (!deep && !o.has('P') && !o.has('d'))
  const stamp = (n: FNode, src: FNode) => { if (keep) n.mtime = src.mtime }
  const done = new Set<string>()
  /** The folder made for the current SOURCE: meeting it again means copying into itself. */
  let made: FNode | null = null, whole: [string, string] = ['', '']

  function* copy(from: string, to: string, top: boolean): Run<void> {
    let s: Hit & { node: FNode }, d: Hit
    try { s = c.vfs.need(c.cwd, from, follow) } catch (e) { if (!(e instanceof SysError)) throw e; c.warn(`cannot stat ${q(from)}: ${e.message}`); return }
    const src = s.node
    if (src.type === 'd' && !deep) { c.warn(`-r not specified; omitting directory ${q(from)}`); return }
    const make = src.type === 'd' ? 'cannot create directory' : src.type === 'l' ? 'cannot create symbolic link' : 'cannot create regular file'
    try { d = c.vfs.look(c.cwd, src.type === 'd' ? strip(to) : to, src.type !== 'l') } catch (e) { if (!(e instanceof SysError)) throw e; c.warn(`${make} ${q(to)}: ${e.message}`); return }
    if (src.type !== 'd' && !d.node && d.slash) { c.warn(`${make} ${q(to)}: Not a directory`); return }
    if (d.node === src) { c.warn(src.type === 'd' ? `cannot copy a directory, ${q(from)}, into itself, ${q(to)}` : `${q(from)} and ${q(to)} are the same file`); return }
    if (src.type === 'd') {
      if (d.node && d.node.type !== 'd') { c.warn(`cannot overwrite non-directory ${q(to)} with directory ${q(from)}`); return }
      if (src === made) { c.warn(`cannot copy a directory, ${q(strip(whole[0]))}, into itself, ${q(whole[1])}`); return }
      if (!c.vfs.can(src, s.path, 4)) { c.warn(`cannot access ${q(from)}: Permission denied`); return }
      if (!d.node) {
        const n = newNode('d', src.mode & ~UMASK)
        if (c.try(() => c.vfs.add(d, n), why => `${make} ${q(to)}: ${why}`) === undefined) return
        if (top) { made = n; whole = [from, to] }
        if (o.has('v')) c.out(`${q(from)} -> ${q(to)}\n`)
      }
      for (const k of c.vfs.fs.list(s.path)) yield* copy(join(from, k), join(to, k), false)
      const copied = c.vfs.peek(c.cwd, to)
      if (copied) stamp(copied.node, src)
      return
    }
    if (top && done.has(d.path)) { c.warn(`will not overwrite just-created ${q(to)} with ${q(from)}`); return }
    if (d.node) {
      if (d.node.type === 'd') { c.warn(`cannot overwrite directory ${q(to)} with non-directory ${q(from)}`); return }
      if (mode === 'n' || (older && d.node.mtime >= src.mtime)) return
      if (mode === 'i' && !(yield* c.ask(`cp: overwrite ${q(to)}? `))) { c.code = 1; return }
    }
    if (src.type === 'f' && !c.vfs.can(src, s.path, 4)) { c.warn(`cannot open ${q(from)} for reading: Permission denied`); return }
    const ok = c.try(() => {
      if (src.type === 'l') {
        const n = newNode('l', 0o777)
        n.target = src.target
        return c.vfs.add(d, n)
      }
      if (d.node && d.node.type === 'f') {
        if (!c.vfs.can(d.node, d.path, 2)) { if (!o.has('f')) throw new SysError('EACCES'); c.vfs.remove(d); d.node = null } else {
          d.node.text = src.text; d.node.mtime = Date.now()
          if (keep) d.node.mode = src.mode
          return d.node
        }
      }
      return c.vfs.add(d, newNode('f', keep ? src.mode : src.mode & ~UMASK & 0o777, src.text))
    }, why => `${make} ${q(to)}: ${why}`)
    if (!ok) return
    stamp(ok, src)
    done.add(d.path)
    if (o.has('v')) c.out(`${q(from)} -> ${q(to)}\n`)
  }
  for (const [from, to] of targets(c, o.rest, o.has('T'), o.get('t'))?.pairs ?? []) { made = null; yield* copy(from, to, true) }
}

export const mv: Cmd = function* (c) {
  const o = c.opts('ivnfuTt:', { interactive: 'i', verbose: 'v', 'no-clobber': 'n', force: 'f', 'update?': 'u', 'no-target-directory': 'T', 'target-directory:': 't' }, 'bSZ --backup --suffix --strip-trailing-slashes')
  const { mode, older } = overwriting(c, o)
  const done = new Set<string>()
  for (const [from, to] of targets(c, o.rest, o.has('T'), o.get('t'))?.pairs ?? []) {
    let s: Hit & { node: FNode }, d: Hit
    try { s = c.vfs.need(c.cwd, strip(from), false); if (/\/$/.test(from) && !c.vfs.isDir(c.cwd, from)) throw new SysError('ENOTDIR') } catch (e) { if (!(e instanceof SysError)) throw e; c.warn(`cannot stat ${q(from)}: ${e.message}`); continue }
    try { d = c.vfs.look(c.cwd, strip(to), false); if (/\/$/.test(to) && !d.node && s.node.type !== 'd') throw new SysError('ENOTDIR') } catch (e) { if (!(e instanceof SysError)) throw e; c.warn(`cannot move ${q(from)} to ${q(to)}: ${e.message}`); continue }
    if (d.node === s.node) {
      if (s.node.type === 'd' && inside(d.path, s.path) && d.path !== s.path) { c.warn(`cannot move ${q(from)} to a subdirectory of itself, ${q(to)}`); continue }
      if (d.path === s.path) { c.warn(`${q(from)} and ${q(to)} are the same file`); continue }
    }
    if (s.node.type === 'd' && inside(d.path, s.path)) { c.warn(`cannot move ${q(strip(from))} to a subdirectory of itself, ${q(to)}`); continue }
    if (d.node) {
      if (mode === 'n' || (older && d.node.mtime >= s.node.mtime)) continue
      if (done.has(d.path)) { c.warn(`will not overwrite just-created ${q(to)} with ${q(from)}`); continue }
      if (d.node.type === 'd' && s.node.type !== 'd') { c.warn(`cannot overwrite directory ${q(to)} with non-directory ${q(from)}`); continue }
      if (d.node.type !== 'd' && s.node.type === 'd') { c.warn(`cannot overwrite non-directory ${q(to)} with directory ${q(from)}`); continue }
      const locked = d.node.type === 'f' && !c.vfs.can(d.node, d.path, 2) && mode !== 'f' && c.io.in.kind === 'tty'
      if (mode === 'i' || locked) {
        const ok = yield* c.ask(locked && mode !== 'i' ? `mv: replace ${q(to)}, overriding mode ${d.node.mode.toString(8).padStart(4, '0')} (${modeBits(d.node.mode)})? ` : `mv: overwrite ${q(to)}? `)
        if (!ok) { c.code = 1; continue }
      }
      if (d.node.type === 'd' && d.node.kids.size) { c.warn(`cannot overwrite ${q(to)}: Directory not empty`); continue }
    }
    c.try(() => {
      if (!c.vfs.canChange(d)) throw new SysError('EACCES')
      if (d.node) c.vfs.checkRemove(d)
      c.vfs.keepOwner(s.node, s.path)
      c.vfs.remove(s); c.vfs.add(d, s.node)
      done.add(d.path)
      if (o.has('v')) c.out(`renamed ${q(from)} -> ${q(to)}\n`)
    }, why => `cannot move ${q(from)} to ${q(to)}: ${why}`)
  }
}

export const rm: Cmd = function* (c) {
  const o = c.opts('rRfivdI', { recursive: 'r', force: 'f', 'interactive?': '8', verbose: 'v', dir: 'd', 'no-preserve-root': 'N', 'preserve-root?': 'K' }, ' --one-file-system')
  const deep = o.has('r') || o.has('R')
  const order = o.list.map(([f, v]) => (f !== '8' ? f : ({ '': 'i', always: 'i', yes: 'i', once: 'I', never: 'n', no: 'n', none: 'n' } as Record<string, string>)[v] ?? c.badValue(v, '--interactive', ['never', 'once', 'always'])))
  const last = order.findLast(x => 'ifIn'.includes(x))
  const force = last === 'f', ask = last === 'i'
  if (!o.rest.length) { if (force) return; c.usage('missing operand') }

  /** Returns false when something was left behind. */
  function* remove(p: string): Run<boolean | null> { // null: the learner said no to this one
    let h: Hit & { node: FNode }
    try { h = c.vfs.need(c.cwd, p, false) } catch (e) {
      if (!(e instanceof SysError)) throw e
      if (force && (e.code === 'ENOENT' || e.code === 'ENOTDIR')) return true
      c.warn(`cannot remove ${q(p)}: ${e.message}`)
      return false
    }
    const n = h.node
    const locked = !force && c.io.in.kind === 'tty' && n.type !== 'l' && !c.vfs.can(n, h.path, 2)
    const guard = locked ? 'write-protected ' : ''
    if (n.type === 'd') {
      if (!deep && !(o.has('d') && !n.kids.size)) { c.warn(`cannot remove ${q(p)}: ${o.has('d') ? 'Directory not empty' : 'Is a directory'}`); return false }
      let ok = true // false after an error; saying no to a file still leads to the question about its folder, as in GNU rm
      if (n.kids.size) {
        if ((ask || locked) && !(yield* c.ask(`rm: descend into ${guard}directory ${q(p)}? `))) return false
        if (!c.vfs.can(n, h.path, 4)) { c.warn(`cannot remove ${q(p)}: Permission denied`); return false }
        for (const k of c.vfs.fs.list(h.path)) if ((yield* remove(join(p, k))) === false) ok = false
      }
      if (!ok) return false
    }
    if ((ask || (locked && !(n.type === 'd'))) && !(yield* c.ask(`rm: remove ${guard}${kind(n)} ${q(p)}? `))) return null
    if (n.kids.size) { c.warn(`cannot remove ${q(p)}: Directory not empty`); return false }
    try { c.vfs.remove(h) } catch (e) { if (!(e instanceof SysError)) throw e; c.warn(`cannot remove ${q(p)}: ${e.message}`); return false }
    if (o.has('v')) c.out(`removed ${n.type === 'd' ? 'directory ' : ''}${q(p)}\n`)
    return true
  }
  if (last === 'I' && (deep || o.rest.length > 3)) {
    const n = o.rest.length
    if (!(yield* c.ask(`rm: remove ${n} argument${n === 1 ? '' : 's'}${deep ? ' recursively' : ''}? `))) return
  }
  for (const p of o.rest) {
    if (/(^|\/)\.\.?\/*$/.test(p) && deep) { c.warn(`refusing to remove '.' or '..' directory: skipping ${q(p)}`); continue }
    if (deep && c.vfs.peek(c.cwd, p)?.path === '/') {
      if (o.has('N')) c.err(gym('rm --no-preserve-root is switched off on this simulated machine, so / stays') + '\n')
      else c.err(`rm: it is dangerous to operate recursively on ${p === '/' ? "'/'" : `${q(p)} (same as '/')`}\nrm: use --no-preserve-root to override this failsafe\n`)
      c.code = 1
      continue
    }
    if (/\/$/.test(p) && c.vfs.peek(c.cwd, strip(p), false)?.node.type === 'l') { c.warn(`cannot remove ${q(p)}: Not a directory`); continue }
    yield* remove(strip(p))
  }
}

export const ln: Cmd = function* (c) {
  const o = c.opts('sfnviT', { symbolic: 's', force: 'f', 'no-dereference': 'n', verbose: 'v', interactive: 'i', 'no-target-directory': 'T' }, 'bdFLPrtS --relative --target-directory --backup --logical --physical')
  if (!o.rest.length) c.usage('missing file operand')
  const soft = o.has('s'), what = soft ? 'symbolic' : 'hard'
  const dest = o.rest.length > 1 ? o.rest[o.rest.length - 1] : '.'
  const from = o.rest.length > 1 ? o.rest.slice(0, -1) : o.rest
  const here = c.vfs.peek(c.cwd, dest, !o.has('n') && !o.has('T'))
  const into = here?.node.type === 'd' && !o.has('T')
  if (from.length > 1 && !into) c.fail(`target ${q(dest)}: ${here ? 'Not a directory' : 'No such file or directory'}`)
  for (const f of from) {
    const to = into ? (o.rest.length === 1 ? './' : '') + (o.rest.length === 1 ? basename(f) : join(dest, basename(f))) : dest
    let src: FNode | undefined
    if (!soft) {
      src = c.try(() => c.vfs.need(c.cwd, f, false).node, why => `failed to access ${q(f)}: ${why}`)
      if (!src) continue
      if (src.type === 'd') { c.warn(`${f}: hard link not allowed for directory`); continue }
    }
    try {
      const h = c.vfs.look(c.cwd, strip(to), false)
      if (h.node) {
        if (h.node.type === 'd') { c.warn(`${to}: cannot overwrite directory`); continue }
        if (src === h.node) { if (o.has('f')) c.warn(`${q(f)} and ${q(to)} are the same file`); else throw new SysError('EEXIST'); continue }
        if (o.has('i') && !(yield* c.ask(`ln: replace ${q(to)}? `))) { c.code = 1; continue }
        if (!o.has('f') && !o.has('i')) throw new SysError('EEXIST')
      }
      const n = src ?? newNode('l', 0o777)
      if (soft) n.target = f; else c.vfs.keepOwner(n, c.vfs.need(c.cwd, f, false).path)
      c.vfs.add(h, n)
      if (o.has('v')) c.out(`${q(to)} ${soft ? '->' : '=>'} ${q(f)}\n`)
    } catch (e) {
      if (!(e instanceof SysError)) throw e
      c.warn(`failed to create ${what} link ${q(to)}${soft || e.code === 'EEXIST' ? '' : ` => ${q(f)}`}: ${e.message}`)
    }
  }
}

export const chmod: Cmd = c => {
  // `chmod -x file` looks like an option but is a mode
  const at = c.args.findIndex(a => /^-[rwxXst]+(,|$)/.test(a) || /^-[rwxXst]*[-+=,]/.test(a))
  const end = c.args.indexOf('--')
  let minus: string | null = null
  const args = [...c.args]
  if (at >= 0 && (end < 0 || at < end)) minus = args.splice(at, 1)[0]
  const o = (minus === null ? c : Object.assign(Object.create(Object.getPrototypeOf(c)) as Ctx, c, { args })).opts('Rvcf', { recursive: 'R', verbose: 'v', changes: 'c', quiet: 'f', silent: 'f', 'reference:': 'r' }, ' --preserve-root --no-preserve-root')
  if (o.has('r')) c.notYet('option --reference')
  const rest = minus === null ? o.rest : [minus, ...o.rest]
  if (!rest.length) c.usage('missing operand')
  const [spec, ...files] = rest
  if (applyMode(spec, 0, false) === null) c.usage(`invalid mode: ‘${spec}’`)
  if (!files.length) c.usage(`missing operand after ‘${spec}’`)
  const show = (m: number) => `${m.toString(8).padStart(4, '0')} (${modeBits(m)})`
  const change = (p: string, top: boolean) => {
    const h = c.try(() => c.vfs.need(c.cwd, p, top), why => `cannot access ${q(p)}: ${why}`)
    if (!h || (h.node.type === 'l' && !top)) return
    if (!c.vfs.mine(h.path)) { c.warn(`changing permissions of ${q(p)}: Operation not permitted`); return }
    const old = h.node.mode, now = applyMode(spec, old, h.node.type === 'd')!
    h.node.mode = now
    if (old !== now && (o.has('v') || o.has('c'))) c.out(`mode of ${q(p)} changed from ${show(old)} to ${show(now)}\n`)
    else if (o.has('v')) c.out(`mode of ${q(p)} retained as ${show(old)}\n`)
    if (o.has('R') && h.node.type === 'd') {
      if (!c.vfs.can(h.node, h.path, 4)) { c.warn(`cannot read directory ${q(p)}: Permission denied`); return }
      for (const k of c.vfs.fs.list(h.path)) change(join(p, k), false)
    }
  }
  for (const f of files) change(f, true)
}

export const tee: Cmd = function* (c) {
  const o = c.opts('ai', { append: 'a', 'ignore-interrupts': 'i' }, 'p --output-error')
  const sinks = o.rest.map(p => c.try(() => c.sh.open(p, o.has('a'), c.io), why => `${p}: ${why}`)).filter(s => s !== undefined)
  const put = (s: string) => { c.out(s); for (const k of sinks) k.write(s) }
  if (c.io.in.kind !== 'tty') { put(yield* c.io.in.read()); return }
  for (let l = yield* c.io.in.line(); l !== null; l = yield* c.io.in.line()) put(l + '\n')
}
