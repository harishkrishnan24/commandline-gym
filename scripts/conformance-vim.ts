/**
 * Plays the same keys in real Neovim and in the simulator and compares text, cursor, mode, the unnamed
 * register, the first visible line and the whole screen.
 *
 *   node scripts/conformance-vim.ts            all cases
 *   node scripts/conformance-vim.ts dw 'ci('   only cases whose keys or group contain one of these words
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { Fs } from '../src/sim/fs.ts'
import { parseKeys } from '../src/sim/keys.ts'
import { Vim } from '../src/sim/vim/vim.ts'
import { regText } from '../src/sim/vim/registers.ts'
import { cases, type Case } from './conformance-vim-cases.ts'
import { Nvim } from './conformance-vim-nvim.ts'

const COLS = 80, ROWS = 24, WORKERS = 4
const LUA = `
function _G.Reset(text, row, col, opts)
  if vim.fn.reg_recording() ~= '' then vim.cmd('normal! q') end
  vim.cmd('silent! only | silent! enew! | silent! %bwipeout!')
  vim.cmd('set noignorecase nosmartcase hlsearch incsearch sw=2 ts=8 sts=0 et ai number norelativenumber nowrap nolist so=0 scroll=0 commentstring=')
  vim.bo.undolevels = -1
  vim.api.nvim_buf_set_lines(0, 0, -1, false, vim.split(text .. '\\n', '\\n', { plain = true }))
  vim.cmd('silent $delete _') -- also makes Neovim forget the line that U would restore
  vim.bo.undolevels = 1000
  vim.bo.modified = false
  for r in ('abcdefghijklmnopqrstuvwxyz0123456789-"/'):gmatch('.') do vim.fn.setreg(r, {}) end
  vim.cmd('delmarks! | delmarks A-Z0-9 | nohlsearch')
  vim.fn.histdel(':'); vim.fn.histdel('/')
  vim.fn.setcharsearch({ char = '' })
  vim.cmd(opts)
  vim.fn.winrestview({ topline = 1, leftcol = 0, lnum = 1, col = 0, curswant = 0 })
  vim.cmd("normal! m'") -- in a file that was just opened, the previous position is its start
  vim.api.nvim_win_set_cursor(0, { row, 0 })
  vim.api.nvim_win_set_cursor(0, { row, vim.fn.byteidx(vim.fn.getline(row), col) })
  vim.cmd('clearjumps')
  vim.cmd('echo ""')
  vim.cmd('redraw!')
  return ''
end
function _G.State()
  return vim.json.encode({
    lines = vim.api.nvim_buf_get_lines(0, 0, -1, false), row = vim.fn.line('.') - 1, col = vim.fn.charcol('.') - 1,
    reg = vim.fn.getreg('"'), type = vim.fn.getregtype('"'), top = vim.fn.line('w0') - 1,
  })
end
`
interface State { lines: string[]; row: number; col: number; mode: string; reg: string; type: string; top: number; screen: string[]; blocking?: boolean }

const dir = mkdtempSync(join(tmpdir(), 'vimgym-'))
const running = new Set<Nvim>()
process.on('exit', () => { for (const n of running) n.stop(); rmSync(dir, { recursive: true, force: true }) })
process.on('SIGINT', () => process.exit(1))
process.on('SIGTERM', () => process.exit(1))
async function launch(): Promise<Nvim> {
  const n = new Nvim([], dir)
  running.add(n)
  await n.attach(COLS, ROWS)
  await n.lua(LUA)
  return n
}
function quit(n: Nvim) { n.stop(); running.delete(n) }

/** "|" in the text marks the cursor. */
function start(c: Case) {
  if (c.at) return { text: c.text, row: c.at[0], col: c.at[1] }
  const i = c.text.indexOf('|'), before = c.text.slice(0, Math.max(0, i))
  return { text: i < 0 ? c.text : before + c.text.slice(i + 1), row: before.split('\n').length - 1, col: before.length - before.lastIndexOf('\n') - 1 }
}
async function real(n: Nvim, c: Case, pause = 1): Promise<State> {
  const s = start(c)
  for (const k of ['<C-\\>', '<C-n>', '<Esc>']) await n.key(k, 1)
  await n.lua('return Reset(...)', s.text, s.row + 1, s.col, c.set ? 'set ' + c.set : '')
  // One key at a time, as a person types: Neovim skips redraws and drops keys after Ctrl-C when it has more waiting
  for (const k of parseKeys(c.keys)) await n.key(k, pause)
  await sleep(pause)
  const screen = n.screen, { mode, blocking } = await n.call('nvim_get_mode') as { mode: string; blocking: boolean }
  // While Neovim waits for the second key of a command it answers no questions, so only the screen counts
  return { ...(blocking ? null : JSON.parse(await n.lua('return State()') as string)), blocking, mode, screen }
}
function sim(c: Case): State {
  const s = start(c), v = new Vim({ fs: new Fs('guest'), cwd: '/home/guest', indent: 2 })
  v.buf.load(s.text + '\n')
  const cs = /(?:^| )commentstring=(\S+)/.exec((c.set ?? '').replaceAll('\\ ', '\0'))
  if (cs) v.buf.commentstring = cs[1].replaceAll('\0', ' ')
  const set = (c.set ?? '').replace(/commentstring=(\\ |\S)+/, '').trim()
  if (set) { for (const k of parseKeys(`:set ${set}<CR>`)) v.feed(k); v.clearMsg(); v.history[':'] = [] }
  v.render(COLS, ROWS)
  v.place(s.row, s.col)
  for (const k of parseKeys(c.keys)) v.feed(k)
  if (v.crash) throw v.crash
  const r = v.regs.get('"'), mode = { '^V': '\x16' }[v.mode as string] ?? v.mode
  return {
    lines: v.lines, ...v.cursor, mode, reg: r ? regText(r) : '', type: !r ? '' : r.type === '^V' ? '\x16' + r.width : r.type,
    screen: v.render(COLS, ROWS).text().split('\n'), top: v.win.top,
  }
}
/** Things on screen that depend on time. */
const clean = (rows: string[]) => rows.map(r => r.replace(/\d+ seconds? ago/, 'N seconds ago').trimEnd())
function differ(c: Case, a: State, b: State): string[] {
  const out: string[] = [], j = JSON.stringify, mode = (m: string) => (m.startsWith('no') || m === 'r' || m.startsWith('ni') ? 'n' : m.startsWith('c') || m === 'rm' || m === 'r?' ? 'c' : m)
  if (!a.blocking) {
    if (a.lines.join('\n') !== b.lines.join('\n')) out.push(`text   nvim ${j(a.lines)}\n       sim  ${j(b.lines)}`)
    if (a.row !== b.row || a.col !== b.col) out.push(`cursor nvim ${a.row},${a.col}  sim ${b.row},${b.col}`)
    if (mode(a.mode) !== mode(b.mode)) out.push(`mode   nvim ${j(a.mode)}  sim ${j(b.mode)}`)
    if (a.reg !== b.reg || (a.reg && a.type !== b.type)) out.push(`reg    nvim ${j(a.type)} ${j(a.reg)}\n       sim  ${j(b.type)} ${j(b.reg)}`)
    if (a.top !== b.top) out.push(`top    nvim ${a.top}  sim ${b.top}`)
  }
  if (!out.length && (!c.noScreen || a.blocking)) {
    const x = clean(a.screen), y = clean(b.screen), i = x.findIndex((r, n) => r !== (y[n] ?? ''))
    if (i >= 0) out.push(`screen line ${i + 1}\n       nvim ${j(x[i])}\n       sim  ${j(y[i])}`)
  }
  return out
}

