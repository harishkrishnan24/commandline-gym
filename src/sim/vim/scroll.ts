/** Keeping the cursor in view, and the commands that scroll. */
import { firstNonBlank } from './buffer.ts'
import { vend, vlen, vstart } from './cols.ts'
import { advance } from './motions.ts'
import { Fail, type Cmd } from './types.ts'
import type { Vim } from './vim.ts'

/** Screen lines a buffer line takes. */
export const tall = (v: Vim, row: number) => (v.o.wrap ? Math.max(1, Math.ceil(vlen(v.buf.lines[row], v.o.tabstop) / v.win.width)) : 1)
/** Last line that is completely visible when `top` is the first one. */
function bottom(v: Vim, top: number): number {
  let used = 0, r = top
  const n = v.buf.lines.length
  while (r < n) { used += tall(v, r); if (used > v.win.height) break; r++ }
  return Math.max(top, r - 1)
}
/** First line so that `row` is the last one on screen. */
function topFor(v: Vim, row: number, height = v.win.height): number {
  let used = tall(v, row), r = row
  while (r > 0 && used + tall(v, r - 1) <= height) used += tall(v, --r)
  return r
}
/** Put `row` in the middle. With an even height there is a choice, and Neovim does not always make the same one. */
function middle(v: Vim, row: number, lower = false): number {
  let top = row, above = 0, below = 0, r = row
  const h = v.win.height, n = v.buf.lines.length
  let used = tall(v, row)
  while (top > 0) {
    if (lower ? above > below : above >= below) {
      const t = r + 1 < n ? tall(v, r + 1) : 1
      if (used + t > h) break
      used += t; below += t; r++
    } else {
      const t = tall(v, top - 1)
      if (used + t > h) break
      used += t; above += t; top--
    }
  }
  return top
}
export function fixView(v: Vim) {
  const w = v.win, h = w.height, so = Math.min(v.o.scrolloff, Math.floor((h - 1) / 2)), last = v.buf.lines.length - 1, row = w.cur.row
  w.top = Math.max(0, Math.min(w.top, last))
  const low = Math.max(0, row - so), high = Math.min(last, row + so)
  if (low < w.top) {
    w.top = w.top - low >= Math.max(Math.floor(h / 2) - 1, 2) ? middle(v, row) : low
  } else if (high > bottom(v, w.top)) {
    const near = Math.floor((h + 1) / 2)
    let n = 0
    for (let r = bottom(v, w.top) + 1; r <= high && n <= near; r++) n += tall(v, r)
    w.top = n <= near ? Math.max(w.top, topFor(v, high)) : Math.min(middle(v, row, high - bottom(v, w.top) <= h + 1), topFor(v, last))
  }
  w.bot = bottom(v, w.top)
  if (v.o.wrap) { w.left = 0; return }
  const l = v.line, s = vstart(l, w.cur.col, v.o.tabstop), e = vend(l, w.cur.col, v.o.tabstop)
  const offL = w.left - s, offR = e - (w.left + w.width) + 1
  if (offL > 0 || offR > 0) {
    const diff = offL > 0 ? offL : offR
    w.left = Math.max(0, diff >= Math.floor(w.width / 2) ? s - Math.floor(w.width / 2) : offL > 0 ? s : w.left + offR)
  }
}
const edge = (dir: 1 | -1) => new Fail(dir === 1 ? 'You are already at the end of the file' : 'You are already at the top of the file')
/** Ctrl-D and Ctrl-U: text and cursor move by the same number of lines. */
export function halfPage(v: Vim, dir: 1 | -1, c: Cmd) {
  const w = v.win, last = v.buf.lines.length - 1
  if (c.count) v.o.scroll = Math.min(c.count, w.height)
  const n = v.o.scroll || Math.max(1, Math.floor(w.height / 2))
  if (dir === 1 ? w.cur.row >= last : w.cur.row === 0) throw edge(dir)
  const maxTop = Math.max(w.top, topFor(v, last))
  w.top = Math.max(0, Math.min(maxTop, w.top + dir * n))
  w.cur.row = Math.max(0, Math.min(last, w.cur.row + dir * n))
  c.want = false
  advance(v, w.want)
  fixView(v)
}
/** Ctrl-F and Ctrl-B keep two lines of the old page; the cursor goes to the edge it came from. */
export function page(v: Vim, dir: 1 | -1, n: number) {
  const w = v.win, last = v.buf.lines.length - 1
  if (dir === 1 ? w.top >= last : w.top === 0) throw edge(dir)
  for (let i = 0; i < n; i++) w.top = Math.max(0, Math.min(last, w.top + dir * Math.max(1, w.height - 2)))
  w.bot = bottom(v, w.top)
  w.cur.row = dir === 1 ? w.top : w.bot
  advance(v, w.want)
  v.keepWant = true
  fixView(v)
}
/** Ctrl-E and Ctrl-Y: the cursor stays on its line while it can. */
export function scrollBy(v: Vim, n: number) {
  const w = v.win, last = v.buf.lines.length - 1
  if (n > 0 ? w.top >= last : w.top === 0) throw edge(n > 0 ? 1 : -1)
  w.top = Math.max(0, Math.min(last, w.top + n))
  w.bot = bottom(v, w.top)
  const row = Math.max(w.top, Math.min(w.bot, w.cur.row))
  if (row !== w.cur.row) { w.cur.row = row; advance(v, w.want) }
}
/** zt, zz and zb, and the versions that also go to the first non-blank. */
export function viewTo(v: Vim, where: 't' | 'z' | 'b', c: Cmd, nonBlank: boolean) {
  const w = v.win
  if (c.count) { v.setJump(); w.cur.row = Math.min(c.count - 1, v.buf.lines.length - 1); advance(v, w.want) }
  w.top = where === 't' ? w.cur.row : where === 'z' ? middle(v, w.cur.row) : topFor(v, w.cur.row)
  if (nonBlank) w.cur.col = firstNonBlank(v.line); else c.want = false
  fixView(v)
}
