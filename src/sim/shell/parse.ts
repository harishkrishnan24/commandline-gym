/** Shell lexer and parser. Produces a small AST that exec.ts runs. */

export type Part =
  | { t: 'lit'; v: string; q: boolean }
  | { t: 'var'; name: string; q: boolean }
  | { t: 'cmd'; body: List; q: boolean }
export interface Word { parts: Part[]; raw: string }
export interface Redir { fd: number; op: '>' | '>>' | '<' | '<<<' | '>&' | '<&' | '&>' | '&>>'; to: Word }
export interface Assign { name: string; add: boolean; value: Word }
export interface Simple { t: 'simple'; assigns: Assign[]; words: Word[]; redirs: Redir[] }
/** Loops, `if`, groups and functions become new members here; exec.ts switches on `t`. */
export type Command = Simple
export interface Pipeline { bang: boolean; cmds: Command[] }
export interface List { items: { op: ';' | '&&' | '||'; pipe: Pipeline }[] }

/** The line is not finished: a quote is open or it ends in `|`, `&&` or `\`. */
export class Incomplete extends Error {}
export class SyntaxErr extends Error {}
/**
 * Lines that the real program would not print start with "gym: ", so nobody takes them for Linux.
 * Everything else on screen must be what a real Ubuntu machine shows.
 */
export const gym = (msg: string) => `gym: ${msg}`
export const notPart = (what: string, many = false) => gym(`${what} ${many ? 'are' : 'is'} not part of this simulated machine yet`)
/** Valid in bash, but not simulated. */
export class NotYet extends Error {
  constructor(what: string, many = false) { super(notPart(what, many)) }
}

const KEYWORDS: Record<string, string> = {
  if: '"if" conditions', for: '"for" loops', while: '"while" loops', until: '"until" loops', case: '"case" conditions', function: 'functions', select: '"select" menus',
  '[[': '[[ ... ]] tests', '{': '{ ...; } groups', time: 'timings with "time"', coproc: 'coprocesses',
}
const STRAY = new Set(['then', 'else', 'elif', 'fi', 'do', 'done', 'esac', '}'])
const META = /[\s|&;()<>]/
const unexpected = (tok: string) => new SyntaxErr(`syntax error near unexpected token \`${tok}'`)

const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' }
/** One backslash escape as in $'...'. Returns the text and how many characters were used after the backslash. */
export function ansiEscape(s: string, i: number): [string, number] | null {
  const c = s[i]
  if (c !== undefined && ESC[c] !== undefined) return [ESC[c], 1]
  const m = /^(?:x([0-9a-fA-F]{1,2})|u([0-9a-fA-F]{1,4})|U([0-9a-fA-F]{1,8})|([0-7]{1,3}))/.exec(s.slice(i))
  if (!m) return null
  return [String.fromCodePoint(m[4] ? parseInt(m[4], 8) & 255 : parseInt(m[1] ?? m[2] ?? m[3], 16)), m[0].length]
}

export function parse(src: string, aliases: ReadonlyMap<string, string> = new Map()): List {
  return new Parser(src, aliases).program()
}

class Parser {
  private s: string
  private i = 0
  private aliases: ReadonlyMap<string, string>
  /** Aliases being expanded, each with the input length left once its text has been read. */
  private active: { name: string; left: number }[] = []

  constructor(src: string, aliases: ReadonlyMap<string, string>) { this.s = src; this.aliases = aliases }

  program(): List {
    const l = this.list('')
    if (this.i < this.s.length) throw unexpected(this.peekOp() || this.s[this.i])
    return l
  }