const only = process.argv.slice(2)
const list = cases.filter(c => !only.length || only.some(o => c.keys.includes(o) || c.group.includes(o)))
const results: string[][] = []
let next = 0
await Promise.all(Array.from({ length: Math.min(list.length, WORKERS) }, async () => {
  let n = await launch(), clean = true
  const play = async (c: Case, pause?: number) => {
    if (!clean) { quit(n); n = await launch() }
    clean = false
    const a = await real(n, c, pause)
    clean = !a.blocking // what is typed next would still belong to this case
    return differ(c, a, sim(c))
  }
  for (let i = next++; i < list.length; i = next++) {
    const c = list[i]
    try {
      if (c.fresh) clean = false
      results[i] = await play(c)
      // On a busy machine keys can pile up in Neovim, which changes some messages: type slowly before believing it
      if (results[i].length) { clean = false; results[i] = await play(c, 25) }
    } catch (e) { results[i] = [`error  ${(e as Error).stack}`]; clean = false }
  }
}))
let bad = 0
const known: Case[] = []
list.forEach((c, i) => {
  const diff = results[i]
  if (c.differs) {
    known.push(c)
    if (!diff.length) { bad++; console.log(`\n${c.group}: ${c.keys} is listed as a known difference but now matches`) }
  } else if (diff.length) {
    bad++
    console.log(`\n${c.group}: ${JSON.stringify(c.keys)} on ${JSON.stringify(c.text.length > 160 ? c.text.slice(0, 160) + '...' : c.text)}${c.set ? ` (set ${c.set})` : ''}\n  ${diff.join('\n  ')}`)
  }
})
if (known.length) console.log(`\nKnown differences:\n${known.map(c => `  ${c.group}: ${c.keys}  (${c.differs})`).join('\n')}`)
console.log(`\n${list.length - known.length - bad} of ${list.length - known.length} cases match Neovim, ${known.length} known difference${known.length === 1 ? '' : 's'}.`)
process.exit(bad ? 1 : 0)
