/** The interactive shell: prompt, line editor, output on screen, and whatever program runs in front. */
import type { ShellApi, ShellOptions } from '../api.ts'
import type { App, Cell, Screen } from '../screen.ts'
import { complete } from './complete.ts'
import { explain } from './explain.ts'
import { Interp, textSink } from './exec.ts'
import { gym, Incomplete } from './parse.ts'
import { columns, Source, strftime } from './commands/types.ts'
import type { Io, Run, Sink } from './commands/types.ts'
import { LOGOUT } from './commands/builtins.ts'
import { Pager } from './pager.ts'
import { expandHistory, Readline } from './readline.ts'
import { Term, Writer } from './term.ts'

interface Job { run: Run<number>; line: string; out: string; err: string; reported: boolean }

export class Shell implements ShellApi {
  readonly title = 'bash'
  done = false
  last: ShellApi['last'] = null
  fg: App | null = null
  /** The interpreter, for tools and tests. */
  readonly sh: Interp
  private o: ShellOptions
  private term = new Term()
  private rl: Readline
  private job: Job | null = null
  /** Line being typed for a running program (a y/n question, or cat without a file). */
  private reading: { buf: string } | null = null
  /** Earlier lines of a command that is not finished yet. */
  private partial = ''
  private tabs = 0
  private cols = 80
  private rows = 24

  constructor(o: ShellOptions) {
    this.o = o
    this.sh = new Interp(o)
    this.sh.clearScreen = () => { this.term.freshLine(); this.term.clear() }
    this.rl = new Readline(this.sh.history)
  }
  get cwd() { return this.sh.cwd }
  get input() { return this.reading ? this.reading.buf : this.rl.buf }
  get inputCursor() { return this.reading ? this.reading.buf.length : this.rl.cur }
  /** Everything printed so far, without the line being typed. */
  get screenText() { return this.term.text() }

  // ---------- running ----------

  /** Runs a command line as if typed, without showing it or remembering it. */
  launch(line: string) { this.start(line) }
  /** Runs a line without a terminal and returns what it printed. Used to compare with real bash. */
  run(line: string): { code: number; out: string; err: string } {
    const out = textSink(), err = textSink(), sh = this.sh
    const it = sh.subshell(() => sh.source(line, { in: new Source('pipe'), out, err }))
    let r = it.next(null)
    while (!r.done) r = it.next(null)
    return { code: r.value, out: out.text, err: err.text }
  }

  private start(line: string) {
    const job: Job = { run: undefined as unknown as Run<number>, line, out: '', err: '', reported: false }
    const sink = (isErr: boolean): Sink => ({
      tty: true, write: (s, style) => { this.term.write(s, style); job.out += s; if (isErr) job.err += s },
    })
    const io: Io = { in: new Source('tty'), out: sink(false), err: sink(true) }
    this.sh.cols = this.cols; this.sh.rows = this.rows; this.sh.near = null
    job.run = this.sh.source(line, io)
    this.job = job
    this.resume(null)
  }
  private resume(value: string | null) {
    const job = this.job!
    let code: number
    try {
      const r = job.run.next(value)
      if (!r.done) {
        if (r.value.t === 'line') { this.reading = { buf: '' }; return }
        this.fg = r.value.app
        this.report(job, 0, '')
        return
      }
      code = r.value
    } catch (e) {
      // A bug in the simulator should not take the game down with it.
      this.term.freshLine()
      this.term.write(gym(`something went wrong inside the simulator: ${e instanceof Error ? e.message : String(e)}`) + '\n', 'err')
      code = this.sh.status = 1
    }
    this.finish(job, code)
  }
  private finish(job: Job, code: number) {
    this.job = null; this.reading = null
    if (!job.reported) this.report(job, code, job.out)
    else if (job.out || code) { this.last = { line: job.line, code, out: job.out }; if (code) this.fail(job, code) }
  }
  private report(job: Job, code: number, out: string) {
    if (job.reported) return
    job.reported = true
    this.last = { line: job.line, code, out }
    this.o.emit?.({ t: 'run', cmd: job.line, code, out })
    if (code) this.fail(job, code)
  }
  private fail(job: Job, code: number) { this.o.emit?.({ t: 'fail', why: explain(job.line, code, job.err, this.sh.near) }) }

  // ---------- keys ----------

