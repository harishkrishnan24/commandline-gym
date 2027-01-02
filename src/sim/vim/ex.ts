/** Ex commands: everything typed after a colon. */
import { at, firstNonBlank } from './buffer.ts'
import { showCtl, textKeys } from '../keys.ts'
import { openFile, readFile, shortName, writeFile } from './files.ts'
import { advance } from './motions.ts'
import { applyOp, join, shiftLine } from './operators.ts'
import { setOption } from './options.ts'
import { needReg, put } from './put.ts'
import { checkRange, parseRange, type Range } from './range.ts'
import { regText } from './registers.ts'
import { compile, allMatches, splitPat } from './search.ts'
import { noPattern, substitute } from './substitute.ts'
import { Fail, MAX, notYet, type Cmd, type Gen, type Region } from './types.ts'
import type { Vim } from './vim.ts'

interface Ex { name: string; bang: boolean; arg: string; r: Range }
type Run = (v: Vim, x: Ex) => void | string | Gen<string | void>
interface Def { name: string; min: number; run: Run; /** What may come before and after the name. */ range?: boolean; zero?: boolean; /** Takes the rest of the line, bars included. */ raw?: boolean; bang?: boolean; noArg?: boolean }

const bare = (over: Partial<Cmd> = {}): Cmd => ({ reg: '', count: 0, n: 1, op: '', incl: false, line: true, one: false, noAdj: false, start: null, force: '', vis: '', want: true, old: 0, arg: '', what: '', ...over })
const region = (from: number, to: number): Region => ({ start: { row: from, col: 0 }, end: { row: to, col: 0 }, incl: true, line: true, block: null, vis: false, force: false, empty: false, endAdj: false, one: false })
const unsaved = (b: { path: string }, v: Vim) => `E162: No write since last change for buffer "${b.path ? shortName(v, b.path) : '[No Name]'}"`

