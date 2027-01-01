/** The bottom line while typing a command or a search. */
import { at } from './buffer.ts'
import { basename, dirname } from '../fs.ts'
import { exec } from './ex.ts'
import { advance } from './motions.ts'
import { regText } from './registers.ts'
import { compile, doSearch, nextMatch, splitPat, wordUnder } from './search.ts'
import { Fail, notYet, type Cmd, type Gen } from './types.ts'
import type { Vim } from './vim.ts'

export interface CmdLine { type: string; text: string; pos: number; /** A question that one key answers. */ prompt?: boolean }

/** Edit one line. Returns null when it was cancelled. */
export function* readLine(v: Vim, type: ':' | '/' | '?', init = '', changed: (text: string) => void = () => {}): Gen<string | null> {
  const c: CmdLine = v.cmdl = { type, text: init, pos: init.length }
  const hist = v.history[type === ':' ? ':' : '/']
  let at = hist.length, typed = init
  const set = (text: string, pos = text.length) => { c.text = text; c.pos = pos }
  const insert = (s: string) => set(c.text.slice(0, c.pos) + s + c.text.slice(c.pos), c.pos + s.length)
  const cut = (from: number) => set(c.text.slice(0, from) + c.text.slice(c.pos), from)
  v.clearMsg()
  try {
    for (;;) {
      const k = yield* v.key(), before = c.text
      switch (k) {
        case '<CR>': case '<C-j>': return c.text
        case '<Esc>': case '<C-c>': return null
        case '<BS>': case '<C-h>':
          if (!c.text) return null
          if (c.pos) cut(c.pos - 1)
          break
        case '<Del>': if (c.pos < c.text.length) set(c.text.slice(0, c.pos) + c.text.slice(c.pos + 1), c.pos); else if (c.pos) cut(c.pos - 1); break
        case '<C-w>': cut(c.pos - /(?:[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]+|)\s*$/u.exec(c.text.slice(0, c.pos))![0].length); break
        case '<C-u>': cut(0); break
        case '<Left>': c.pos = Math.max(0, c.pos - 1); break
        case '<Right>': c.pos = Math.min(c.text.length, c.pos + 1); break
        case '<C-Left>': c.pos -= /\S*\s*$/.exec(c.text.slice(0, c.pos))![0].length; break
        case '<C-Right>': c.pos += /^\S*\s*/.exec(c.text.slice(c.pos))![0].length; break
        case '<C-b>': case '<Home>': c.pos = 0; break
        case '<C-e>': case '<End>': c.pos = c.text.length; break
        case '<Up>': case '<Down>': case '<C-p>': case '<C-n>': {
          const up = k === '<Up>' || k === '<C-p>', match = k === '<Up>' || k === '<Down>'
          if (at === hist.length) typed = c.text
          let i = at
          do i += up ? -1 : 1; while (i >= 0 && i < hist.length && match && !hist[i].startsWith(typed))
          if (i < 0 || i > hist.length) break
          at = i
          set(hist[i] ?? typed)
          break
        }
        case '<C-r>': {
          const r = yield* v.key()
          try {
            if (r === '<C-w>') insert(wordUnder(v).text)
            else if (r === '<C-a>') insert(/\S*$/.exec(v.line.slice(0, v.cur.col))![0] + /^\S*/.exec(v.line.slice(v.cur.col))![0])
            else if (r === '<C-l>') insert(v.line)
            else { const reg = v.regs.get(r); if (reg) insert(regText(reg).replace(/\n$/, '').replace(/\n/g, '\r')) }
          } catch (e) { if (!(e instanceof Fail)) throw e }
          break
        }
        case '<C-v>': { const n = yield* v.key(); insert(n === '<Tab>' ? '\t' : n === '<CR>' ? '\r' : n === '<Esc>' ? '\x1b' : n); break }
        case '<Tab>': if (type === ':') complete(v, c, insert); break
        default: if (!k.startsWith('<') || k.length === 1) insert(k)
      }
      if (c.text !== before) changed(c.text)
    }
  } finally { v.cmdl = null; v.shown = null }
}
/** Tab: finish a file name as far as it is certain. */
function complete(v: Vim, c: CmdLine, insert: (s: string) => void) {
  const m = /^\W*(?:e|edit|w|write|r|read|sav|saveas|wq|x)!?\s+(\S*)$/.exec(c.text.slice(0, c.pos))
  if (!m) return
  const typed = m[1], dir = typed.includes('/') ? typed.slice(0, typed.lastIndexOf('/') + 1) : '', part = typed.slice(dir.length)
  const names = v.fs.list(v.fs.resolve(v.cwd, dir || '.')).filter(n => n.startsWith(part) && (part || !n.startsWith('.')))
  if (!names.length) return
  let common = names[0]
  for (const n of names) while (!n.startsWith(common)) common = common.slice(0, -1)
  insert(common.slice(part.length) + (names.length === 1 && v.fs.isDir(v.fs.resolve(v.cwd, dir + common)) ? '/' : ''))
}

/** : in Normal and Visual mode */
export function* commandLine(v: Vim, c: Cmd): Gen {
  const init = v.visual ? "'<,'>" : c.count ? (c.count === 1 ? '.' : `.,.+${c.count - 1}`) : ''
  const wasVisual = !!v.visual
  const text = yield* readLine(v, ':', init)
  if (wasVisual) v.endVisual()
  if (text === null) { v.toks = []; v.clearMsg(); return }
  v.retok(':' + text, 'ex')
  v.msg(':' + text)
  if (!text.trim()) { v.clearMsg(); return }
  v.addHistory(':', text)
  c.want = true
  yield* exec(v, text)
  v.lastEx = text
}

/** / and ?, alone or after an operator */
export function* searchLine(v: Vim, c: Cmd, type: '/' | '?'): Gen {
  const from = at(v.cur), { top, left } = v.win, dir = type === '/' ? 1 : -1, hl = v.hl
  const back = () => { v.cur = at(from); v.win.top = top; v.win.left = left; v.hl = hl }
  const text = yield* readLine(v, type, '', t => {
    back(); v.shown = null
    const [pat] = splitPat(t, type)
    if (!v.o.incsearch || !pat) return
    try {
      const m = nextMatch(v, compile(v, pat), from, dir)
      if (m) { v.shown = m.m; v.cur = { row: m.m.row, col: m.m.col }; v.hl = true }
    } catch (e) { if (!(e instanceof Fail)) throw e }
    v.fixView()
  })
  back()
  if (text === null) { v.clearMsg(); throw new Fail('') }
  v.retok(type + text, 'search')
  const [pat, off] = splitPat(text, type)
  if (!pat && !v.search) throw new Fail('Search for something first', 'E35: No previous regular expression')
  v.addHistory('/', text)
  if (off?.includes(';')) throw notYet('Two searches in one line')
  v.search = { pat: pat || v.search!.pat, dir, off: off ?? (pat ? '' : v.search!.off), noScs: pat ? false : v.search!.noScs }
  doSearch(v, c, v.search, 1)
}
void advance; void basename; void dirname