  feed(key: string) {
    if (this.fg) {
      this.fg.feed(key)
      if (this.fg.done) { this.fg = null; this.resume(null) }
      return
    }
    if (key === '<PageUp>' || key === '<PageDown>') { this.term.scroll(key === '<PageUp>' ? 1 : -1); return }
    this.term.toBottom()
    if (this.reading) { this.answer(key); return }
    const tabs = key === '<Tab>' ? this.tabs + 1 : 0
    this.tabs = tabs
    const wasSearch = this.rl.search
    switch (this.rl.feed(key)) {
      case 'enter': this.enter(); break
      case 'interrupt':
        this.echo(wasSearch ? undefined : '^C')
        this.partial = ''; this.sh.status = 130; this.rl.reset()
        break
      case 'eof':
        if (this.partial) { this.echo(); this.term.write('bash: syntax error: unexpected end of file\n'); this.partial = '' } else { this.echo(); this.term.write(LOGOUT + '\n') }
        break
      case 'clear': this.term.freshLine(); this.term.clear(); break
      case 'complete': this.complete(tabs); break
    }
  }
  /** Keys typed while a program reads a line: the simple editing the terminal itself offers. */
  private answer(key: string) {
    const r = this.reading!
    const send = (v: string | null, shown: string) => { this.term.write(shown); this.reading = null; this.resume(v) }
    if (key === '<CR>' || key === '<C-j>') send(r.buf, r.buf + '\n')
    else if (key === '<C-d>') { if (!r.buf) send(null, '') }
    else if (key === '<C-c>') {
      const job = this.job!
      this.term.write(r.buf + '^C\n')
      this.reading = null
      job.run.return(130)
      this.sh.status = 130
      this.finish(job, 130)
    } else if (key === '<BS>' || key === '<C-h>') r.buf = [...r.buf].slice(0, -1).join('')
    else if (key === '<C-u>') r.buf = ''
    else if (key === '<C-w>') r.buf = r.buf.replace(/\S+\s*$/, '')
    else if (key === '<Tab>') r.buf += '\t'
    else if ([...key].length === 1) r.buf += key
  }
  /** Leaves the prompt and the typed line in the scrollback. */
  private echo(extra = '') {
    const l = this.live()
    l.lines.forEach((cells, i) => { if (i) this.term.write('\n'); for (const c of cells) this.term.write(c.c, c.s) })
    this.term.write(extra + '\n')
  }
  private enter() {
    this.rl.search = null
    this.echo()
    let line = this.rl.buf
    this.rl.reset()
    const h = expandHistory(line, this.sh.history)
    if (h && 'error' in h) {
      this.partial = ''; this.sh.status = 1
      const job: Job = { run: undefined as unknown as Run<number>, line, out: h.error + '\n', err: h.error + '\n', reported: false }
      this.term.write(job.out)
      this.finish(job, 1)
      return
    }
    if (h) { line = h.line; this.term.write(line + '\n') }
    const whole = this.partial + line
    try { this.sh.check(whole) } catch (e) {
      if (!(e instanceof Incomplete)) throw e
      this.partial = whole + '\n'
      return
    }
    this.partial = ''
    this.remember(whole)
    if (!whole.trim()) return
    this.start(whole)
  }
  private remember(line: string) {
    // Ubuntu's HISTCONTROL=ignoreboth: skip repeats and lines that start with a space
    const h = this.sh.history
    if (line.trim() && !/^\s/.test(line) && h[h.length - 1] !== line) h.push(line)
    this.rl.reset()
  }
  private complete(tabs: number) {
    const { rl } = this, head = rl.buf.slice(0, rl.cur), c = complete(head, this.sh)
    if (!c) return
    if (c.text !== head.slice(c.from) && (c.done || c.text.length >= head.length - c.from)) { rl.replace(c.from, rl.cur, c.text); if (c.done || tabs < 2) { this.tabs = 0; return } }
    if (c.done || tabs < 2) return
    this.echo()
    const widest = Math.max(...c.names.map(n => n.length))
    for (const r of columns(c.names.map(() => widest), this.cols)) this.term.write(r.map(({ i, pad }) => c.names[i].padEnd(widest + pad)).join('').trimEnd() + '\n')
  }

  // ---------- drawing ----------

  private prompt(): Cell[][] {
    const w = new Writer(), sh = this.sh
    if (this.rl.search) { w.write(`(${this.rl.search.failed ? 'failed ' : ''}reverse-i-search)\`${this.rl.search.query}': `); return w.lines }
    const home = sh.get('HOME') ?? '', short = home && (sh.cwd === home || sh.cwd.startsWith(home + '/')) ? '~' + sh.cwd.slice(home.length) : sh.cwd
    if (this.partial) { w.write(sh.vars.get('PS2')?.v ?? '> '); return w.lines }
    const ps1 = sh.vars.get('PS1')?.v
    if (ps1 === undefined) {
      w.write(`${sh.vfs.fs.user}@gym`, 'user'); w.write(':'); w.write(short, 'path'); w.write('$ ')
      return w.lines
    }
    const now = Date.now()
    const esc: Record<string, string> = {
      u: sh.vfs.fs.user, h: 'gym', H: 'gym', w: short, W: short === '~' ? '~' : sh.cwd.replace(/^.*\/(?=.)/, ''), $: '$', n: '\n', t: strftime('%T', now), A: strftime('%R', now), T: strftime('%I:%M:%S', now),
      '@': strftime('%I:%M %p', now), d: strftime('%a %b %d', now), s: 'bash', j: '0', '!': String(sh.history.length + 1), '#': String(sh.history.length + 1), '[': '', ']': '', e: '\x1b', a: '', '\\': '\\',
    }
    w.write(ps1.replace(/\\(033|x1b|.)|\$(\w+)/gis, (all, e: string | undefined, v: string | undefined) => (v ? sh.get(v) ?? '' : /^(033|x1b)$/i.test(e!) ? '\x1b' : esc[e!] ?? all)))
    return w.lines
  }
  private live(): { lines: Cell[][]; x: number; y: number } {
    const w = new Writer()
    const ask = this.reading
    if (!ask) { w.lines = this.prompt(); w.x = w.lines[w.lines.length - 1].length }
    const buf = ask ? ask.buf : this.rl.buf, cur = ask ? buf.length : this.rl.cur
    w.write(buf.slice(0, cur))
    const x = w.x, y = w.lines.length - 1
    w.write(buf.slice(cur))
    return { lines: w.lines, x, y }
  }
  render(cols: number, rows: number): Screen {
    this.cols = this.sh.cols = cols; this.rows = this.sh.rows = rows
    if (this.fg) return this.fg.render(cols, rows)
    return this.term.render(cols, rows, this.live())
  }
  /** Which full-screen program is in front, if any. */
  get pager(): Pager | null { return this.fg instanceof Pager ? this.fg : null }
}
