/** Tab completion for commands, paths and variables. */
import type { Interp } from './exec.ts'
import { join } from './vfs.ts'
import { DOCS } from './commands/index.ts'

export interface Completion {
  /** Where the word being completed starts in the line. */
  from: number
  /** Text to put in its place, as far as all candidates agree. */
  text: string
  /** What to list on a second Tab. */
  names: string[]
  done: boolean
}
type Quote = '' | "'" | '"'

const SEPARATORS = /[|&;(]/
/** Finds the word under the cursor and whether it is the command itself. */
function scan(line: string) {
  let i = 0, start = 0, text = '', quote: Quote = '', words: string[] = [], inWord = false, redirect = false
  const end = () => { if (inWord) { if (!redirect) words.push(text); redirect = false } text = ''; inWord = false }
  while (i < line.length) {
    const c = line[i]
    if (quote) {
      if (c === quote) quote = ''
      else if (c === '\\' && quote === '"' && /[$`"\\]/.test(line[i + 1] ?? '')) text += line[++i]
      else text += c
    } else if (/\s/.test(c)) end()
    else if (SEPARATORS.test(c)) { end(); words = [] }
    else if (c === '<' || c === '>') { if (/^\d*$/.test(text)) { text = ''; inWord = false } end(); redirect = true }
    else {
      if (!inWord) { inWord = true; start = i }
      if (c === '\\') { if (i + 1 < line.length) text += line[++i] } else if (c === "'" || c === '"') quote = c
      else text += c
    }
    i++
  }
  if (!inWord) start = line.length
  while (words.length && /^[A-Za-z_]\w*=/.test(words[0])) words.shift()
  return { start, text, quote, words, redirect }
}
/** Writes a plain name so the shell reads it back unchanged. */
function escape(s: string, quote: Quote): string {
  if (quote === "'") return s.replaceAll("'", "'\\''")
  if (quote === '"') return s.replace(/["$`\\]/g, '\\$&')
  return s.replace(/[\s'"\\$&()*;<>?[\]`|!{}#=,]/g, c => (/[#=,{}]/.test(c) && c !== '#' ? c : '\\' + c))
}
const common = (xs: string[]) => xs.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i) })
const ONLY_DIRS = new Set(['cd', 'rmdir'])
const TAKES_COMMAND = new Set(['man', 'which', 'type', 'help'])

export function complete(line: string, sh: Interp): Completion | null {
  const w = scan(line), raw = line.slice(w.start)
  // $NAME
  const v = w.quote === "'" ? null : /(?:^|[^\\])\$([A-Za-z_]\w*|)$/.exec(raw)
  if (v) {
    const names = [...sh.vars.keys()].filter(k => k.startsWith(v[1])).sort()
    if (!names.length) return null
    const from = line.length - v[1].length, one = names.length === 1
    return { from, text: one ? names[0] + (w.quote ? '' : ' ') : common(names), names: names.map(n => '$' + n), done: one }
  }
  const command = !w.words.length && !w.redirect
  const pick = (names: string[]): Completion | null => {
    names = [...new Set(names)].filter(n => n.startsWith(w.text)).sort(sh.compare)
    if (!names.length) return null
    const one = names.length === 1
    return { from: w.start, text: one ? names[0] + ' ' : common(names), names, done: one }
  }
  if (command && !w.text.includes('/') && !raw.startsWith('~')) { if (!w.text && !raw) return null; return pick(sh.commandNames()) }
  if (TAKES_COMMAND.has(w.words[0]) && !w.redirect) { const r = pick(w.words[0] === 'man' ? Object.keys(DOCS) : sh.commandNames()); if (r) return r }

  // paths
  const cut = w.text.lastIndexOf('/') + 1, dirText = w.text.slice(0, cut), base = w.text.slice(cut)
  if (raw === '~') return { from: w.start, text: '~/', names: ['~/'], done: true }
  const home = raw.startsWith('~/')
  const dir = sh.vfs.peek(sh.cwd, home ? join(sh.get('HOME') ?? '/', dirText.slice(2)) || '/' : dirText || '.')
  if (!dir || dir.node.type !== 'd' || !sh.vfs.can(dir.node, dir.path, 4)) return null
  const hits: { name: string; dir: boolean }[] = []
  for (const [name, n] of dir.node.kids) {
    if (!name.startsWith(base)) continue
    const isDir = n.type === 'd' || (n.type === 'l' && sh.vfs.isDir('/', join(dir.path, name)))
    if (ONLY_DIRS.has(w.words[0]) && !w.redirect && !isDir) continue
    if (command && !isDir && !sh.vfs.can(n, join(dir.path, name), 1)) continue
    hits.push({ name, dir: isDir })
  }
  if (base.startsWith('.')) for (const d of ['.', '..']) if (d.startsWith(base)) hits.push({ name: d, dir: true })
  if (!hits.length) return null
  hits.sort((a, b) => sh.compare(a.name, b.name))
  const one = hits.length === 1, name = one ? hits[0].name : common(hits.map(h => h.name))
  // Keep what was typed before the last slash, with its own quoting, and rewrite only the last part.
  const open = /^["']/.exec(raw)?.[0] ?? (w.quote || '')
  const lead = open ? open + escape(dirText, open as Quote) : home ? '~/' + escape(dirText.slice(2), '') : escape(dirText, '')
  const q = open as Quote
  const tail = !one ? '' : hits[0].dir ? '/' : (q || '') + ' '
  return { from: w.start, text: lead + escape(name, q) + tail, names: hits.map(h => h.name + (h.dir ? '/' : '')), done: one }
}
