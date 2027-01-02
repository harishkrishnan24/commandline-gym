/** Normal and Visual mode: reading one command and running it. */
import { at, eq, firstNonBlank, lt } from './buffer.ts'
import { charLen, indentLen, vstart } from './cols.ts'
import { commentBlock } from './comment.ts'
import { insert, openLine } from './insert.ts'
import { motions, advance, downLines } from './motions.ts'
import { addNumber, blockNumbers } from './number.ts'
import { objects } from './objects.ts'
import { applyOp, blockInsert, clamp, join, motionRegion, operators, regionReg, remove, reselect, swapCase, visualRegion } from './operators.ts'
import { needReg, put } from './put.ts'
import { isReg, regText, type Reg } from './registers.ts'
import { commandLine, searchLine } from './cmdline.ts'
import { exec } from './ex.ts'
import { gn, repeatSearch, star, starText } from './search.ts'
import { keyLabel, keysToText, textToKeys } from '../keys.ts'
import type { TokKind } from '../screen.ts'
import { checkSize, Fail, MAX, MAXKEYS, notYet, type Cmd, type Gen, type Put, type Region } from './types.ts'
import type { Vim } from './vim.ts'

interface Def { kind: TokKind; run: (v: Vim, c: Cmd) => void | Gen }
type Run = Def['run']
const isGen = (x: void | Gen): x is Gen => !!x && typeof (x as Gen).next === 'function'
export function* call(r: void | Gen): Gen { if (isGen(r)) yield* r }
const cancel = () => new Fail('')
const go = (name: string, v: Vim, c: Cmd) => call(motions.get(name)!(v, c))

// ---- Motions that need more than the buffer
const searches: Record<string, Run> = {
  '/': (v, c) => searchLine(v, c, '/'), '?': (v, c) => searchLine(v, c, '?'),
  n: (v, c) => repeatSearch(v, c, 1), N: (v, c) => repeatSearch(v, c, -1),
  '*': (v, c) => star(v, c, 1, true), '#': (v, c) => star(v, c, -1, true), 'g*': (v, c) => star(v, c, 1, false), 'g#': (v, c) => star(v, c, -1, false),
}
const motion = (name: string): Def | undefined => {
  const s = searches[name], m = motions.get(name)
  return s ? { kind: 'search', run: s } : m ? { kind: 'motion', run: m } : undefined
}

/** Read a command name: g, z, Z, [ and ] take a second key. */
function* commandName(v: Vim, k: string, kind: TokKind): Gen<string> {
  v.tok(k, kind)
  if (!/^[gzZ[\]]$/.test(k)) return k
  const k2 = yield* v.key()
  if (k2 === '<Esc>' || k2 === '<C-c>') throw cancel()
  let name = k + (k2 === ' ' ? '<Space>' : k2)
  if (name === 'gr' || name === 'zu') name += yield* v.key() // such as grn to rename; not simulated, but all three keys belong to it
  v.retok(name, kind)
  return name
}
const isDigit = (k: string, n: number) => (n > 0 ? /^[0-9]$/ : /^[1-9]$/).test(k)

