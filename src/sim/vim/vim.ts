/**
 * Neovim, simulated. This class holds the state; the commands live next door:
 * normal.ts reads commands, motions.ts / objects.ts say where, operators.ts and put.ts change text,
 * insert.ts, cmdline.ts and ex.ts are the other modes, render.ts draws.
 */
import type { VimApi, VimMode, VimOptions } from '../api.ts'
import { Fs } from '../fs.ts'
import { normKey, showCtl } from '../keys.ts'
import type { Cursor, Emit, Ev, Screen, Tok, TokKind } from '../screen.ts'
import { at, Buf, eq, lt, type Pos } from './buffer.ts'
import type { CmdLine } from './cmdline.ts'
import { defaults, type Options } from './options.ts'
import { command } from './normal.ts'
import { advance, wantCol } from './motions.ts'
import { clamp } from './operators.ts'
import { Registers } from './registers.ts'
import { draw } from './render.ts'
import { halfPage, fixView, page, scrollBy, viewTo } from './scroll.ts'
import { showOffset, type Match, type Search } from './search.ts'
import { Fail, MAX, MAXKEYS, notYet, TooLong, type Cmd, type Dot, type Gen, type VisMode } from './types.ts'
import { Win } from './window.ts'
import { openFile, shortName } from './files.ts'

export class Vim implements VimApi {
  readonly fs: Fs
  readonly cwd: string
  readonly o: Options
  done = false
  win: Win
  bufs: Buf[] = []
  regs: Registers

  // ---- Modes
  /** '' outside Insert and Replace mode. */
  ins: '' | 'i' | 'R' = ''
  /** Set while Ctrl-O runs one Normal command from Insert mode. */
  ctrlO: '' | 'i' | 'R' = ''
  visual: { mode: VisMode; start: Pos } | null = null
  cmdl: CmdLine | null = null
  /** Size of the last Visual area that was operated on. */
  visSize: { mode: VisMode; lines: number; cols: number } | null = null

  // ---- Memory of earlier commands
  dot: Dot | null = null
  find: { ch: string; dir: 1 | -1; till: boolean } | null = null
  search: Search | null = null
  /** The count shown after the last search, such as [2/5]. */
  counted: { lines: string[]; pat: string; pos: Pos; i: number } | null = null
  /** Highlight matches; :noh switches it off until the next search. */
  hl = false
  lastSub: { pat: string; rep: string; flags: string } | null = null
  lastEx = ''
  lastText = ''
  lastMacro = ''
  lastRecorded = ''
  recording: { reg: string; keys: string[] } | null = null
  history: Record<':' | '/', string[]> = { ':': [], '/': [] }
  globalMarks = new Map<string, { buf: Buf; pos: Pos }>()

  // ---- Messages
  message: { text: string; kind: '' | 'err' | 'warn' } | null = null
  /** Output that needs more than the bottom line; any key puts it away. */
  more: { text: string; kind: '' | 'err' | 'warn' }[] | null = null
  /** :g and :normal collect their messages instead of showing each one. */
  quiet = 0
  printed: string[] | null = null
  globalSubs: { subs: number; rows: number } | null = null
  /** Match shown while a search or a confirmed :s is being typed. */
  shown: Match | null = null
  /** What the bottom line said when the current command started. */
  before: Vim['message'] = null
  /** The command line that is being carried out. */
  typedEx = ''
  /** Insert mode waits for the rest of Ctrl-V or Ctrl-R: the mark shown at the cursor and the keys so far. */
  waiting: { mark: string; keys: string } | null = null
  /** What c said before typing started, such as "3 fewer lines"; it comes back after Esc. */
  told: Vim['message'] = null
  /** The command moved by lines and keeps the remembered column. */
  keepWant = false

  // ---- Keys
  /** Keys waiting to be read: macros, dot and counts on inserts. */
  queue: string[] = []
  /** How much the last typed key has set going: keys from macros, repeats. */
  #steps = 0
  #since = 0
  /** Keys of the current command, without count and register. */
  rec: string[] = []
  toks: Tok[] = []
  #idle = true
  #typed = false
  #open = false
  #redoing = false
  #nested = 0
  #gen: Gen
  #emit: Emit
  #mode: VimMode = 'n'
  #nextBuf = 1
  crash: unknown = null