function quit(v: Vim, force: boolean) {
  if (!force) {
    const dirty = v.buf.modified ? v.buf : v.bufs.find(b => b.modified)
    if (dirty) {
      const other = dirty !== v.buf, msg = unsaved(dirty, v)
      if (other) v.switchTo(dirty)
      v.more = [{ text: 'E37: No write since last change', kind: 'err' }, { text: msg, kind: 'err' }]
      throw new Fail('There are unsaved changes: :w keeps them, :q! throws them away', msg)
    }
  }
  v.done = true
}
function saveAll(v: Vim) {
  const here = v.buf, where = at(v.cur)
  let n = 0
  for (const b of v.bufs) if (b.modified) { if (b !== v.buf) v.switchTo(b); writeFile(v); n++ }
  if (v.buf !== here) { v.switchTo(here); v.cur = where }
  return n
}
/** Register and count after :d and :y. */
function regCount(v: Vim, x: Ex): string {
  const m = /^\s*([a-zA-Z"_\-+*](?=\s|$|\d))?\s*(\d+)?\s*$/.exec(x.arg)
  if (!m) { const extra = x.arg.replace(/^[a-zA-Z"_\-+*]?\s+/, ''); throw new Fail(`${extra} does not belong there`, `E488: Trailing characters: ${extra}`) }
  if (m[2]) { x.r.from = x.r.to; x.r.to = Math.min(v.buf.lines.length - 1, x.r.from + Number(m[2]) - 1) }
  return m[1] ?? ''
}
const show = (v: Vim, lines: string[]) => {
  if (v.quiet && v.printed) v.printed.push(...lines)
  else if (lines.length === 1) v.info(lines[0])
  else v.more = lines.map(text => ({ text, kind: '' as const }))
}
const numbered = (v: Vim, from: number, to: number, force = v.o.number) => v.buf.lines.slice(from, to + 1).map((l, i) => (force ? `${String(from + i + 1).padStart(3)} ${l}` : l))
const lineAt = (v: Vim, row: number) => { v.cur.row = Math.max(0, Math.min(row, v.buf.lines.length - 1)); advance(v, v.win.want); v.keepWant = true }
/** Set the marks '[ and '] to whole lines. */
const changedLines = (v: Vim, from: number, to: number) => { v.buf.marks.set('[', { row: from, col: 0 }); v.buf.marks.set(']', { row: to, col: 0 }) }
const target = (v: Vim, x: Ex): number => {
  const t = parseRange(v, x.arg, v.cur.row)
  if (!t.given) throw new Fail(`:${x.name} needs a line to go to`, 'E16: Invalid range')
  if (t.to > v.buf.lines.length - 1 || t.to < -1) throw new Fail('That line is outside the file', 'E16: Invalid range')
  return t.to
}

function* global(v: Vim, x: Ex, invert: boolean): Gen {
  const d = x.arg[0]
  if (!d || /[\w\s]/.test(d)) throw new Fail(':g needs a pattern, like :g/word/d', 'E148: Regular expression missing from global')
  const [pat0, rest] = splitPat(x.arg.slice(1), d), pat = pat0 || v.search?.pat
  if (!pat) throw noPattern(v)
  if (v.quiet) throw new Fail(':g cannot run inside another :g', 'E147: Cannot do :global recursive with a range')
  const re = compile(v, pat), hit = new Set(allMatches(v.buf.lines, re).map(m => m.row)), { from, to } = x.r.given ? x.r : { from: 0, to: v.buf.lines.length - 1 }
  v.search = { pat, dir: 1, off: '', noScs: false }; v.hl = true
  v.addHistory('/', pat)
  // Marks follow their lines while commands add and remove others
  const names: string[] = []
  for (let r = from; r <= to; r++) if (hit.has(r) !== invert) { const k = `g#${r}`; v.buf.marks.set(k, { row: r, col: 0 }); names.push(k) }
  if (!names.length) { v.info(`Pattern ${invert ? 'found in every line' : 'not found'}: ${pat}`); throw new Fail(invert ? `Every line matches ${pat}` : `There is no match for ${pat}`) }
  v.setJump()
  const before = v.buf.lines.length
  const subs = { subs: 0, rows: 0 }
  v.quiet++; v.printed = []; v.globalSubs = subs
  try {
    for (const k of names) {
      const p = v.buf.marks.get(k)
      if (!p) continue
      v.buf.marks.delete(k)
      v.cur = { row: p.row, col: 0 }
      yield* exec(v, rest?.trim() || 'p')
      if (v.done) return
    }
  } finally {
    for (const k of names) v.buf.marks.delete(k)
    v.quiet--
    const out = v.printed
    v.printed = null; v.globalSubs = null
    if (out.length) v.more = [v.typedEx, ...out].map(text => ({ text, kind: '' as const }))
  }
  v.lessLines(before - (v.buf.empty ? 0 : v.buf.lines.length))
  if (subs.subs > 2) v.msg(`${subs.subs} substitutions on ${subs.rows} line${subs.rows === 1 ? '' : 's'}`)
}
const COMMANDS: Def[] = [
  { name: 'write', min: 1, range: true, bang: true, run: (v, x) => {
    const app = x.arg.startsWith('>>'), name = app ? x.arg.slice(2).trim() : x.arg
    if (name.startsWith('!')) throw notYet('Sending text to a shell command')
    writeFile(v, { name, force: x.bang, append: app, ...(x.r.given ? { from: x.r.from, to: x.r.to } : {}) })
  } },
  { name: 'update', min: 2, bang: true, run: (v, x) => { if (v.buf.modified) writeFile(v, { force: x.bang }) } },
  { name: 'saveas', min: 3, bang: true, run: (v, x) => {
    if (!x.arg) throw new Fail(':saveas needs a file name', 'E471: Argument required')
    writeFile(v, { name: x.arg, force: x.bang }); v.buf.path = v.fs.resolve(v.cwd, x.arg); v.buf.saved = v.buf.node; v.buf.exists = true; v.buf.readonly = false
  } },
  { name: 'quit', min: 1, bang: true, noArg: true, run: (v, x) => quit(v, x.bang) },
  { name: 'qall', min: 2, bang: true, noArg: true, run: (v, x) => quit(v, x.bang) },
  { name: 'quitall', min: 5, bang: true, noArg: true, run: (v, x) => quit(v, x.bang) },
  { name: 'wq', min: 2, bang: true, run: (v, x) => { writeFile(v, { name: x.arg, force: x.bang }); quit(v, x.bang) } },
  { name: 'wqall', min: 3, bang: true, noArg: true, run: (v, x) => { saveAll(v); quit(v, x.bang) } },
  { name: 'xall', min: 2, bang: true, noArg: true, run: (v, x) => { saveAll(v); quit(v, x.bang) } },
  { name: 'wall', min: 2, bang: true, noArg: true, run: v => { saveAll(v) } },
  { name: 'xit', min: 1, bang: true, run: (v, x) => { if (v.buf.modified || x.arg) writeFile(v, { name: x.arg, force: x.bang }); quit(v, x.bang) } },
  { name: 'exit', min: 3, bang: true, run: (v, x) => { if (v.buf.modified || x.arg) writeFile(v, { name: x.arg, force: x.bang }); quit(v, x.bang) } },
  { name: 'edit', min: 1, bang: true, run: (v, x) => {
    if (!x.arg) {
      if (!v.buf.path) throw new Fail('This text has no file name yet', 'E32: No file name')
      if (v.buf.modified && !x.bang) throw new Fail('There are unsaved changes: add ! to throw them away', 'E37: No write since last change (add ! to override)')
      return openFile(v, v.buf.path, true)
    }
    if (x.arg === '#') return v.alternate()
    openFile(v, x.arg, x.bang)
  } },
  { name: 'enew', min: 3, bang: true, run: v => { v.switchTo(v.newBuf('')) } },
  { name: 'read', min: 1, range: true, zero: true, run: (v, x) => {
    if (x.arg.startsWith('!')) throw notYet('Reading the output of a shell command')
    if (!x.arg && !v.buf.path) throw new Fail(':r needs a file name', 'E32: No file name')
    readFile(v, (x.r.given ? x.r.to : v.cur.row) + 1, x.arg || v.buf.path)
  } },
  { name: 'buffer', min: 1, bang: true, run: (v, x) => {
    if (x.arg === '#') return v.alternate()
    const b = /^\d+$/.test(x.arg) ? v.bufs.find(y => y.id === Number(x.arg)) : v.bufs.find(y => y.path && shortName(v, y.path).includes(x.arg))
    if (!x.arg) return
    if (!b) throw new Fail(`No open file matches ${x.arg}`, /^\d+$/.test(x.arg) ? `E86: Buffer ${x.arg} does not exist` : `E94: No matching buffer for ${x.arg}`)
    v.switchTo(b)
  } },
  { name: 'bnext', min: 2, bang: true, run: v => { v.switchTo(v.bufs[(v.bufs.indexOf(v.buf) + 1) % v.bufs.length]) } },
  { name: 'bprevious', min: 2, bang: true, run: v => { v.switchTo(v.bufs.at(v.bufs.indexOf(v.buf) - 1)!) } },
  { name: 'ls', min: 2, run: v => buffers(v) }, { name: 'buffers', min: 7, run: v => buffers(v) }, { name: 'files', min: 5, run: v => buffers(v) },
  { name: 'file', min: 1, run: (v, x) => { if (x.arg) { v.buf.path = v.fs.resolve(v.cwd, x.arg); v.buf.exists = false } v.fileInfo() } },

  { name: 'substitute', min: 1, range: true, raw: true, run: (v, x) => substitute(v, x.r.from, x.r.to, x.arg) },
  { name: '&', min: 1, range: true, raw: true, run: (v, x) => substitute(v, x.r.from, x.r.to, x.arg.replace(/^&/, ''), x.arg.startsWith('&')) },
  { name: 'global', min: 1, range: true, raw: true, bang: true, run: (v, x) => global(v, x, x.bang) },
  { name: 'vglobal', min: 1, range: true, raw: true, run: (v, x) => global(v, x, true) },
  { name: 'normal', min: 4, range: true, raw: true, bang: true, run: (v, x) => {
    if (!x.arg) throw new Fail(':normal needs keys to press', 'E471: Argument required')
    const keys = x.arg.split(/(\x1b|\r)/).flatMap(s => (s === '\x1b' ? ['<Esc>'] : s === '\r' ? ['<CR>'] : textKeys(s)))
    if (!x.r.given) return v.normal(keys)
    // Work from the bottom of a fixed list so that added lines do not count
    let n = v.buf.lines.length, off = 0
    for (let r = x.r.from; r <= x.r.to && !v.done; r++) {
      if (r + off > v.buf.lines.length - 1) break
      v.cur = { row: r + off, col: 0 }; v.updateWant(); v.normal(keys)
      off += 0 * (v.buf.lines.length - n); n = v.buf.lines.length
    }
  } },
  { name: 'nohlsearch', min: 3, noArg: true, run: v => { v.hl = false } },
  { name: 'set', min: 2, run: (v, x) => setting(v, x) }, { name: 'setlocal', min: 4, run: (v, x) => setting(v, x) }, { name: 'setglobal', min: 4, run: (v, x) => setting(v, x) },

  { name: 'delete', min: 1, range: true, run: function* (v, x) {
    const reg = regCount(v, x), dot = v.dot, want = v.win.want
    v.setJump()
    v.cur.row = x.r.from
    advance(v, want)
    yield* applyOp(v, bare({ op: 'd', reg }), region(x.r.from, x.r.to))
    v.dot = dot; v.win.want = want; v.cur.col = firstNonBlank(v.line)
  } },
  { name: 'yank', min: 1, range: true, run: function* (v, x) { const reg = regCount(v, x); yield* applyOp(v, bare({ op: 'y', reg }), region(x.r.from, x.r.to))} },
  { name: 'put', min: 2, range: true, zero: true, bang: true, run: (v, x) => {
    const row = x.r.given ? x.r.to : v.cur.row
    v.cur.row = Math.max(0, row)
    v.buf.newStep(v.cur)
    const reg = needReg(v, x.arg)
    v.cur.col = 0
    put(v, bare({ reg: x.arg }), reg, x.bang || row < 0 ? -1 : 1, { line: true })
    v.cur.row = v.buf.marks.get(']')!.row
    v.cur.col = firstNonBlank(v.line)
  } },
  { name: 'move', min: 1, range: true, zero: false, run: (v, x) => {
    const { from, to } = x.r, t = target(v, x), n = to - from + 1
    if (t >= from && t < to) throw new Fail('Lines cannot be moved into themselves', 'E134: Cannot move a range of lines into itself')
    if (t === to || t === from - 1) { lineAt(v, t === to ? to : to); return }
    const cut = v.buf.lines.slice(from, to + 1), cur = at(v.cur)
    if (t > to) { v.buf.splice(t + 1, 0, cut, cur); v.buf.splice(from, n, [], cur); changedLines(v, t - n + 1, t); lineAt(v, t) }
    else { v.buf.splice(from, n, [], cur); v.buf.splice(t + 1, 0, cut, cur); changedLines(v, t + 1, t + n); lineAt(v, t + n) }
    if (n > 2) v.msg(`${n} lines moved`)
  } },
  { name: 'copy', min: 2, range: true, run: (v, x) => copy(v, x) }, { name: 't', min: 1, range: true, run: (v, x) => copy(v, x) },
  { name: 'join', min: 1, range: true, bang: true, run: (v, x) => {
    let { from, to } = x.r
    const n = /^\d+$/.test(x.arg) ? Number(x.arg) : 0
    if (n) { from = to; to = from + n - 1 } else if (from === to) {
      if (x.r.given > 1) return
      if (to >= v.buf.lines.length - 1) return; to++ }
    if (from !== v.cur.row) v.cur = { row: from, col: -1 } // undo goes to the remembered column
    join(v, from, Math.min(to, v.buf.lines.length - 1) - from + 1, !x.bang)
    v.cur.col = firstNonBlank(v.line)
  } },
  { name: '>', min: 1, range: true, run: (v, x) => shift(v, x, 1) }, { name: '<', min: 1, range: true, run: (v, x) => shift(v, x, -1) },
  { name: 'print', min: 1, range: true, run: (v, x) => { const L = numbered(v, x.r.from, x.r.to); lineAt(v, x.r.to); show(v, L) } },
  { name: 'number', min: 2, range: true, run: (v, x) => { const L = numbered(v, x.r.from, x.r.to, true); lineAt(v, x.r.to); show(v, L) } },
  { name: '=', min: 1, range: true, run: (v, x) => { v.msg(String((x.r.given ? x.r.to : v.buf.lines.length - 1) + 1)) } },
  { name: 'sort', min: 3, range: true, bang: true, run: (v, x) => sort(v, x) },
  { name: 'undo', min: 1, run: v => v.undo('undo') }, { name: 'redo', min: 3, run: v => v.undo('redo') },
  { name: 'mark', min: 2, range: true, run: (v, x) => mark(v, x) }, { name: 'k', min: 1, range: true, run: (v, x) => mark(v, x) },
  { name: 'delmarks', min: 4, bang: true, run: (v, x) => { for (const k of [...v.buf.marks.keys()]) if (x.bang ? /[a-z]/.test(k) : x.arg.includes(k)) v.buf.marks.delete(k) } },
  { name: 'marks', min: 5, run: v => show(v, ['mark line  col file/text', ...[...v.buf.marks].filter(([k]) => k.length === 1).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, p]) => ` ${k} ${String(p.row + 1).padStart(6)} ${String(p.col === MAX ? 0 : p.col).padStart(4)} ${v.buf.lines[p.row]?.trim() ?? ''}`)]) },
  { name: 'registers', min: 3, run: (v, x) => registers(v, x) }, { name: 'display', min: 2, run: (v, x) => registers(v, x) },
  { name: 'history', min: 3, run: v => show(v, ['      #  cmd history', ...v.history[':'].map((h, i) => `${i === v.history[':'].length - 1 ? '>' : ' '}${String(i + 1).padStart(6)}  ${h}`)]) },
  { name: 'help', min: 1, bang: true, run: () => { throw new Fail('The help pages are not part of this simulator', 'gym: :help is not part of this simulated machine, in real Neovim it opens the manual') } },
  { name: 'silent', min: 3, raw: true, bang: true, run: function* (v, x) { v.quiet++; try { yield* exec(v, x.arg) } catch (e) { if (!x.bang) throw e } finally { v.quiet-- } } },
]
/** Real commands that are still to come, so that the message can say so. */
const LATER = new Set(('open split sp vsplit vs vsp new vnew tabnew tabe tabedit tabnext tabn tabclose tabc close clo only on cd lcd tcd pwd pw lua luafile luaf source so runtime map nmap vmap imap noremap nnoremap vnoremap '
  + 'inoremap unmap nunmap let unlet echo ec echom if for while function command com autocmd au augroup syntax sy highlight hi colorscheme colo filetype terminal te term make mak grep gr vimgrep vim lgrep copen cope '
  + 'cclose ccl cnext cn cprevious cp cc lopen changes jumps ju undolist undol earlier ea later lat retab ret center ce left le right ri bdelete bd badd bad wincmd winc windo bufdo argdo args ar argument next n previous prev '
  + 'diffthis diffsplit checkhealth che messages mes Man Tutor Explore Ex execute exe call cal startinsert star stopinsert stopi redraw redir digraphs dig fold fo mksession mks source spellgood wshada rshada abbreviate ab iabbrev ia '
  + 'cabbrev ca tag ta tags tjump tj stop st suspend sus sleep sl verbose verb normal doautocmd language lan @ # ! ~ * = lsp packadd pa restart connect detach').split(' '))

function buffers(v: Vim) {
  show(v, v.bufs.map(b => `${String(b.id).padStart(3)} ${b === v.buf ? '%a' : b === v.win.alt ? '#h' : ' h'}${b.readonly ? '=' : ' '}${b.modified ? '+' : ' '} ${`"${b.path ? shortName(v, b.path) : '[No Name]'}"`.padEnd(30)} line ${(b === v.buf ? v.cur.row : b.last.row) + 1}`))
}
function setting(v: Vim, x: Ex) {
  const args = x.arg.split(/\s+/).filter(Boolean), out: string[] = []
  if (!args.length || args[0] === 'all') args.splice(0, 1, ...(['number', 'relativenumber', 'hlsearch', 'incsearch', 'ignorecase', 'smartcase', 'expandtab', 'shiftwidth', 'tabstop', 'wrap', 'list'].map(o => o + '?')))
  for (const a of args) { const r = setOption(v.o, a); if (r) out.push(r) }
  if (args.some(a => /^(no|inv)?(hls|hlsearch)!?$/.test(a))) v.hl = true
  if (out.length) show(v, out); else v.updateWant()
}
function copy(v: Vim, x: Ex) {
  const t = target(v, x), L = v.buf.lines.slice(x.r.from, x.r.to + 1)
  v.buf.splice(t + 1, 0, L, v.cur)
  changedLines(v, t + 1, t + L.length)
  lineAt(v, t + L.length)
  v.moreLines(L.length)
}
function shift(v: Vim, x: Ex, dir: 1 | -1) {
  const extra = /^[<>]*/.exec(x.arg)![0].length, { from, to } = x.r, L = v.buf.lines
  v.setJump()
  v.buf.splice(from, to - from + 1, L.slice(from, to + 1).map(l => (l === '' ? l : shiftLine(v, l, dir, 1 + extra))), v.cur)
  const was = L[to]
  lineAt(v, to)
  if (v.line !== was) { v.cur.col = firstNonBlank(v.line); v.keepWant = false }
  if (to - from > 1) v.msg(`${to - from + 1} lines ${dir === 1 ? '>' : '<'}ed ${1 + extra} time${extra ? 's' : ''}`)
}
function mark(v: Vim, x: Ex) {
  if (!/^[a-zA-Z'`]$/.test(x.arg)) throw new Fail('A mark is one letter', x.arg ? 'E191: Argument must be a letter or forward/backward quote' : 'E471: Argument required')
  v.setMark(x.arg, { row: x.r.to, col: 0 })
}
function registers(v: Vim, x: Ex) {
  const order = '"0123456789abcdefghijklmnopqrstuvwxyz-+.:%#/', want = x.arg.replace(/\s/g, '') || order
  const rows = [...order].filter(k => want.includes(k)).flatMap(k => { const r = v.regs.get(k); return r ? [`  ${r.type === 'V' ? 'l' : r.type === '^V' ? 'b' : 'c'}  "${k}   ${showCtl(regText(r).replace(/\n/g, '^J')).slice(0, 60)}`] : [] })
  show(v, ['Type Name Content', ...rows])
}
function sort(v: Vim, x: Ex) {
  const { from, to } = x.r.given ? x.r : { from: 0, to: v.buf.lines.length - 1 }, pat = /\/(.*)\//.exec(x.arg), flags = x.arg.replace(/\/.*\//, '')
  if (/[^nurixobf\s]/.test(flags)) throw new Fail(`${x.arg} is not an option of :sort`, `E475: Invalid argument: ${flags.trim()}`)
  const re = pat ? compile(v, pat[1] || v.search?.pat || '') : null
  const key = (l: string): string => { if (!re) return l; re.lastIndex = 0; const m = re.exec(l); return m ? (flags.includes('r') ? m[0] : l.slice(m.index + m[0].length)) : flags.includes('r') ? '' : l }
  const num = (l: string) => { const m = /-?\d+/.exec(key(l)); return m ? Number(m[0]) : -Infinity }
  const low = (l: string) => (flags.includes('i') ? key(l).toLowerCase() : key(l))
  const cmp = (a: string, b: string) => (flags.includes('n') ? (num(a) < num(b) ? -1 : num(a) > num(b) ? 1 : 0) : low(a) < low(b) ? -1 : low(a) > low(b) ? 1 : 0)
  if (from === to) return
  const old = v.buf.lines.slice(from, to + 1)
  let out = old.map((l, i) => ({ l, i })).sort((a, b) => cmp(a.l, b.l) || a.i - b.i).map(y => y.l)
  if (x.bang) out.reverse()
  if (flags.includes('u')) out = out.filter((l, i) => i === 0 || (flags.includes('n') ? cmp(l, out[i - 1]) !== 0 : low(l) !== low(out[i - 1])))
  if (out.some((l, i) => l !== old[i]) || out.length !== old.length) v.buf.splice(from, old.length, out, v.cur)
  v.cur = { row: from, col: 0 }; v.cur.col = firstNonBlank(v.line)
  v.lessLines(old.length - out.length)
}

const lookup = (name: string) => COMMANDS.find(c => c.name.startsWith(name) && name.length >= c.min)
/** Split "a | b": a bar ends most commands, \| is a plain bar. */
function splitBar(s: string): [string, string] {
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { s = s.slice(0, i) + s.slice(i + 1); continue }
    if (s[i] === '|') return [s.slice(0, i), s.slice(i + 1)]
  }
  return [s, '']
}
export function* exec(v: Vim, line: string): Gen {
  let next: string = line
  while (next.trim() && !v.done) {
    const text = next.replace(/^[\s:]+/, '')
    next = ''
    if (text[0] === '"') return
    if (text[0] === '|') { next = text.slice(1); continue }
    const r = parseRange(v, text, v.cur.row)
    const rest = r.rest.trimStart()
    if (!rest || rest[0] === '|' || rest[0] === '"') {
      if (r.given) {
        // Just a line number: go there
        if (r.to < -1) throw new Fail('That line is outside the file', 'E16: Invalid range')
        v.cur.row = Math.max(0, Math.min(v.buf.lines.length - 1, r.to))
        advance(v, v.win.want)
        v.keepWant = true
        if (rest[0] === '|') show(v, numbered(v, v.cur.row, v.cur.row))
      }
      next = rest[0] === '|' ? rest.slice(1) : ''
      continue
    }
    const m = /^(k(?=[a-zA-Z](?:\s|$))|s(?=[^a-zA-Z]|$|[cgiIre]+\b(?!\w))|[a-zA-Z]+|[&<>=@#!~*])(!?)\s*(.*)$/s.exec(rest)
    const unknown = () => new Fail(`There is no command called ${rest.split(/\s/)[0]}`, `E492: Not an editor command: ${text.trimEnd()}`)
    if (!m) throw unknown()
    let [, name, bang, arg] = m
    // d2, norm3 and friends: digits may follow the name directly, handled by the argument parsers
    let def = lookup(name)
    if (!def && /^s[cgiIren]+$/.test(name)) { arg = name.slice(1) + arg; name = 's'; def = lookup('s') }
    if (!def) { if (LATER.has(name) || /^[!]/.test(name)) throw notYet(':' + (name === '!' ? '! (shell commands)' : name)); throw unknown() }
    if (bang && !def.bang) {
      if (def.raw) { arg = bang + arg; bang = '' } else throw new Fail(`:${name} does not take a !`, 'E477: No ! allowed')
    }
    if (!def.raw) [arg, next] = splitBar(arg)
    if (!def.raw) arg = arg.trim()
    if (r.given && !def.range && def.name === 'quit') throw new Fail('There is only one window', 'E16: Invalid range')
    if (r.given && !def.range) throw new Fail(`:${name} does not take a range`, `E481: No range allowed: ${text}`)
    if (def.noArg && arg) throw new Fail(`${arg} does not belong after :${name}`, `E488: Trailing characters: ${arg}`)
    let asked: Vim['message'] = null
    if (r.given > 1 && r.from > r.to) {
      const ask = 'Backwards range given, OK to swap (y/n)?'
      v.cmdl = { type: '', text: ask, pos: 40, prompt: true }
      const k = yield* v.key()
      v.cmdl = null; v.msg(ask + k); asked = v.message
      if (k !== 'y') throw new Fail('The range runs backwards')
      ;[r.from, r.to] = [r.to, r.from]
    }
    if (def.range) checkRange(v, r, def.zero)
    const out = def.run(v, { name, bang: !!bang, arg, r })
    if (out && typeof out === 'object') { const s = yield* out; if (s) next = s }
    if (asked && v.message && v.message !== asked) v.more = [asked, v.message]
  }
}