const sameText = (a: string[], b: string[]) => a === b || (a.length === b.length && a.every((l, i) => l === b[i]))
/** Commands that take the cursor's column as the one to remember even when they fail. */
const RECOLUMN = /^([nN(){}'`%\/?uUJ]|gJ|<C-r>|object)$/
/** Commands that leave it alone when they change nothing. */
const STILL = new Set(['m', 'q', '@', '.', 'gv', 'v', 'V', '<C-v>', '<C-o>', '<Tab>', '<C-i>', '<C-g>', ':', '&', '<C-l>', '<C-e>', '<C-y>', 'p', 'P'])
/** One whole command, including any text typed in Insert mode that belongs to it. */
export function* command(v: Vim): Gen {
  const c: Cmd = { reg: '', count: 0, n: 1, op: '', incl: false, line: false, one: false, noAdj: false, start: null, force: '', vis: v.visual?.mode ?? '', want: true, old: v.win.want, arg: '', what: '' }
  v.beginCommand()
  let k = yield* v.key()
  v.started()
  v.before = v.message
  c.old = v.win.want
  c.vis = v.visual?.mode ?? ''
  const from = at(v.cur), { lines } = v.buf
  let failed = false
  try {
    for (;;) {
      if (k === '"') {
        v.tok('"', 'register')
        const r = yield* v.key()
        if (r === '=') { yield* skipLine(v); throw notYet('The expression register "=') }
        if (!isReg(r)) throw r === '<Esc>' ? cancel() : new Fail(`${keyLabel(r)} is not a register`)
        v.retok('"' + r, 'register')
        c.reg = r
      } else if (k === '<Del>' && c.count) {
        c.count = Math.floor(c.count / 10)
        v.toks.pop()
        if (c.count) v.tok(String(c.count), 'count')
      } else if (isDigit(k, c.count)) {
        c.count = Math.min(99999999, c.count * 10 + Number(k))
        v.countTok(k)
      } else break
      k = yield* v.key()
    }
    c.n = c.count || 1
    v.rec = [k]
    yield* run(v, c, k)
    v.endCommand(true)
  } catch (e) {
    if (!(e instanceof Fail)) throw e
    v.queue.length = 0
    failed = true
    if (!v.visual) clamp(v)
    v.failed(e)
  }
  if (v.done) return
  if (!v.visual) clamp(v)
  else if (v.message === v.before) v.message = null // it was hiding "-- VISUAL --"
  const still = eq(from, v.cur) && sameText(lines, v.buf.lines) && (failed ? !RECOLUMN.test(c.what) : STILL.has(c.what) || (c.what === '<Esc>' && !c.vis))
  if (c.want && !v.keepWant && !still) v.updateWant()
  v.keepWant = false
  v.settle()
}
function* run(v: Vim, c: Cmd, k: string): Gen {
  const name = c.what = yield* commandName(v, k, 'action')
  const own = (v.visual ? VISUAL : NORMAL).get(name)
  if (own) { v.retok(name, own.kind); return yield* call(own.run(v, c)) }
  if (operators.has(name)) {
    v.retok(name, 'operator')
    if (v.visual) return yield* visualOp(v, c, name)
    return yield* operator(v, c, name)
  }
  const m = motion(name)
  if (m) {
    v.retok(name, m.kind)
    const from = at(v.cur)
    yield* call(m.run(v, c))
    if (!eq(from, v.cur)) v.emit({ t: 'move', kind: name })
    return
  }
  const shared = SHARED.get(name)
  if (shared) { v.retok(name, shared.kind); return yield* call(shared.run(v, c)) }
  throw notYet(name.startsWith('<') ? keyLabel(name) : name)
}

/** Read the rest of a command that is not simulated, so that its keys do not run as commands of their own. */
export function* skipLine(v: Vim): Gen { for (let k = ''; !/^<(CR|Esc|C-c)>$/.test(k);) k = yield* v.key() }

// ---- Operators in Normal mode
const LATER = new Set(['=', '!', 'gq', 'gw', 'zf', 'g@'])
function* operator(v: Vim, c: Cmd, op: string): Gen {
  c.op = op
  const from = at(v.cur)
  let n = 0, k = yield* v.key()
  for (;;) {
    if (k === '<Del>' && n) { n = Math.floor(n / 10); v.rec.pop(); v.toks.pop(); if (n) v.tok(String(n), 'count') }
    else if (isDigit(k, n)) { n = n * 10 + Number(k); v.rec.pop(); v.countTok(k) }
    else if (k === 'v' || k === 'V' || k === '<C-v>') { c.force = k === '<C-v>' ? '^V' : k; v.tok(k, 'motion') }
    else break
    k = yield* v.key()
  }
  if (n) c.n = c.count = (c.count || 1) * n
  if (k === '<Esc>' || k === '<C-c>') throw cancel()
  const own = op.at(-1)!
  let line = k === own && op !== 'g@'
  if (line) v.tok(k, 'operator')
  else if (k === 'i' || k === 'a') {
    v.tok(k, 'object')
    const o = yield* v.key()
    if (o === '<Esc>') throw cancel()
    const obj = objects.get(o)
    if (!obj) throw notYet(k + o)
    v.retok(k + o, 'object')
    c.what = 'object'
    obj(v, c, k === 'a')
  } else {
    const name = c.what = yield* commandName(v, k, 'motion')
    if (name === 'gc') {
      v.retok('gc', 'object')
      const [a, z] = commentBlock(v)
      c.start = { row: a, col: 0 }; v.cur = { row: z, col: 0 }; c.line = true
    } else if (name === op || name === '_') { line = true; v.retok(name, name === op ? 'operator' : 'motion') }
    else if (name === 'gn' || name === 'gN') { v.retok(name, 'object'); gn(v, c, name === 'gn' ? 1 : -1) }
    else if (name === 'gv') throw notYet(op + name)
    else {
      const m = motion(name)
      if (!m) throw name === ':' ? notYet(op + ':') : new Fail(`${op} needs a motion or text object, and ${keyLabel(name)} is not one`)
      v.retok(name, m.kind)
      const old = v.cur
      try { yield* call(m.run(v, c)) } catch (e) { if (old === v.cur || name === '/' || name === '?') v.cur = from; throw e }
    }
  }
  if (line) {
    c.line = true
    downLines(v, c.n - 1)
    if (op !== 'd' && op !== '<' && op !== '>' && op !== 'y') v.cur.col = firstNonBlank(v.line)
  }
  // Only now: the motion belongs to the command, and must not run on its own
  if (LATER.has(op)) { v.cur = from; throw notYet(op) }
  c.want = true
  c.what = ''
  yield* applyOp(v, c, motionRegion(v, c, from))
}
/** Selected text, without the line break after it. */
const selected = (v: Vim, r: Region) => { const t = regionReg(v, r).text; return (!r.incl && !r.block && r.end.col === 0 ? t.slice(0, -1) : t).join('\n') }
/** An operator with a fixed motion: x is dl, D is d$. */
const fixed = (op: string, name: string): Run => function* (v, c) {
  c.op = op
  const from = at(v.cur)
  yield* go(name, v, c)
  c.want = true
  yield* applyOp(v, c, motionRegion(v, c, from))
}
function* visualOp(v: Vim, c: Cmd, op: string, mode = v.visual!.mode): Gen {
  c.op = op
  if (LATER.has(op)) throw notYet(op)
  yield* applyOp(v, c, visualRegion(v, c, mode))
}
/** D, Y, C and friends work on whole lines, or to the line end in a block. */
const upper = (op: string, toEnd = false, lines = false): Run => (v, c) => {
  const mode = v.visual!.mode
  if (mode !== '^V' || lines) v.visual!.mode = 'V'
  else if (toEnd) v.win.want = MAX
  return visualOp(v, c, op, mode)
}

// ---- Insert commands
const ins = (where: (v: Vim) => void, replace = false): Run => function* (v, c) {
  where(v)
  v.setDot(c, false)
  yield* insert(v, { count: c.n, replace })
}
const open = (below: boolean): Run => function* (v, c) { v.setDot(c, false); yield* openLine(v, below, c.n) }

// ---- Visual mode
const visual = (mode: 'v' | 'V' | '^V'): Run => (v, c) => {
  if (v.visual) {
    if (v.visual.mode === mode) v.endVisual(); else v.visual.mode = mode
    v.modeMsg()
    return
  }
  v.visual = { mode, start: at(v.cur) }
  v.modeMsg()
  if (!c.count) return
  const s = v.visSize
  if (s) {
    const size = { mode: s.mode, lines: s.mode !== 'v' || s.lines > 1 ? s.lines * c.n : 1, cols: s.lines <= 1 || s.mode === '^V' ? s.cols * c.n : s.cols }
    reselect(v, size)
    c.want = false
  } else if (mode === 'V') { v.cur.row = Math.min(v.buf.lines.length - 1, v.cur.row + c.n - 1); advance(v, v.win.want); c.want = false }
  else v.cur.col = Math.min(v.line.length, v.cur.col + c.n - 1)
}
const swapEnds = (v: Vim) => { const s = v.visual!.start; v.visual!.start = at(v.cur); v.cur = at(s) }
const putCmd = (dir: 1 | -1, o: Put = {}): Run => (v, c) => { v.buf.newStep(v.cur); v.setMark('[', v.cur); v.setMark(']', v.cur); v.setDot(c, false); const r = needReg(v, c.reg); put(v, c, r, dir, o) }
const visualPut = (keep: boolean): Run => (v, c) => {
  const reg = v.regs.get(c.reg), mode = v.visual!.mode, name = c.reg
  c.op = 'd'
  const r = visualRegion(v, c), start = at(r.start), end = at(r.end)
  v.setDot(c, true)
  c.reg = keep ? '_' : ''
  v.quiet++
  remove(v, c, r)
  v.quiet--
  clamp(v)
  c.reg = name
  // Neovim deletes the selection even when there is nothing to put
  if (!reg && v.buf.empty) { v.msg('--No lines in buffer--'); throw new Fail('There is nothing to put') }
  if (!reg) { if (mode === 'V') v.cur.col = 0; needReg(v, name === '' ? '\0' : name) }
  const all = v.buf.empty
  const dir = (mode !== 'V' && v.cur.col < start.col) || (mode === 'V' && v.cur.row < start.row) ? 1 : -1
  put(v, c, reg!, dir, { rows: r.block ? r.end.row - r.start.row + 1 : undefined, line: mode === 'V', split: mode === 'v', fwd: mode === '^V' && !keep && reg!.type === 'V' ? end : undefined })
  const last = v.buf.lines.length - 1
  if (all && v.buf.lines[last] === '') { v.buf.splice(last, 1, [], v.cur); clamp(v) }
  const a = v.buf.marks.get('['), z = v.buf.marks.get(']')
  if (a && z) v.buf.visual = { mode, start: at(a), end: at(z), want: 0 }
}
const blockEdit = (append: boolean): Run => function* (v, c) {
  const mode = v.visual!.mode
  if (mode !== '^V') {
    // Outside a block these insert once: I in the first column, A after the end of the selection
    const s = { row: v.visual!.start.row, col: 0 }, e = at(v.cur), end = v.win.want === MAX // v$A goes before the last character
    v.visual!.mode = 'V'
    visualRegion(v, c, mode)
    v.setDot(c, true)
    const [first, last] = lt(e, s) ? [e, s] : [s, e]
    v.cur = at(first)
    if (append) { v.cur = last; if (end) clamp(v); else v.cur.col = Math.min(v.line.length, last.col && last.col + charLen(v.line, last.col)) }
    yield* insert(v, { count: c.n })
    return
  }
  c.op = append ? 'A' : 'I'
  yield* blockInsert(v, c, visualRegion(v, c), append)
}
const object = (around: boolean): Run => function* (v, c) {
  const k = around ? 'a' : 'i'
  const o = yield* v.key()
  if (o === '<Esc>') throw cancel()
  const obj = objects.get(o)
  if (!obj) throw notYet(k + o)
  v.retok(k + o, 'object')
  c.what = 'object'
  obj(v, c, around)
  v.modeMsg()
}

// ---- Macros, dot, undo
export function playKeys(v: Vim, r: Reg, times: number) {
  const keys = textToKeys(regText(r))
  if (!keys.length) return
  times = Math.min(times, Math.ceil(MAXKEYS / keys.length) + 1) // enough for Vim.key() to stop it
  const all: string[] = []
  for (let i = 0; i < times; i++) for (const k of keys) all.push(k)
  v.queue = [...all, ...v.queue]
}
const record: Run = function* (v) {
  if (v.recording) {
    const { reg, keys } = v.recording
    v.recording = null
    v.regs.set(reg, { type: 'v', text: keysToText(keys.slice(0, -1)).split('\n'), width: 0 }, false)
    v.lastRecorded = reg.toLowerCase()
    v.clearMsg()
    return
  }
  const k = yield* v.charArg('register')
  if (/^[:\/?]$/.test(k)) throw notYet(`q${k} (the window with earlier commands)`)
  if (!/^[a-zA-Z0-9"]$/.test(k)) throw new Fail('Record into a register from a to z')
  v.recording = { reg: k, keys: [] }
  v.msg(`recording @${k}`)
}
const play: Run = function* (v, c) {
  const k = yield* v.charArg('register')
  if (k === ':') {
    if (!v.lastEx) throw new Fail('No command has been typed yet', 'E30: No previous command line')
    for (let i = 0; i < c.n; i++) { v.tick(); yield* exec(v, v.lastEx) }
    v.lastMacro = ':'
    return
  }
  if (k === '=') { yield* skipLine(v); throw notYet('@=') }
  const name = k === '@' ? v.lastMacro : k
  if (name === ':') { for (let i = 0; i < c.n; i++) { v.tick(); yield* exec(v, v.lastEx) } return }
  if (!name) throw new Fail('Play a macro by name first', 'E748: No previously used register')
  const r = v.regs.get(name)
  v.lastMacro = name
  if (!r) throw new Fail(`Register ${name} is empty, so there is no macro to play`)
  playKeys(v, r, c.n)
}
const repeat: Run = function* (v, c) {
  const d = v.dot
  if (!d) throw new Fail('There is no change to repeat yet')
  if (c.count) d.count = c.count
  if (/^[1-8]$/.test(d.reg)) d.reg = String(Number(d.reg) + 1)
  yield* v.redo(function* () {
    if (d.vis && v.visSize) { reselect(v, d.vis) }
    v.queue.unshift(...(d.reg ? ['"', d.reg] : []), ...(d.count ? String(d.count) : ''), ...d.keys)
    yield* command(v)
  })
}
const undo = (dir: 'undo' | 'redo'): Run => (v, c) => { c.want = true; v.undo(dir, c.n) }

// ---- Small edits
const replaceChar: Run = function* (v, c) {
  const k = yield* v.charArg('char', true)
  const l = v.line, { row, col } = v.cur
  let e = col
  for (let i = 0; i < c.n; i++) { if (e >= l.length) throw new Fail(`There ${l.length - col === 1 ? 'is' : 'are'} only ${l.length - col} character${l.length - col === 1 ? '' : 's'} left to replace`); e += charLen(l, e) }
  v.setDot(c, false)
  if (k === '\n') {
    const ind = v.o.autoindent ? l.slice(0, Math.min(col, indentLen(l))) : ''
    v.buf.splice(row, 1, [l.slice(0, col), ind + l.slice(e).replace(v.o.autoindent ? /^[ \t]+/ : /^$/, '')], v.cur)
    v.cur = { row: row + 1, col: firstNonBlank(v.buf.lines[row + 1]) }
  } else {
    const s = k.repeat(c.n)
    v.buf.splice(row, 1, [l.slice(0, col) + s + l.slice(e)], v.cur)
    v.cur.col = col + s.length - k.length
    v.buf.marks.set('[', { row, col }); v.buf.marks.set(']', at(v.cur))
  }
}
const tilde: Run = (v, c) => {
  const l = v.line, { row, col } = v.cur
  if (l === '') throw new Fail('There is no character here')
  v.setDot(c, false)
  const e = Math.min(l.length, col + c.n)
  const now = l.slice(0, col) + swapCase(l.slice(col, e)) + l.slice(e)
  if (now === l) v.buf.touch(row, v.cur); else v.buf.splice(row, 1, [now], v.cur)
  v.buf.marks.set('[', { row, col }); v.buf.marks.set(']', { row, col: e - 1 })
  v.cur.col = Math.min(e, l.length - 1)
}
const joinCmd = (space: boolean): Run => (v, c) => {
  const n = Math.max(2, c.n), left = v.buf.lines.length - v.cur.row
  if (n > left && n === 2) throw new Fail('There is no line below to join')
  v.setDot(c, false)
  join(v, v.cur.row, Math.min(n, left), space)
}
const blankLine = (below: boolean): Run => (v, c) => {
  v.setDot(c, false)
  const row = v.cur.row
  checkSize(c.n)
  v.buf.splice(below ? row + 1 : row, 0, Array(c.n).fill(''), v.cur)
  if (!below) v.cur.row = row + c.n
}
const scroll = (f: (v: Vim, c: Cmd) => void): Run => f
const jump = (dir: 1 | -1): Run => (v, c) => { if (c.vis) throw new Fail('Jumping back and forth does not work while text is selected'); v.jump(dir * c.n) }
const unsupported = (what: string): Run => () => { throw notYet(what) }
const gv: Run = (v, c) => {
  const s = v.buf.visual
  if (!s || s.start.row >= v.buf.lines.length) throw new Fail('There is no earlier selection to bring back')
  if (v.visual) v.saveVisual(true); else v.visual = { mode: s.mode, start: at(s.start) }
  v.visual = { mode: s.mode, start: at(s.start) }
  v.cur = at(s.start); clamp(v); v.visual.start = v.cur
  v.cur = at(s.end)
  clamp(v)
  if (s.want === MAX) { v.win.want = MAX; c.want = false }
  v.modeMsg()
}

const d = (kind: TokKind, run: Run): Def => ({ kind, run })
/** Commands that work in both Normal and Visual mode. */
const SHARED = new Map<string, Def>(Object.entries({
  '<C-d>': d('motion', (v, c) => v.halfPage(1, c)), '<C-u>': d('motion', (v, c) => v.halfPage(-1, c)),
  '<C-f>': d('motion', (v, c) => v.page(1, c.n)), '<PageDown>': d('motion', (v, c) => v.page(1, c.n)),
  '<C-b>': d('motion', (v, c) => v.page(-1, c.n)), '<PageUp>': d('motion', (v, c) => v.page(-1, c.n)),
  '<C-e>': d('motion', scroll((v, c) => v.scrollBy(c.n))), '<C-y>': d('motion', scroll((v, c) => v.scrollBy(-c.n))),
  zt: d('action', (v, c) => v.viewTo('t', c, false)), 'z<CR>': d('action', (v, c) => v.viewTo('t', c, true)),
  zz: d('action', (v, c) => v.viewTo('z', c, false)), 'z.': d('action', (v, c) => v.viewTo('z', c, true)),
  zb: d('action', (v, c) => v.viewTo('b', c, false)), 'z-': d('action', (v, c) => v.viewTo('b', c, true)),
  m: d('action', function* (v) {
    const k = yield* v.charArg()
    if (!/^[a-zA-Z'`[\]<>]$/.test(k)) throw new Fail('Marks are named with a letter from a to z')
    if (k === "'" || k === '`') v.setJump(); else v.setMark(k, v.cur)
  }),
  q: d('action', record), '@': d('action', play),
  ':': d('ex', (v, c) => commandLine(v, c)),
  '<C-o>': d('motion', jump(-1)), '<Tab>': d('motion', jump(1)),
  gn: d('object', (v, c) => gn(v, c, 1)), gN: d('object', (v, c) => gn(v, c, -1)),
  '<C-l>': d('action', v => { v.hl = false; v.clearMsg() }),
  '<C-g>': d('action', v => v.fileInfo()),
  '<Esc>': d('mode', () => {}), '<C-c>': d('mode', v => { if (!v.visual) v.msg('Type  :qa  and press <Enter> to exit Nvim') }),
  '<C-w>': d('action', function* (v) {
    let k = yield* v.key()
    while (/^([0-9]|g)$/.test(k)) k = yield* v.key()
    throw /^<(Esc|C-c)>$/.test(k) ? cancel() : notYet('Ctrl-W (windows)')
  }), '<C-]>': d('action', unsupported('Jumping to tags')), K: d('action', unsupported('K')),
  '<Nop>': d('action', () => {}),
}))
const NORMAL = new Map<string, Def>(Object.entries({
  i: d('mode', ins(() => {})), '<Insert>': d('mode', ins(() => {})),
  a: d('mode', ins(v => { if (v.line) v.cur.col += charLen(v.line, v.cur.col) })),
  I: d('mode', ins(v => { v.cur.col = indentLen(v.line) })), gI: d('mode', ins(v => { v.cur.col = 0 })),
  A: d('mode', ins(v => { v.cur.col = v.line.length })),
  gi: d('mode', ins(v => { const p = v.buf.marks.get('^'); if (p) { v.cur = { row: Math.min(p.row, v.buf.lines.length - 1), col: p.col }; v.cur.col = Math.min(v.cur.col, v.line.length) } v.rec = ['i'] })),
  o: d('mode', open(true)), O: d('mode', open(false)), R: d('mode', ins(() => {}, true)),
  x: d('action', fixed('d', 'l')), '<Del>': d('action', fixed('d', 'l')), X: d('action', fixed('d', 'h')), D: d('action', fixed('d', '$')), C: d('action', fixed('c', '$')),
  s: d('action', fixed('c', 'l')), S: d('action', fixed('c', '_')), Y: d('action', fixed('y', '$')),
  r: d('action', replaceChar), '~': d('action', tilde), J: d('action', joinCmd(true)), gJ: d('action', joinCmd(false)),
  p: d('action', putCmd(1)), P: d('action', putCmd(-1)), gp: d('action', putCmd(1, { end: true })), gP: d('action', putCmd(-1, { end: true })),
  u: d('action', undo('undo')), '<C-r>': d('action', undo('redo')), U: d('action', v => v.undoLine()), '.': d('action', repeat),
  '&': d('action', function* (v, c) { v.msg(':&&'); yield* exec(v, (c.count > 1 ? `.,.+${c.count - 1}` : '') + '&&'); v.setDot(newDotCmd, false) }),
  'g&': d('action', function* (v) { yield* exec(v, '%s//~/&') }),
  '<C-a>': d('action', (v, c) => { addNumber(v, c.n); v.setDot(c, false) }), '<C-x>': d('action', (v, c) => { addNumber(v, -c.n); v.setDot(c, false) }),
  v: d('mode', visual('v')), V: d('mode', visual('V')), '<C-v>': d('mode', visual('^V')), gv: d('mode', gv),
  Q: d('action', (v, c) => { const r = v.lastRecorded && v.regs.get(v.lastRecorded); if (!r) throw new Fail('No macro has been recorded yet', "E354: Invalid register name: '^@'"); playKeys(v, r, c.n) }),
  ZZ: d('ex', function* (v) { yield* exec(v, 'x') }), ZQ: d('ex', function* (v) { yield* exec(v, 'q!') }),
  '[<Space>': d('action', blankLine(false)), ']<Space>': d('action', blankLine(true)),
  '<C-^>': d('action', v => v.alternate()),
  g8: d('action', unsupported('g8')),
} satisfies Record<string, Def>))
const newDotCmd = { reg: '', count: 0 } as Cmd
const VISUAL = new Map<string, Def>(Object.entries({
  '<Esc>': d('mode', v => v.endVisual()), '<C-c>': d('mode', v => v.endVisual()),
  v: d('mode', visual('v')), V: d('mode', visual('V')), '<C-v>': d('mode', visual('^V')), gv: d('mode', gv),
  o: d('motion', swapEnds),
  O: d('motion', (v, c) => {
    const s = v.visual!.start
    if (v.visual!.mode !== '^V') return swapEnds(v)
    const ts = v.o.tabstop, a = vstart(v.buf.lines[s.row], s.col, ts), b = vstart(v.line, v.cur.col, ts), row = v.cur.row
    v.cur = at(s); advance(v, b); v.visual!.start = at(v.cur)
    v.cur = { row, col: 0 }; advance(v, a); v.win.want = a; c.want = false
  }),
  x: d('operator', (v, c) => visualOp(v, c, 'd')), '<Del>': d('operator', (v, c) => visualOp(v, c, 'd')), '<BS>': d('motion', (v, c) => go('<BS>', v, c)),
  X: d('operator', upper('d')), D: d('operator', upper('d', true)), Y: d('operator', upper('y')),
  s: d('operator', (v, c) => visualOp(v, c, 'c')), S: d('operator', upper('c', false, true)), R: d('operator', upper('c', false, true)), C: d('operator', upper('c', true)),
  J: d('action', (v, c) => visualOp(v, c, 'J')), gJ: d('action', (v, c) => visualOp(v, c, 'gJ')),
  u: d('operator', (v, c) => visualOp(v, c, 'gu')), U: d('operator', (v, c) => visualOp(v, c, 'gU')), '~': d('operator', (v, c) => visualOp(v, c, 'g~')),
  r: d('action', function* (v, c) {
    c.arg = yield* v.charArg('char', true)
    if (c.arg === '\n') throw notYet('Replacing a selection with line breaks')
    yield* visualOp(v, c, 'r')
  }),
  p: d('action', visualPut(false)), P: d('action', visualPut(true)),
  I: d('mode', blockEdit(false)), A: d('mode', blockEdit(true)),
  i: d('object', object(false)), a: d('object', object(true)),
  '*': d('search', (v, c) => { const r = visualRegion(v, c); starText(v, c, selected(v, r), at(r.start), 1) }),
  '#': d('search', (v, c) => { const r = visualRegion(v, c); starText(v, c, selected(v, r), at(r.start), -1) }),
  '<C-a>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), c.n, false)), '<C-x>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), -c.n, false)),
  'g<C-a>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), c.n, true)), 'g<C-x>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), -c.n, true)),
  '@': d('action', function* (v) {
    const k = yield* v.charArg('register')
    if (v.visual!.mode !== 'V') throw notYet('@ on part of a line')
    v.endVisual()
    yield* exec(v, `'<,'>normal @${k}`)
  }),
} satisfies Record<string, Def>))