  constructor(opt: VimOptions) {
    this.fs = opt.fs; this.cwd = opt.cwd
    this.#emit = opt.emit ?? (() => {})
    this.o = defaults(opt.indent)
    this.regs = new Registers(k => {
      if (k === '/') return this.search?.pat ?? ''
      if (k === ':') return this.lastEx
      if (k === '.') return this.lastText
      if (k === '%') return this.buf.path ? shortName(this, this.buf.path) : ''
      if (k === '#') return this.win.alt?.path ? shortName(this, this.win.alt.path) : ''
      return undefined
    })
    this.win = new Win(this.newBuf(''))
    if (opt.path) openFile(this, opt.path)
    this.#gen = this.#main()
    this.#gen.next()
  }
  *#main(): Gen { while (!this.done) yield* command(this) }

  // ---- What the game sees
  get title() { return 'nvim' + (this.buf.path ? ' ' + shortName(this, this.buf.path) : '') }
  get buf() { return this.win.buf }
  get cur() { return this.win.cur }
  set cur(p: Pos) { this.win.cur = p }
  get line() { return this.buf.lines[this.cur.row] }
  get ch() { return this.line[this.cur.col] ?? '' }
  get lines() { return this.buf.lines }
  get cursor() { return at(this.cur) }
  get path() { return this.buf.path }
  get modified() { return this.buf.modified }
  /** False while :s with the c flag is still busy on the first line it changes. */
  showModified = true
  get mode(): VimMode { return this.cmdl ? 'c' : this.ins || (this.visual?.mode ?? 'n') }
  get busy() { return !this.#idle || this.mode !== 'n' || this.ctrlO !== '' }
  get pending(): Tok[] {
    const c = this.cmdl
    return c && !c.prompt ? [...this.toks.slice(0, -1), { k: c.type + c.text, kind: c.type === ':' ? 'ex' : 'search' }] : this.ins ? [] : [...this.toks]
  }
  /** Put the cursor somewhere, as a lesson does before it starts. */
  place(row: number, col: number) {
    this.cur = { row: Math.max(0, Math.min(row, this.buf.lines.length - 1)), col: 0 }
    this.cur.col = Math.max(0, Math.min(col, this.line.length - 1))
    this.updateWant(); this.fixView()
  }
  feed(key: string) {
    if (this.done) return
    if (key.length > 1) { const k = /^<(.+)>$/s.exec(key); if (k) key = normKey(k[1]) || key }
    if (this.more) {
      if (/^([kgbu]|<Up>|<PageUp>|<C-u>|<C-b>)$/.test(key)) return // these scroll back through the messages
      this.more = this.message = null
      if (key === '<CR>' || key === ' ' || key === '<Esc>' || key === '<C-c>') return
    }
    this.recording?.keys.push(key)
    this.#steps = 0; this.#since = performance.now()
    if (this.ins) this.message = null // it was hiding "-- INSERT --"
    try { this.#gen.next(key) } catch (e) {
      // It never ended, or it hit a bug in the simulator: drop the command, keep the text, and say so.
      const long = e instanceof TooLong
      if (!long) this.crash = e
      this.waiting = null; this.ins = this.ctrlO = ''; this.visual = this.cmdl = null; this.queue = []; this.toks = []; this.#redoing = false; this.#nested = 0; this.quiet = 0; this.printed = null
      this.failed(long ? new Fail('This went on for too long, so it was stopped. A macro that plays itself ends when one of its commands fails', 'gym: stopped, because it would not end')
        : new Fail('', `gym: the simulator tripped over that command (${(e as Error).message})`))
      if (!this.buf.lines[this.cur.row]) this.cur = { row: Math.min(this.cur.row, this.buf.lines.length - 1), col: 0 }
      clamp(this)
      this.#gen = this.#main(); this.#gen.next()
    }
    const m = this.mode
    if (m !== this.#mode) { this.#mode = m; this.emit({ t: 'mode', mode: m }) }
  }
  render(cols: number, rows: number): Screen { return draw(this, cols, rows) }
  emit(e: Ev) { this.#emit(e) }

  /** Called by everything that may repeat without end. */
  tick() {
    if (++this.#steps > MAXKEYS || (this.#steps % 50 === 0 && performance.now() > this.#since + 2000)) throw new TooLong()
  }
  // ---- Reading keys
  *key(): Gen<string> {
    if (this.queue.length) this.tick()
    const k = this.queue.length ? this.queue.shift()! : yield
    this.rec.push(k)
    return k
  }
  /** One character that belongs to a command: f{char}, m{letter}, r{char}. */
  *charArg(kind: TokKind = 'char', newline = false): Gen<string> {
    let k = yield* this.key()
    if (k === '<C-v>') k = yield* this.key()
    if (k === '<C-k>') { yield* this.key(); yield* this.key(); throw notYet('Typing digraphs with Ctrl-K') }
    if (k === '<Esc>' || k === '<C-c>') throw new Fail('')
    if (k === '<Tab>') k = '\t'
    if (k === '<CR>' && newline) k = '\n'
    if (k.startsWith('<') && k.length > 1) throw new Fail('That key is not a character')
    this.tok(k === '\n' ? '<CR>' : k === '\t' ? '<Tab>' : k, kind)
    return k
  }
  tok(k: string, kind: TokKind) { this.toks.push({ k, kind }) }
  retok(k: string, kind: TokKind) { this.toks.splice(-1, 1, { k, kind }) }
  countTok(k: string) { const t = this.toks.at(-1); if (t?.kind === 'count') this.retok(t.k + k, 'count'); else this.tok(k, 'count') }
  beginCommand() {
    this.toks = []
    this.waiting = null
    this.rec = [] // the old list may be what dot repeats
    this.#typed = !this.queue.length && !this.#redoing && !this.#nested
    this.#open = true
    if (this.#typed) { this.buf.sync(); this.#idle = !this.ctrlO }
  }
  started() { this.#idle = false }
  /** Report a finished command once; inserts report as soon as typing starts. */
  endCommand(ok = true) {
    if (this.#open && this.#typed) { const toks = this.toks; this.toks = []; if (toks.length) this.emit({ t: 'command', toks, ok }) }
    this.#open = false
  }
  failed(e: Fail) {
    if (e.msg) this.error(e.msg)
    if (e.why) this.emit({ t: 'fail', why: e.why })
    if (!this.ins) { if (e.why) this.endCommand(false); this.toks = []; this.#open = false }
  }
  /** Run something as part of the current command. */
  *redo(f: () => Gen): Gen {
    const { toks, rec } = this, typed = this.#typed, was = this.#redoing
    this.#redoing = true
    yield* f()
    this.#redoing = was
    this.toks = toks; this.rec = rec; this.#typed = typed; this.#open = true
  }
  /** :normal. Keys that leave a command unfinished are followed by Esc. */
  normal(keys: string[]) {
    const { queue, toks, rec } = this, typed = this.#typed
    this.queue = [...keys]; this.#nested++
    while (this.queue.length && !this.done) {
      const g = command(this)
      for (let r = g.next('<Esc>'), i = 0; !r.done && i < 100; i++) r = g.next('<Esc>')
    }
    if (this.visual) this.endVisual()
    this.queue = queue; this.toks = toks; this.rec = rec; this.#nested--; this.#typed = typed; this.#open = true
  }
  setDot(c: Pick<Cmd, 'reg' | 'count'>, vis: boolean) { if (!this.#redoing) this.dot = { reg: c.reg, count: c.count, keys: this.rec, vis: vis ? this.visSize : null } }
  /** Typing after moving the cursor in Insert mode counts as a new insert. */
  newDot() { this.setDot({ reg: '', count: 0 }, false) }

  // ---- After a command
  updateWant() { this.win.want = wantCol(this) }
  settle() {
    const w = this.win
    if (w.prevPc && w.prevPc.row >= 0 && w.pc && (w.pc.row < 0 || eq(w.pc, w.cur))) w.pc = w.prevPc
    w.prevPc = null
    this.fixView()
  }

  // ---- Messages
  msg(text: string, kind: '' | 'err' | 'warn' = '') { if (!this.quiet) this.message = { text, kind } }
  /** Passing information. While a macro is recorded, "recording @a" comes back over it at once. */
  info(text: string) { if (this.recording) this.clearMsg(); else this.msg(text) }
  error(text: string) { this.message = { text, kind: 'err' } }
  clearMsg() { this.message = null }
  modeMsg() { this.message = null }
  lessLines(n: number) {
    // The line of a search that was part of this command stays
    if (this.message !== this.before && /^[\/?]/.test(this.message?.text ?? '')) return
    if (this.buf.empty && n > 0) this.msg('--No lines in buffer--')
    else if (n > 2) this.msg(`${n} fewer lines`)
    else if (n < -2) this.msg(`${-n} more lines`)
  }
  moreLines(n: number) { this.lessLines(-n) }
  searchMsg(s: Search, dir: 1 | -1, i: number, n: number, wrapped: boolean) {
    const c = dir === 1 ? '/' : '?', off = showOffset(s.off), text = showCtl(c + s.pat + (off ? c + off : '')).replace(/\t/g, '^I')
    if (!i) return this.msg(text)
    const count = `${wrapped ? 'W ' : ''}[${i}/${n > 99 ? '>99' : n}]`
    // Neovim keeps room for the count, and shortens a long pattern in the middle
    const room = this.win.cols - 12, all = text.padEnd(Math.max(room - 1, s.pat.length + off.length + 18) + text.length - 1 - s.pat.length - (off ? 1 + off.length : 0)), a = Math.floor((room - 3) / 2)
    const line = all.length <= room ? all : all.slice(0, a) + '...' + all.slice(all.length - (room - 3 - a))
    this.msg(line.slice(0, line.length - count.length) + count)
  }
  fileInfo() {
    const b = this.buf, n = b.lines.length, name = b.path ? shortName(this, b.path) : '[No Name]'
    const flags = (b.modified ? ' [Modified]' : '') + (!b.exists && b.path ? ' [New]' : '') + (b.readonly ? ' [RO]' : '')
    this.msg(b.empty ? `"${name}"${flags} --No lines in buffer--` : `"${name}"${flags} ${n} line${n === 1 ? '' : 's'} --${Math.floor(((this.cur.row + 1) * 100) / n)}%--`)
  }
  addHistory(k: ':' | '/', s: string) { if (s) this.history[k] = [...this.history[k].filter(x => x !== s), s] }

  // ---- Visual mode
  saveVisual(swap = false, mode = this.visual?.mode ?? 'v') {
    const v = this.visual
    if (!v) return
    const old = this.buf.visual
    this.buf.visual = { mode, start: at(v.start), end: at(this.cur), want: this.win.want }
    if (swap && old) { this.visual = { mode: old.mode, start: at(old.start) } }
  }
  endVisual() { this.saveVisual(); this.visual = null; if (this.message?.kind) this.clearMsg() }

  // ---- Marks and jumps
  setMark(k: string, p: Pos) {
    if (/[A-Z]/.test(k)) this.globalMarks.set(k, { buf: this.buf, pos: at(p) })
    else if (k === '<' || k === '>') { const s = this.buf.visual; if (s) s[k === '<' ? 'start' : 'end'] = at(p) }
    else this.buf.marks.set(k, at(p))
  }
  getMark(k: string): Pos | null {
    if (k === "'" || k === '`') { const p = this.win.pc ?? { row: 0, col: 0 }; return p.row < 0 ? null : p }
    if (k === '<' || k === '>') {
      const s = this.buf.visual
      if (!s) return null
      const [a, b] = lt(s.end, s.start) ? [s.end, s.start] : [s.start, s.end]
      return k === '<' ? (s.mode === 'V' ? { row: a.row, col: 0 } : a) : s.mode === 'V' ? { row: b.row, col: MAX } : b
    }
    if (/[A-Z]/.test(k)) {
      const m = this.globalMarks.get(k)
      if (m && m.buf !== this.buf) this.switchTo(m.buf)
      return m ? at(m.pos) : null
    }
    if (/^[(){}]$/.test(k)) throw notYet(`The mark ${k}`)
    if (!/^[a-z.^[\]"]$/.test(k)) throw new Fail(`${k} is not a mark`, 'E78: Unknown mark')
    return this.buf.marks.get(k) ?? null
  }
  setJump() {
    const w = this.win
    w.prevPc = w.pc ?? { row: 0, col: 0 }
    w.pc = at(w.cur)
    w.jumps.push({ buf: w.buf, pos: at(w.cur) })
    if (w.jumps.length > 100) w.jumps.shift()
    w.jumpAt = w.jumps.length
  }
  jump(n: number) {
    const w = this.win, tidy = () => {
      const end = w.jumpAt >= w.jumps.length
      const keep = w.jumps.filter((j, i) => !w.jumps.some((k, m) => m > i && k.buf === j.buf && k.pos.row === j.pos.row))
      w.jumpAt = end ? keep.length : Math.min(w.jumpAt, keep.length)
      w.jumps = keep
    }
    const none = new Fail(n < 0 ? 'There is no older place to jump back to' : 'There is no newer place to jump to')
    tidy()
    if (!w.jumps.length || w.jumpAt + n < 0 || w.jumpAt + n >= w.jumps.length) throw none
    if (w.jumpAt === w.jumps.length) {
      this.setJump(); tidy()
      w.jumpAt = w.jumps.length - 1
      if (w.jumpAt + n < 0) throw none
    }
    w.jumpAt += n
    const j = w.jumps[w.jumpAt]
    if (j.buf !== this.buf) this.switchTo(j.buf)
    this.cur = { row: Math.min(j.pos.row, this.buf.lines.length - 1), col: j.pos.col }
  }

  // ---- Undo
  undo(dir: 'undo' | 'redo', times = 1) {
    let r: ReturnType<Buf['undo']> = null, d = 0, changed = 0
    for (let i = 0; i < times; i++) {
      if (dir === 'undo' ? this.buf.node.parent : this.buf.node.redo) this.setJump()
      const s = this.buf[dir]()
      if (!s) break
      r = s; d += s.delta; changed += s.changed
    }
    if (!r) {
      this.info(dir === 'undo' ? 'Already at oldest change' : 'Already at newest change')
      this.emit({ t: 'fail', why: dir === 'undo' ? 'There is nothing more to undo' : 'There is nothing more to redo' })
      return
    }
    this.cur = r.pos
    if (r.pos.col < 0) { r.pos.col = 0; advance(this, this.win.want) }
    const s = Math.floor((Date.now() - r.node.time) / 1000)
    const what = d === 1 ? '1 more line' : d > 1 ? `${d} more lines` : d === -1 ? '1 line less' : d < -1 ? `${-d} fewer lines` : `${changed} change${changed === 1 ? '' : 's'}`
    this.msg(`${what}; ${dir === 'undo' ? 'before' : 'after'} #${r.node.seq}  ${s < 100 ? `${s} second${s === 1 ? '' : 's'} ago` : new Date(r.node.time).toTimeString().slice(0, 8)}`)
    this.emit({ t: 'undo' })
  }
  undoLine() {
    const u = this.buf.uline
    if (!u || u.row >= this.buf.lines.length) throw new Fail('There is no changed line to restore')
    const now = { text: this.buf.lines[u.row], col: this.cur.row === u.row ? this.cur.col : u.col }
    this.cur = { row: u.row, col: u.col }
    this.buf.splice(u.row, 1, [u.text], this.cur)
    Object.assign(u, now) // a second U brings the changes back
    this.emit({ t: 'undo' })
  }

  // ---- Buffers
  newBuf(path: string) {
    const b = new Buf(this.#nextBuf++, path)
    b.followers = () => {
      const w = this.win, stay: Pos[] = w.jumps.filter(j => j.buf === b).map(j => j.pos), go: Pos[] = []
      if (w.buf === b) { go.push(w.pc ??= { row: 0, col: 0 }); if (w.prevPc) go.push(w.prevPc) }
      for (const m of this.globalMarks.values()) if (m.buf === b) stay.push(m.pos)
      return { stay, go }
    }
    this.bufs.push(b)
    return b
  }
  switchTo(b: Buf) {
    const w = this.win
    if (b === w.buf) return
    w.buf.last = at(w.cur)
    w.alt = w.buf; w.buf = b; w.cur = at(b.last); w.top = 0; w.left = 0
    this.updateWant(); this.fixView()
  }
  alternate() {
    if (!this.win.alt) throw new Fail('There is no other file to switch to', 'E23: No alternate file')
    this.switchTo(this.win.alt)
  }

  // ---- The window
  fixView() { fixView(this) }
  botRow() { return Math.min(this.buf.lines.length - 1, this.win.bot) }
  halfPage(dir: 1 | -1, c: Cmd) { halfPage(this, dir, c) }
  page(dir: 1 | -1, n: number) { page(this, dir, n) }
  scrollBy(n: number) { scrollBy(this, n) }
  viewTo(where: 't' | 'z' | 'b', c: Cmd, nonBlank: boolean) { viewTo(this, where, c, nonBlank) }
  /** Where a buffer position is drawn, for effects on top of the terminal. */
  screenRow(row: number) { return row - this.win.top }
  screenPos(p: Pos) { return { row: this.screenRow(p.row), col: this.win.gutter + p.col - this.win.left } }
  cursorShape(): Cursor['shape'] { return this.cmdl || this.ins === 'i' ? 'bar' : this.ins === 'R' || (this.toks.length && !this.visual && /^(operator)$/.test(this.toks.at(-1)!.kind)) ? 'under' : 'block' }
}
