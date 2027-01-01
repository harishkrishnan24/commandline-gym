/** Plain-language meaning for what is being typed, shown live under the terminal. */
import type { Machine } from '../sim/machine.ts'
import type { Tok, TokKind } from '../sim/screen.ts'
import type { Skill } from './types.ts'

export interface Part { k: string; kind: TokKind; label: string; sub: string }
const VIM: Record<string, [string, string]> = {
  h: ['left', 'one column'], j: ['down', 'one line'], k: ['up', 'one line'], l: ['right', 'one column'],
  w: ['to next word', 'start of it'], b: ['back a word', 'start of it'], e: ['to word end', 'last letter'], ge: ['back to word end', 'previous word'],
  W: ['to next WORD', 'split by spaces only'], B: ['back a WORD', 'split by spaces only'], E: ['to WORD end', 'split by spaces only'],
  '0': ['line start', 'first column'], '^': ['first text', 'skips the indent'], $: ['line end', 'last character'], g_: ['last text', 'skips trailing spaces'],
  gg: ['first line', 'or the line you count'], G: ['last line', 'or the line you count'], f: ['find', 'next character you type'], F: ['find back', 'previous character you type'],
  t: ['until', 'just before a character'], T: ['until, back', 'just after a character'], ';': ['again', 'repeat the last find'], ',': ['again, back', 'last find, other way'],
  '%': ['matching pair', 'bracket to bracket'], '{': ['block up', 'previous blank line'], '}': ['block down', 'next blank line'], H: ['top of screen', ''], M: ['middle of screen', ''], L: ['bottom of screen', ''],
  '/': ['search', 'forward'], '?': ['search', 'backward'], n: ['next match', 'same direction'], N: ['previous match', 'other direction'], '*': ['this word, next', 'search for it'], '#': ['this word, previous', 'search for it'],
  '<C-d>': ['half screen down', ''], '<C-u>': ['half screen up', ''], '<C-f>': ['screen down', ''], '<C-b>': ['screen up', ''],
  i: ['insert', 'before the cursor'], a: ['append', 'after the cursor'], I: ['insert', 'at the first text'], A: ['append', 'at the line end'], o: ['open a line', 'below'], O: ['open a line', 'above'],
  x: ['delete', 'one character'], X: ['delete', 'character before'], r: ['replace', 'with one character'], R: ['overwrite', 'until Esc'], '~': ['switch case', 'and move on'], J: ['join', 'with the next line'],
  u: ['undo', 'the last change'], '<C-r>': ['redo', 'what you undid'], '.': ['repeat', 'the last change'], p: ['put', 'after the cursor'], P: ['put', 'before the cursor'],
  d: ['delete', 'the verb'], c: ['change', 'the verb'], y: ['yank', 'the verb: copy'], '>': ['indent', 'the verb'], '<': ['unindent', 'the verb'],
  s: ['substitute', 'one character'], S: ['substitute', 'the whole line'], D: ['delete', 'to the line end'], C: ['change', 'to the line end'], Y: ['yank', 'to the line end'],
  v: ['select', 'characters'], V: ['select', 'lines'], '<C-v>': ['select', 'a block'], '<Esc>': ['back to Normal', 'the resting mode'], ZZ: ['save and quit', ''], ZQ: ['quit', 'without saving'], q: ['record', 'a macro'], '@': ['play', 'a macro'], ':': ['command line', 'finish with Enter'],
}
const EX: [RegExp, string, string][] = [
  [/^wq$/, 'save and quit', 'always writes'], [/^x$/, 'save and quit', 'writes only if changed'], [/^w \S/, 'save a copy', 'under this name'], [/^w!?$/, 'save', 'write the file'], [/^q!$/, 'quit', 'throw changes away'], [/^q$/, 'quit', 'only if saved'],
  [/^\d+$/, 'go to line', ''], [/^\$$/, 'go to the last line', ''], [/^%?s\W/, 'substitute', 'replace text'], [/^set /, 'change a setting', ''], [/^e!?( |$)/, 'edit', 'open a file'],
]
const KIND_LABEL: Partial<Record<TokKind, string>> = { count: 'times', char: 'this character', register: 'register', object: 'text object' }
export function explainVim(toks: readonly Tok[]): Part[] {
  return toks.map((t, i) => {
    if (t.kind === 'count') return { ...t, label: `${t.k} times`, sub: /^(G|gg)$/.test(toks[i + 1]?.k ?? '') ? 'here: the line number' : 'the count' }
    if (t.kind === 'ex') { const b = t.k.replace(/^:/, ''), m = EX.find(([r]) => r.test(b)); return { ...t, label: m?.[1] ?? 'command', sub: m?.[2] ?? 'finish with Enter' } }
    if (t.kind === 'search') return { ...t, label: 'search', sub: 'finish with Enter' }
    if (t.kind === 'char') return { ...t, label: KIND_LABEL.char!, sub: '' }
    const m = VIM[t.k]
    return { ...t, label: m?.[0] ?? KIND_LABEL[t.kind] ?? 'command', sub: m?.[1] ?? '' }
  })
}

const OPS: Record<string, [string, string]> = { '|': ['pipe', 'output becomes input'], '>': ['write to', 'replaces the file'], '>>': ['add to', 'end of the file'], '<': ['read from', 'a file'], '&&': ['and then', 'only if it worked'], '||': ['or else', 'only if it failed'], ';': ['then', 'either way'] }
/** Words of a command line with their meaning. Options are explained from the track's own skills, so the wording matches the lessons. */
export function explainShell(line: string, skills: readonly Skill[]): Part[] {
  const words = line.match(/"(?:\\.|[^"])*"?|'[^']*'?|\|\||&&|>>|[|<>;]|(?:\\.|[^\s|<>;&"'\\])+/g) ?? []
  const out: Part[] = []
  let cmd = '', first = true, target = false
  for (const w of words.slice(0, 12)) {
    if (OPS[w]) { out.push({ k: w, kind: 'operator', label: OPS[w][0], sub: OPS[w][1] }); target = /[<>]/.test(w); if (!target) { first = true; cmd = '' } continue }
    if (target) { out.push({ k: w, kind: 'object', label: 'file', sub: '' }); target = false; continue }
    if (first) {
      cmd = w; first = false
      const s = skills.find(x => x.keys === w)
      out.push({ k: w, kind: 'shell', label: s?.name ?? 'command', sub: '' }); continue
    }
    if (/^-/.test(w) && w.length > 1) {
      const s = skills.find(x => x.keys === `${cmd} ${w}`)
      out.push({ k: w, kind: 'action', label: s?.name ?? 'option', sub: s ? '' : `changes how ${cmd} works` }); continue
    }
    out.push({ k: w, kind: 'object', label: /[*?[{]/.test(w) && !/^['"]/.test(w) ? 'pattern' : /^['"]/.test(w) ? 'quoted text' : /\//.test(w) ? 'path' : 'name', sub: /[*?[{]/.test(w) && !/^['"]/.test(w) ? 'the shell fills it in' : '' })
  }
  return out
}
export function explain(m: Machine, last: readonly Tok[], skills: readonly Skill[]): Part[] {
  const v = m.vim
  if (v) return explainVim(v.pending.length ? v.pending : last)
  if (m.front === 'pager') return []
  return explainShell(m.shell.input || m.shell.last?.line || '', skills)
}
