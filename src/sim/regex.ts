/** Translate regex dialects (Vim, grep/sed BRE, ERE) into JavaScript RegExp source. */
const CLASSES: Record<string, string> = {
  d: '[0-9]', D: '[^0-9\\n]', w: '[0-9A-Za-z_]', W: '[^0-9A-Za-z_\\n]', s: '[ \\t]', S: '[^ \\t\\n]',
  a: '[A-Za-z]', A: '[^A-Za-z\\n]', l: '[a-z]', L: '[^a-z\\n]', u: '[A-Z]', U: '[^A-Z\\n]', x: '[0-9A-Fa-f]',
  X: '[^0-9A-Fa-f\\n]', h: '[A-Za-z_]', H: '[^A-Za-z_\\n]', o: '[0-7]', i: '[0-9A-Za-z_]', k: '[0-9A-Za-z_]', f: '[\\w./~+-]', p: '[ -~]',
}
const POSIX: Record<string, string> = {
  alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f',
}
const esc = (c: string) => (/[\\^$.*+?()[\]{}|/]/.test(c) ? '\\' + c : c)

function bracket(p: string, i: number, vim: boolean): [string, number] | null {
  let j = i + 1, out = '[', neg = false
  if (p[j] === '^') { neg = true; out += '^'; j++ }
  let first = true
  for (; j < p.length; j++) {
    const c = p[j]
    if (c === ']' && !first) return [out + (neg ? '\\n' : '') + ']', j + 1]
    first = false
    if (c === '[' && p[j + 1] === ':') {
      const e = p.indexOf(':]', j)
      const cls = e > 0 && POSIX[p.slice(j + 2, e)]
      if (cls) { out += cls; j = e + 1; continue }
    }
    if (c === '\\' && vim && j + 1 < p.length && /[\\\]^ntre-]/.test(p[j + 1])) { out += '\\' + p[++j].replace('e', 'x1b'); continue }
    out += /[\\[\]]/.test(c) ? '\\' + c : c
  }
  return null
}

