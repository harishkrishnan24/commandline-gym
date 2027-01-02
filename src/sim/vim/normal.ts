/** Normal and Visual mode: reading one command and running it. */
import { at, eq, firstNonBlank } from './buffer.ts'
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
import { Fail, MAX, notYet, type Cmd, type Gen, type Put } from './types.ts'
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
  const name = k + (k2 === ' ' ? '<Space>' : k2)
  v.retok(name, kind)
  return name
}
const isDigit = (k: string, n: number) => (n > 0 ? /^[0-9]$/ : /^[1-9]$/).test(k)

/** One whole command, including any text typed in Insert mode that belongs to it. */
export function* command(v: Vim): Gen {
  const c: Cmd = { reg: '', count: 0, n: 1, op: '', incl: false, line: false, one: false, noAdj: false, start: null, force: '', vis: v.visual?.mode ?? '', want: true, old: v.win.want, arg: '' }
  v.beginCommand()
  let k = yield* v.key()
  v.started()
  c.old = v.win.want
  c.vis = v.visual?.mode ?? ''
  try {
    for (;;) {
      if (k === '"') {
        v.tok('"', 'register')
        const r = yield* v.key()
        if (!isReg(r)) throw r === '<Esc>' ? cancel() : new Fail(`${keyLabel(r)} is not a register`)
        v.retok('"' + r, 'register')
        c.reg = r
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
    if (!v.visual) clamp(v)
    v.failed(e)
  }
  if (v.done) return
  if (!v.visual) clamp(v)
  if (c.want && !v.keepWant) v.updateWant()
  v.keepWant = false
  v.settle()
}
function* run(v: Vim, c: Cmd, k: string): Gen {
  const name = yield* commandName(v, k, 'action')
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

// ---- Operators in Normal mode
function* operator(v: Vim, c: Cmd, op: string): Gen {
  c.op = op
  if (op === '=' || op === '!' || op === 'gq' || op === 'gw' || op === 'zf' || op === 'g@') throw notYet(op)
  const from = at(v.cur)
  let n = 0, k = yield* v.key()
  for (;;) {
    if (isDigit(k, n)) { n = n * 10 + Number(k); v.rec.pop(); v.countTok(k) }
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
    obj(v, c, k === 'a')
  } else {
    const name = yield* commandName(v, k, 'motion')
    if (name === 'gc') {
      v.retok('gc', 'object')
      const [a, z] = commentBlock(v)
      c.start = { row: a, col: 0 }; v.cur = { row: z, col: 0 }; c.line = true
    } else if (name === op) { line = true; v.retok(name, 'operator') }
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
  c.want = true
  yield* applyOp(v, c, motionRegion(v, c, from))
}
/** An operator with a fixed motion: x is dl, D is d$. */
const fixed = (op: string, name: string): Run => function* (v, c) {
  c.op = op
  const from = at(v.cur)
  yield* go(name, v, c)
  c.want = true
  yield* applyOp(v, c, motionRegion(v, c, from))
}
function* visualOp(v: Vim, c: Cmd, op: string): Gen {
  c.op = op
  if (op === '=' || op === '!' || op === 'gq' || op === 'gw' || op === 'zf' || op === 'g@') throw notYet(op)
  yield* applyOp(v, c, visualRegion(v, c))
}
/** D, Y, C and friends work on whole lines, or to the line end in a block. */
const upper = (op: string, toEnd = false): Run => (v, c) => {
  if (v.visual!.mode !== '^V') v.visual!.mode = 'V'
  else if (toEnd) v.win.want = MAX
  return visualOp(v, c, op)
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
  } else if (mode === 'V') v.cur.row = Math.min(v.buf.lines.length - 1, v.cur.row + c.n - 1)
  else v.cur.col = Math.min(v.line.length, v.cur.col + c.n - 1)
}
const swapEnds = (v: Vim) => { const s = v.visual!.start; v.visual!.start = at(v.cur); v.cur = at(s) }
const putCmd = (dir: 1 | -1, o: Put = {}): Run => (v, c) => { const r = needReg(v, c.reg); v.setDot(c, false); put(v, c, r, dir, o) }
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
  if (!reg) needReg(v, name === '' ? '\0' : name)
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
    // Outside a block these insert once, at the start or the end of the selection
    const r = visualRegion(v, c)
    v.setDot(c, true)
    v.cur = append ? at(r.end) : at(r.start)
    if (append && (mode === 'v' || r.end.col)) v.cur.col = Math.min(v.line.length, v.cur.col + (r.incl ? charLen(v.line, v.cur.col) : 0))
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
  obj(v, c, around)
  v.modeMsg()
}

// ---- Macros, dot, undo
export function playKeys(v: Vim, r: Reg, times: number) {
  const keys = textToKeys(regText(r))
  if (keys.length * times > 200000) throw new Fail('That is too many keys to play')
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
  if (!/^[a-zA-Z0-9"]$/.test(k)) throw new Fail('Record into a register from a to z')
  v.recording = { reg: k, keys: [] }
  v.msg(`recording @${k}`)
}
const play: Run = function* (v, c) {
  const k = yield* v.charArg('register')
  if (k === ':') {
    if (!v.lastEx) throw new Fail('No command has been typed yet', 'E30: No previous command line')
    for (let i = 0; i < c.n; i++) yield* exec(v, v.lastEx)
    v.lastMacro = ':'
    return
  }
  const name = k === '@' ? v.lastMacro : k
  if (name === ':') { for (let i = 0; i < c.n; i++) yield* exec(v, v.lastEx); return }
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
  }
}
const tilde: Run = (v, c) => {
  const l = v.line, { row, col } = v.cur
  if (l === '') throw new Fail('There is no character here')
  v.setDot(c, false)
  const e = Math.min(l.length, col + c.n)
  v.buf.splice(row, 1, [l.slice(0, col) + swapCase(l.slice(col, e)) + l.slice(e)], v.cur)
  v.cur.col = Math.min(e, l.length - 1)
}
const joinCmd = (space: boolean): Run => (v, c) => {
  const n = Math.max(2, c.n), left = v.buf.lines.length - v.cur.row
  if (left < 2 || (n > left && n === 2)) throw new Fail('There is no line below to join')
  v.setDot(c, false)
  join(v, v.cur.row, Math.min(n, left), space)
}
const blankLine = (below: boolean): Run => (v, c) => {
  v.setDot(c, false)
  const row = v.cur.row
  v.buf.splice(below ? row + 1 : row, 0, Array(c.n).fill(''), v.cur)
  if (!below) v.cur.row = row + c.n
}
const scroll = (f: (v: Vim, c: Cmd) => void): Run => f
const jump = (dir: 1 | -1): Run => (v, c) => v.jump(dir * c.n)
const unsupported = (what: string): Run => () => { throw notYet(what) }
const gv: Run = (v, c) => {
  const s = v.buf.visual
  if (!s) throw new Fail('Nothing has been selected yet')
  if (v.visual) v.saveVisual(true); else v.visual = { mode: s.mode, start: at(s.start) }
  v.visual = { mode: s.mode, start: at(s.start) }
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
  '<C-w>': d('action', unsupported('Ctrl-W (windows)')), '<C-]>': d('action', unsupported('Jumping to tags')), K: d('action', unsupported('K')),
  '<Nop>': d('action', () => {}),
}))
const NORMAL = new Map<string, Def>(Object.entries({
  i: d('mode', ins(() => {})), '<Insert>': d('mode', ins(() => {})),
  a: d('mode', ins(v => { if (v.line) v.cur.col += charLen(v.line, v.cur.col) })),
  I: d('mode', ins(v => { v.cur.col = indentLen(v.line) })), gI: d('mode', ins(v => { v.cur.col = 0 })),
  A: d('mode', ins(v => { v.cur.col = v.line.length })),
  gi: d('mode', ins(v => { const p = v.buf.marks.get('^'); if (p) { v.cur = { row: Math.min(p.row, v.buf.lines.length - 1), col: p.col }; v.cur.col = Math.min(v.cur.col, v.line.length) } })),
  o: d('mode', open(true)), O: d('mode', open(false)), R: d('mode', ins(() => {}, true)),
  x: d('action', fixed('d', 'l')), '<Del>': d('action', fixed('d', 'l')), X: d('action', fixed('d', 'h')), D: d('action', fixed('d', '$')), C: d('action', fixed('c', '$')),
  s: d('action', fixed('c', 'l')), S: d('action', fixed('c', '_')), Y: d('action', fixed('y', '$')),
  r: d('action', replaceChar), '~': d('action', tilde), J: d('action', joinCmd(true)), gJ: d('action', joinCmd(false)),
  p: d('action', putCmd(1)), P: d('action', putCmd(-1)), gp: d('action', putCmd(1, { end: true })), gP: d('action', putCmd(-1, { end: true })),
  u: d('action', undo('undo')), '<C-r>': d('action', undo('redo')), U: d('action', v => v.undoLine()), '.': d('action', repeat),
  '&': d('action', function* (v) { v.setDot(newDotCmd, false); v.msg(':&&'); yield* exec(v, '&&') }),
  'g&': d('action', function* (v) { yield* exec(v, '%s//~/&') }),
  '<C-a>': d('action', (v, c) => { addNumber(v, c.n); v.setDot(c, false) }), '<C-x>': d('action', (v, c) => { addNumber(v, -c.n); v.setDot(c, false) }),
  v: d('mode', visual('v')), V: d('mode', visual('V')), '<C-v>': d('mode', visual('^V')), gv: d('mode', gv),
  Q: d('action', (v, c) => { const r = v.lastRecorded && v.regs.get(v.lastRecorded); if (!r) throw new Fail('No macro has been recorded yet'); playKeys(v, r, c.n) }),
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
  s: d('operator', (v, c) => visualOp(v, c, 'c')), S: d('operator', upper('c')), R: d('operator', upper('c')), C: d('operator', upper('c', true)),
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
  '*': d('search', (v, c) => { const r = visualRegion(v, c); starText(v, c, regText(regionReg(v, r)), at(r.start), 1) }),
  '#': d('search', (v, c) => { const r = visualRegion(v, c); starText(v, c, regText(regionReg(v, r)), at(r.start), -1) }),
  '<C-a>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), c.n, false)), '<C-x>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), -c.n, false)),
  'g<C-a>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), c.n, true)), 'g<C-x>': d('action', (v, c) => blockNumbers(v, c, visualRegion(v, c), -c.n, true)),
  '@': d('action', function* (v) {
    const k = yield* v.charArg('register')
    if (v.visual!.mode !== 'V') throw notYet('@ on part of a line')
    v.endVisual()
    yield* exec(v, `'<,'>normal @${k}`)
  }),
} satisfies Record<string, Def>))