  private blank(newlines = false) {
    for (;;) {
      const c = this.s[this.i]
      if (c === ' ' || c === '\t' || (newlines && c === '\n')) this.i++
      else if (c === '\\' && this.s[this.i + 1] === '\n') this.i += 2
      else if (c === '#') { while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++ } else return
    }
  }
  private peekOp(): string {
    const m = /^(?:\d+(?=[<>])|&>>|&>|<<<|<<-?|<&|<>|<\(|>\(|>>|>&|>\||&&|\|\||\|&|;;|\n|[|&;()<>])/.exec(this.s.slice(this.i, this.i + 12))
    return !m ? '' : m[0] === '\n' ? 'newline' : m[0]
  }

  private list(end: '' | ')'): List {
    const items: List['items'] = []
    let op: ';' | '&&' | '||' = ';'
    for (;;) {
      this.blank(true)
      if (this.i >= this.s.length) {
        if (op !== ';' || end) throw new Incomplete()
        return { items }
      }
      if (this.s[this.i] === ')' && end) {
        if (op !== ';') throw unexpected(')')
        return { items }
      }
      items.push({ op, pipe: this.pipeline() })
      this.blank()
      if (this.i >= this.s.length) { op = ';'; continue }
      const o = this.peekOp()
      if (o === '&&' || o === '||') { op = o; this.i += 2 }
      else if (o === ';' || o === 'newline') { op = ';'; this.i++ }
      else if (o === '&') throw new NotYet('background jobs with &', true)
      else if (o === ')' && end) op = ';'
      else throw unexpected(o || this.s[this.i])
    }
  }

  private pipeline(): Pipeline {
    let bang = false
    while (/^!(?=\s|$)/.test(this.s.slice(this.i, this.i + 2))) { bang = !bang; this.i++; this.blank() }
    const cmds: Command[] = [this.command()]
    for (;;) {
      this.blank()
      const o = this.peekOp()
      if (o !== '|' && o !== '|&') return { bang, cmds }
      this.i += o.length
      if (o === '|&') cmds[cmds.length - 1].redirs.push({ fd: 2, op: '>&', to: { raw: '1', parts: [{ t: 'lit', v: '1', q: false }] } })
      this.blank(true)
      if (this.i >= this.s.length) throw new Incomplete()
      cmds.push(this.command())
    }
  }

  private command(): Command {
    const cmd: Simple = { t: 'simple', assigns: [], words: [], redirs: [] }
    let canAlias = true
    for (;;) {
      this.blank()
      if (this.i >= this.s.length) break
      const o = this.peekOp()
      if (/^\d/.test(o)) {
        this.i += o.length
        this.redir(cmd, parseInt(o, 10), this.peekOp())
        continue
      }
      if (o && /^(?:&>|[<>])/.test(o)) { this.redir(cmd, o[0] === '<' ? 0 : 1, o); continue }
      if (o === '(') {
        if (cmd.words.length === 1) throw new NotYet('functions', true)
        if (cmd.words.length || cmd.assigns.length) throw unexpected('(')
        throw new NotYet('( ... ) subshells', true)
      }
      if (o) break
      const at = this.i, w = this.word()
      const plain = w.parts.length === 1 && w.parts[0].t === 'lit' && !w.parts[0].q && w.raw === w.parts[0].v ? w.raw : null
      if (plain !== null && canAlias) {
        const left = this.s.length - at
        this.active = this.active.filter(a => left > a.left)
        const text = this.aliases.get(plain)
        if (text !== undefined && !this.active.some(a => a.name === plain)) {
          this.active.push({ name: plain, left: this.s.length - this.i })
          this.s = this.s.slice(0, at) + text + this.s.slice(this.i)
          this.i = at
          continue
        }
      }
      if (!cmd.words.length) {
        if (plain !== null && !cmd.assigns.length) {
          if (STRAY.has(plain)) throw unexpected(plain)
          if (Object.hasOwn(KEYWORDS, plain)) throw new NotYet(KEYWORDS[plain], true)
        }
        const a = this.assignment(w)
        if (a) { cmd.assigns.push(a); continue }
      }
      cmd.words.push(w)
      // An alias ending in a space lets the next word be an alias too.
      canAlias = canAlias && this.active.some(a => a.left === this.s.length - this.i - 1 && / $/.test(this.aliases.get(a.name) ?? ''))
    }
    if (!cmd.words.length && !cmd.assigns.length && !cmd.redirs.length) throw unexpected(this.peekOp() || 'newline')
    return cmd
  }

  private assignment(w: Word): Assign | null {
    const p = w.parts[0]
    if (!p || p.t !== 'lit' || p.q) return null
    const m = /^([A-Za-z_]\w*)(\+?)=/.exec(p.v)
    if (!m) return null
    if (this.s[this.i] === '(' && w.raw.endsWith('=')) throw new NotYet('arrays', true)
    const parts = [{ ...p, v: p.v.slice(m[0].length) }, ...w.parts.slice(1)].filter(x => x.t !== 'lit' || x.q || x.v)
    return { name: m[1], add: !!m[2], value: { raw: w.raw.slice(m[0].length), parts } }
  }

  private redir(cmd: Simple, fd: number, o: string) {
    if (o === '<<' || o === '<<-') throw new NotYet('here-documents (<<)', true)
    if (o === '<(' || o === '>(') throw new NotYet('process substitution')
    if (o === '<>') throw new NotYet('the <> redirection')
    this.i += o.length
    this.blank()
    if (this.i >= this.s.length) throw unexpected('newline')
    const bad = this.peekOp()
    if (bad && !/^\d/.test(bad)) throw unexpected(bad)
    const to = this.word()
    const op = o === '>|' ? '>' : (o as Redir['op'])
    // `>& file` is an old way to write `&> file`
    if (op === '>&' && !/^(\d+|-)$/.test(to.raw)) cmd.redirs.push({ fd: 1, op: '&>', to })
    else cmd.redirs.push({ fd, op, to })
  }

  private word(): Word {
    const from = this.i, parts: Part[] = []
    const lit = (v: string, q: boolean) => {
      const p = parts[parts.length - 1]
      if (p?.t === 'lit' && p.q === q && (!q || v)) p.v += v
      else parts.push({ t: 'lit', v, q })
    }
    while (this.i < this.s.length) {
      const c = this.s[this.i]
      if (META.test(c)) break
      if (c === '\\') {
        if (this.i + 1 >= this.s.length) throw new Incomplete()
        if (this.s[this.i + 1] !== '\n') lit(this.s[this.i + 1], true)
        this.i += 2
      } else if (c === "'") {
        const e = this.s.indexOf("'", this.i + 1)
        if (e < 0) throw new Incomplete()
        lit(this.s.slice(this.i + 1, e), true)
        this.i = e + 1
      } else if (c === '"') { this.i++; this.dquote(parts, lit) }
      else if (c === '$' && this.s[this.i + 1] === "'") { this.i += 2; lit(this.ansi(), true) }
      else if (c === '$' && this.s[this.i + 1] === '"') this.i++
      else if (c === '$' || c === '`') this.dollar(parts, lit, false)
      else { lit(c, false); this.i++ }
    }
    return { parts, raw: this.s.slice(from, this.i) }
  }

  private dquote(parts: Part[], lit: (v: string, q: boolean) => void) {
    lit('', true)
    for (;;) {
      const c = this.s[this.i]
      if (c === undefined) throw new Incomplete()
      if (c === '"') { this.i++; return }
      if (c === '\\') {
        const n = this.s[this.i + 1]
        if (n === undefined) throw new Incomplete()
        if (n !== '\n') lit(/[$`"\\]/.test(n) ? n : '\\' + n, true)
        this.i += 2
      } else if (c === '$' || c === '`') this.dollar(parts, lit, true)
      else { lit(c, true); this.i++ }
    }
  }

  private ansi(): string {
    let out = ''
    for (;;) {
      const c = this.s[this.i++]
      if (c === undefined) throw new Incomplete()
      if (c === "'") return out
      const e = c === '\\' ? ansiEscape(this.s, this.i) : null
      if (e) { out += e[0]; this.i += e[1] } else out += c
    }
  }

  private dollar(parts: Part[], lit: (v: string, q: boolean) => void, q: boolean) {
    if (this.s[this.i] === '`') {
      let src = '', j = this.i + 1
      for (; this.s[j] !== '`'; j++) {
        if (j >= this.s.length) throw new Incomplete()
        if (this.s[j] === '\\' && /[$`\\]/.test(this.s[j + 1] ?? '')) j++
        src += this.s[j]
      }
      this.i = j + 1
      parts.push({ t: 'cmd', body: parse(src, this.aliases), q })
      return
    }
    const rest = this.s.slice(this.i)
    if (rest.startsWith('$((')) throw new NotYet('arithmetic with $(( ))')
    if (rest.startsWith('$(')) {
      this.i += 2
      const keep = this.active
      const body = this.list(')')
      this.active = keep
      this.i++
      parts.push({ t: 'cmd', body, q })
      return
    }
    if (rest.startsWith('${')) {
      const m = /^\$\{([A-Za-z_]\w*|\d+|[?$#@*!-])\}/.exec(rest)
      if (!m) {
        const e = rest.indexOf('}')
        if (e < 0) throw new Incomplete()
        if (/^\$\{[#!]?[\w@*]+([:#%/^,@[].*)?\}/.test(rest)) throw new NotYet(rest.slice(0, e + 1))
        throw new SyntaxErr(`${rest.slice(0, e + 1)}: bad substitution`)
      }
      parts.push({ t: 'var', name: m[1], q })
      this.i += m[0].length
      return
    }
    const m = /^\$([A-Za-z_]\w*|[?$#@*!0-9-])/.exec(rest)
    if (m) { parts.push({ t: 'var', name: m[1], q }); this.i += m[0].length } else { lit('$', q); this.i++ }
  }
}