export function vimRegex(pat: string, o: { ic?: boolean; scs?: boolean } = {}): RegExp {
  let m = 'm' as 'm' | 'v' | 'V' | 'M', out = '', forced: boolean | null = null, atStart = true, ze = false
  /** start index in `out` of the last atom, for lookaround postfix operators */
  let atom = 0
  const stack: number[] = []
  const push = (s: string) => { atom = out.length; out += s; atStart = false }
  const quant = (s: string) => { if (atStart) { push(esc(s[0])); return } out += s }
  let i = 0
  const brace = () => {
    const mm = /^(-?)(\d*)(,?)(\d*)\\?\}/.exec(pat.slice(i))
    if (!mm) throw new Error('E554: Syntax error in {...}')
    i += mm[0].length
    const [, lazy, a, comma, b] = mm
    const q = !a && !b ? '*' : comma ? `{${a || 0},${b}}` : `{${a}}`
    quant(q + (lazy ? '?' : ''))
  }
  while (i < pat.length) {
    let c = pat[i++], e = false
    if (c === '\\' && i < pat.length) { e = true; c = pat[i++] }
    // "special" = this char acts as an operator under the current magic setting
    const sp = (always: boolean) => (m === 'v' ? !e : m === 'm' || m === 'M' ? (always ? !e : e) : e)
    if (e && 'vmVM'.includes(c)) { m = c as typeof m; continue }
    if (e && c === 'c') { forced = true; continue }
    if (e && c === 'C') { forced = false; continue }
    if (e && c === 'z' && (pat[i] === 's' || pat[i] === 'e')) {
      if (pat[i++] === 's') { out = `(?<=${out})`; atom = out.length } else { out += '(?='; ze = true }
      continue
    }
    if (e && c === '_' && pat[i]) { const k = pat[i++]; push(k === 's' ? '\\s' : k === '.' ? '[\\s\\S]' : CLASSES[k] ?? esc(k)); continue }
    if (c === '%' && (m === 'v' ? !e : e) && pat[i] === '(') { i++; stack.push(out.length); out += '(?:'; atStart = true; continue }
    if (c === '(' && sp(false)) { stack.push(out.length); out += '('; atStart = true; continue }
    if (c === ')' && sp(false)) { if (!stack.length) throw new Error('E55: Unmatched \\)'); atom = stack.pop()!; out += ')'; atStart = false; continue }
    if (c === '|' && sp(false)) { out += '|'; atStart = true; continue }
    if (c === '+' && sp(false)) { quant('+'); continue }
    if ((c === '=' || c === '?') && sp(false)) { quant('?'); continue }
    if (c === '{' && sp(false)) { brace(); continue }
    if (c === '<' && sp(false)) { out += '\\b(?=\\w)'; atom = out.length; continue }
    if (c === '>' && sp(false)) { out += '\\b(?<=\\w)'; continue }
    if (c === '@' && sp(false)) {
      const mm = /^(<?[=!]|>)/.exec(pat.slice(i))
      if (mm) { i += mm[0].length; const a = out.slice(atom); out = out.slice(0, atom) + `(?${mm[1] === '>' ? ':' : mm[1]}${a})`; continue }
    }
    if (c === '*' && (m === 'm' || m === 'v' ? !e : e)) { if (atStart) push('\\*'); else out += '*'; continue }
    if (c === '.' && (m === 'm' || m === 'v' ? !e : e)) { push('.'); continue }
    if (c === '[' && (m === 'm' || m === 'v' ? !e : e)) {
      const b = bracket(pat, i - 1, true)
      if (b) { push(b[0]); i = b[1] } else push('\\[')
      continue
    }
    if (c === '^' && !e && (atStart || m === 'v')) { out += '^'; continue }
    if (c === '$' && !e && (i >= pat.length || m === 'v' || /^\\[|)nz]/.test(pat.slice(i)))) { out += '$'; continue }
    if (e) {
      if (c === 'n') { push('\\n'); continue }
      if (c === 't') { push('\\t'); continue }
      if (c === 'r') { push('\\r'); continue }
      if (c === 'e') { push('\\x1b'); continue }
      if (/[1-9]/.test(c)) { push('\\' + c); continue }
      if (CLASSES[c]) { push(CLASSES[c]); continue }
    }
    push(esc(c))
  }
  if (stack.length) throw new Error('E54: Unmatched \\(')
  if (ze) out += ')'
  const ic = forced ?? (!!o.ic && !(o.scs && /[A-Z]/.test(pat.replace(/\\./g, ''))))
  try { return new RegExp(out, 'gm' + (ic ? 'i' : '')) } catch { throw new Error(`E486: Invalid pattern: ${pat}`) }
}

/** grep / sed patterns. ere=false is the basic dialect where ( ) { } + ? | need a backslash. */
export function posixRegex(pat: string, ere: boolean, flags = ''): RegExp {
  let out = '', start = true
  for (let i = 0; i < pat.length; ) {
    const c = pat[i]
    if (c === '[') { const b = bracket(pat, i, false); if (!b) throw new Error('Unmatched [, [^, [:, [., or [='); out += b[0]; i = b[1]; start = false; continue }
    if (c === '\\' && i + 1 < pat.length) {
      const n = pat[i + 1]; i += 2
      if (n === '<') out += '\\b(?=\\w)'
      else if (n === '>') out += '\\b(?<=\\w)'
      else if (/[wWsSbB1-9]/.test(n)) out += '\\' + n
      else if (n === 'n' || n === 't') out += '\\' + n
      else if (!ere && /[(){}+?|]/.test(n)) { out += n; if (n === '(' || n === '|') { start = true; continue } }
      else out += esc(n)
      start = false; continue
    }
    i++
    if (!ere) {
      if (c === '*' && start) out += '\\*'
      else if (c === '^') out += start ? '^' : '\\^'
      else if (c === '$') out += i >= pat.length || pat.startsWith('\\)', i) ? '$' : '\\$'
      else if (/[(){}+?|]/.test(c)) out += '\\' + c
      else out += c === '/' ? '\\/' : c
    } else out += c === '/' ? '\\/' : c
    start = c === '^' && start
  }
  try { return new RegExp(out, flags) } catch { throw new Error('Invalid regular expression') }
}
