/** Bracket matching, after findmatchlimit() in Vim's source. */
import type { Buf, Pos } from './buffer.ts'

/** A line that starts a paragraph: empty, a form feed, or an nroff macro. */
export function startsPara(l: string): boolean {
  if (l === '' || l[0] === '\f') return true
  if (l[0] !== '.') return false
  const m = l.slice(1, 3)
  return 'SHNHH HUnhsh'.match(/../g)!.includes(m) || 'IPLPPPQPP TPHPLIPpLpItpplpipbp'.match(/../g)!.includes(m)
}
const OPEN = '([{<', CLOSE = ')]}>'
/**
 * With `what` empty: the partner of the first bracket at or after `from` on its line (%).
 * With a bracket: the nearest one that is not closed (or opened) yet, seen from `from`.
 * `plain` ignores quotes, which is how text objects and % look for brackets.
 * `ahead` looks forward for the next `what` that is not inside another pair.
 */
export function matchPair(b: Buf, from: Pos, what: string, plain = false, ahead = false): Pos | null {
  let line = b.lines[from.row], row = from.row, col = from.col
  let init: string, goal: string, back: boolean
  let escaped = 0
  const slashes = (l: string, c: number) => { let n = 0; while (c - n - 1 >= 0 && l[c - n - 1] === '\\') n++; return n }
  if (what) {
    goal = what; back = !ahead && OPEN.includes(what)
    init = OPEN.includes(what) ? CLOSE[OPEN.indexOf(what)] : OPEN[CLOSE.indexOf(what)]
  } else {
    if (col >= line.length && col > 0) col--
    while (col < line.length && !'()[]{}'.includes(line[col])) col++
    if (col >= line.length) return null
    init = line[col]; back = CLOSE.includes(init)
    goal = back ? OPEN[CLOSE.indexOf(init)] : CLOSE[OPEN.indexOf(init)]
    escaped = slashes(line, col) & 1
  }
  let count = 0, quotes = -1, startIn: boolean | null = null, inQ = false
  for (;;) {
    if (back) {
      if (col === 0) {
        if (row === 0) return null
        line = b.lines[--row]; col = line.length; quotes = -1
      } else col--
    } else if (col >= line.length) {
      if (row === b.lines.length - 1) return null
      line = b.lines[++row]; col = 0; quotes = -1
    } else col++
    if (plain) quotes = 0
    else if (quotes === -1) {
      // Count quotes on the line, skipping \" and '"'. An uneven number means they cannot be trusted.
      let atStart = -1, i = 0
      for (; i < line.length; i++) {
        if (i === col + (back ? 1 : 0)) atStart = quotes & 1
        if (line[i] === '"' && (i === 0 || line[i - 1] !== "'" || line[i + 1] !== "'")) quotes++
        if (line[i] === '\\' && i + 1 < line.length) i++
      }
      quotes &= 1
      if (!quotes) {
        inQ = false
        if (line.endsWith('\\')) { quotes = 1; if (startIn === null) { inQ = true; startIn = true } else if (back) inQ = true }
        if (row > 0 && b.lines[row - 1].endsWith('\\')) {
          quotes = 1
          if (startIn === null) { inQ = atStart !== 0; if (inQ) startIn = true } else if (!back) inQ = true
        }
      }
    }
    startIn ??= false
    const c = line[col] ?? ''
    if (c === '') { if (col === 0 || line[col - 1] !== '\\') { inQ = false; startIn = false } continue }
    if (c === '"') { if (quotes && !(slashes(line, col) & 1)) { inQ = !inQ; startIn = false } continue }
    if (c === "'" && !plain) {
      if (back) {
        if (col > 1) {
          if (line[col - 2] === "'") { col -= 2; continue }
          if (line[col - 2] === '\\' && col > 2 && line[col - 3] === "'") { col -= 3; continue }
        }
      } else if (line[col + 1]) {
        if (line[col + 1] === '\\' && line[col + 2] && line[col + 3] === "'") { col += 3; continue }
        if (line[col + 2] === "'") { col += 2; continue }
      }
    }
    if ((!inQ || startIn) && (c === init || c === goal) && (!what && plain || (slashes(line, col) & 1) === escaped)) {
      if (c === init) count++
      else if (count-- === 0) return { row, col }
    }
  }
}
/** Words that % also pairs up in some languages, through the matchit plugin. */
const WORDS: Record<string, RegExp> = {
  lua: /\b(?:do|function|if|return|else|elseif|end|repeat|until)\b/g, sh: /\b(?:if|then|elif|else|fi|for|while|until|do|done|case|esac)\b/g, html: /<\/?[a-zA-Z][^>]*>?/g, vim: /\b(?:if|else|endif|function|endfunction|for|endfor|while|endwhile)\b/g,
}
/** The word that % would jump from, when it comes before any bracket. */
export function pairedWord(ft: string, l: string, col: number): string | null {
  const bracket = l.slice(col).search(/[()[\]{}]/)
  for (const m of l.matchAll(WORDS[ft] ?? /$^/g)) if (m.index + m[0].length > col) return bracket < 0 || m.index < col + bracket ? m[0] : null
  return null
}
