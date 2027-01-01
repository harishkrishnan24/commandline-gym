/** A small syntax highlighter: one style name per character. */
import { basename } from '../fs.ts'

type Rule = [RegExp, string]
interface Lang { rules: Rule[]; /** Constructs that can run over several lines: start, end, style. */ blocks?: [RegExp, RegExp, string][] }
const NUM: Rule = [/\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b/y, 'num']
const DQ: Rule = [/"(?:\\.|[^"\\])*"?/y, 'string'], SQ: Rule = [/'(?:\\.|[^'\\])*'?/y, 'string'], FN: Rule = [/[A-Za-z_][\w]*(?=\s*\()/y, 'fn']
const WORD: Rule = [/[A-Za-z_$][\w$]*/y, '']
const kw = (s: string): Rule => [new RegExp(`\\b(?:${s.split(' ').join('|')})\\b`, 'y'), 'kw']
const HASH: Rule = [/#.*/y, 'comment']

const js: Lang = {
  blocks: [[/\/\*/y, /\*\//g, 'comment'], [/`/y, /(?<!\\)`/g, 'string']],
  rules: [[/\/\/.*/y, 'comment'], DQ, SQ, kw('as async await break case catch class const continue default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of private public readonly return static super switch this throw true try type typeof undefined var void while yield'), NUM, [/[A-Za-z_$][\w$]*(?=\s*:)/y, 'key'], FN, WORD],
}
const conf: Lang = { rules: [[/[#;].*/y, 'comment'], [/^\s*\[.*?\]+/y, 'kw'], [/^\s*[\w.\-"]+(?=\s*=)/y, 'key'], [/^\s*[\w.-]+(?=\s)/y, 'key'], DQ, SQ, [/\b(?:true|false|yes|no|on|off)\b/y, 'kw'], NUM, WORD] }
const LANGS: Record<string, Lang> = {
  javascript: js, typescript: js,
  lua: { blocks: [[/--\[\[/y, /\]\]/g, 'comment'], [/\[\[/y, /\]\]/g, 'string']], rules: [[/--.*/y, 'comment'], DQ, SQ, kw('and break do else elseif end false for function goto if in local nil not or repeat return then true until while'), NUM, [/[A-Za-z_]\w*(?=\s*=(?!=))/y, 'key'], FN, WORD] },
  python: { blocks: [[/"""/y, /"""/g, 'string'], [/'''/y, /'''/g, 'string']], rules: [HASH, [/[rbfu]{0,2}"(?:\\.|[^"\\])*"?/iy, 'string'], [/[rbfu]{0,2}'(?:\\.|[^'\\])*'?/iy, 'string'], [/@[\w.]+/y, 'fn'], kw('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield'), NUM, FN, WORD] },
  sh: { rules: [[/(?<![^\s;(])#.*/y, 'comment'], DQ, [/'[^']*'?/y, 'string'], [/\$(?:\{[^}]*\}|\w+|[#?@*$!-])/y, 'key'], kw('case do done elif else esac export fi for function if in local return then while until source'), [/[A-Za-z_]\w*(?==)/y, 'key'], [/\b(?:echo|cd|exit|read|set|shift|test|printf|trap|alias)\b/y, 'fn'], NUM, [/[A-Za-z_][\w-]*/y, '']] },
  conf, dosini: conf, toml: conf,
  yaml: { rules: [[/(?<![^\s])#.*/y, 'comment'], [/[\w./$-]+(?=\s*:(?:\s|$))/y, 'key'], DQ, SQ, [/\b(?:true|false|null|yes|no|on|off)\b/y, 'kw'], [/^---$|^\s*-(?=\s)/y, 'kw'], NUM, [/[^\s:#"']+/y, '']] },
  json: { rules: [[/"(?:\\.|[^"\\])*"(?=\s*:)/y, 'key'], DQ, [/\b(?:true|false|null)\b/y, 'kw'], NUM] },
  markdown: { blocks: [[/^```.*/y, /^```\s*$/gm, 'string']], rules: [[/^#{1,6} .*/y, 'kw'], [/^\s*(?:[-*+]|\d+\.)(?=\s)/y, 'key'], [/^>.*/y, 'comment'], [/`[^`]+`/y, 'string'], [/\*\*[^*]+\*\*/y, 'bold'], [/\[[^\]]*\]\([^)]*\)/y, 'link'], [/[^\s`*[]+/y, '']] },
}
const EXT: Record<string, string> = {
  lua: 'lua', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', sh: 'sh', bash: 'sh', zsh: 'sh', conf: 'conf', cfg: 'conf',
  ini: 'dosini', toml: 'toml', yaml: 'yaml', yml: 'yaml', json: 'json', md: 'markdown', html: 'html', htm: 'html', css: 'css', c: 'c', h: 'c', go: 'go', rs: 'rust', java: 'java', sql: 'sql', vim: 'vim',
}
export function filetype(path: string, first = ''): string {
  const name = path ? basename(path) : ''
  if (/^\.?(bashrc|bash_profile|profile|zshrc|bash_aliases|bash_history)$/.test(name)) return 'sh'
  if (/^(Makefile|makefile)$/.test(name)) return 'make'
  if (/^\.?(gitconfig|editorconfig)$/.test(name)) return 'dosini'
  const ext = /\.([^.]+)$/.exec(name.replace(/^\./, ''))?.[1] ?? ''
  if (EXT[ext]) return EXT[ext]
  if (/^#!.*\b(ba|z|k|da)?sh\b/.test(first)) return 'sh'
  if (/^#!.*python/.test(first)) return 'python'
  return /^(hosts|crontab|fstab|sshd_config|ssh_config)$/.test(name) ? 'conf' : ''
}
const cache = new WeakMap<string[], { ft: string; out: string[][] }>()
export function highlight(ft: string, lines: string[]): string[][] {
  const hit = cache.get(lines)
  if (hit?.ft === ft) return hit.out
  const lang = LANGS[ft], out: string[][] = []
  let open: [RegExp, RegExp, string] | null = null
  for (const l of lines) {
    const row: string[] = Array(l.length).fill('')
    out.push(row)
    if (!lang) continue
    const paint = (a: number, b: number, s: string) => { for (let i = a; i < b; i++) row[i] = s }
    /** Paint up to the end of the open block; returns where to go on. */
    const close = (i: number, from: number): number => {
      open![1].lastIndex = i
      const m = open![1].exec(l), e = m ? m.index + m[0].length : l.length
      paint(from, e, open![2])
      if (m) open = null
      return e
    }
    let i = open ? close(0, 0) : 0
    scan: while (i < l.length) {
      for (const b of lang.blocks ?? []) {
        b[0].lastIndex = i
        const m = b[0].exec(l)
        if (m) { open = b; i = close(i + m[0].length, i); continue scan }
      }
      for (const [re, s] of lang.rules) {
        re.lastIndex = i
        const m = re.exec(l)
        if (m && m[0]) { if (s) paint(i, i + m[0].length, s); i += m[0].length; continue scan }
      }
      i++
    }
  }
  cache.set(lines, { ft, out })
  return out
}
