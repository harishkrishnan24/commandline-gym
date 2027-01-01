/** Screen columns: tabs, control characters and wide characters. */
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|[\u{1f300}-\u{1f64f}\u{1f900}-\u{1f9ff}\u{20000}-\u{3fffd}]/u
export const charLen = (l: string, i: number) => ((l.codePointAt(i) ?? 0) > 0xffff ? 2 : 1)
export const prevLen = (l: string, i: number) => (i > 1 && /[\udc00-\udfff]/.test(l[i - 1]) ? 2 : 1)
export function width(c: string, at: number, ts: number): number {
  if (c === '\t') return ts - (at % ts)
  const n = c.charCodeAt(0)
  if (n < 32 || n === 127) return 2
  return n < 0x1100 ? 1 : WIDE.test(c) ? 2 : 1
}
/** First screen column of the character at `col`. */
export function vstart(l: string, col: number, ts: number): number {
  let at = 0
  for (let i = 0; i < col && i < l.length;) { const n = charLen(l, i); at += width(l.slice(i, i + n), at, ts); i += n }
  return at
}
/** Last screen column of the character at `col`. */
export function vend(l: string, col: number, ts: number): number {
  const s = vstart(l, col, ts)
  return col < l.length ? s + width(l.slice(col, col + charLen(l, col)), s, ts) - 1 : s
}
export const vlen = (l: string, ts: number) => vstart(l, l.length, ts)
/** Index of the character that covers screen column `want`, or the line length when past the end. */
export function colAt(l: string, want: number, ts: number): number {
  let at = 0, i = 0
  while (i < l.length) {
    const n = charLen(l, i)
    at += width(l.slice(i, i + n), at, ts)
    if (at > want) return i
    i += n
  }
  return l.length
}
/** Leading white space made from screen columns. */
export const indentText = (n: number, et: boolean, ts: number) => (et ? ' '.repeat(n) : '\t'.repeat(Math.floor(n / ts)) + ' '.repeat(n % ts))
export const indentLen = (l: string) => /^[ \t]*/.exec(l)![0].length
