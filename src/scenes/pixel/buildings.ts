/** Nine buildings made of chips. Each is drawn in a 44 x 44 box whose ground point is (22, 38), then shifted so (0, 0) is its doorstep. */
import type { RegionId } from '../../game/types.ts'
import { C, Px, frames, px } from './px.ts'

const X = 22, Y = 38
const put = (draw: (m: Px) => void, name = '', style = '') => { const a = px(44, 48, draw, -X, -Y); return name ? `<g class="${name}"${style ? ` style="${style}"` : ''}>${a}</g>` : a }
const wrap = (x: number, y: number, inner: string) => `<g transform="translate(${x - X} ${y - Y})">${inner}</g>`
const win = (m: Px, x: number, y: number, w = 4, h = 4) => m.r(x - 1, y - 1, w + 2, h + 2, C.k).r(x, y, w, h, C.win).r(x, y, 1, 1, '#ffffff').r(x + (w >> 1), y, 1, h, C.gold2)
const door = (m: Px, x: number, y: number, w = 6, h = 8) => m.r(x - 1, y - 1, w + 2, h + 1, C.k).r(x, y, w, h, C.wood).r(x, y, 1, h, '#9a6238').r(x + w - 2, y + (h >> 1), 1, 1, C.gold)
/** The chip itself: pins, black body, a bevel and a shadow on the grass. */
const chip = (m: Px, x: number, y: number, w: number, h: number, body: string = C.k2) => {
  m.r(x - 2, y + h - 1, w + 5, 3, C.cl)
  for (let i = 2; i < h - 4; i += 4) m.r(x - 2, y + i, 2, 2, C.pin).r(x - 2, y + i + 1, 2, 1, C.s2).r(x + w, y + i, 2, 2, C.pin).r(x + w, y + i + 1, 2, 1, C.s2)
  return m.r(x, y, w, h, C.k).r(x + 1, y + 1, w - 2, h - 2, body).r(x + 1, y + 1, w - 2, 1, C.k3).r(x + 1, y + h - 3, w - 2, 2, C.k)
}
const smoke = (x: number, y: number, late = 0) => `<g transform="translate(${x - X} ${y - Y})"><g class="px-smoke" style="animation-delay:${late}s">${px(7, 6, m => m.disc(3, 3, 2, '#f4f1e6').r(1, 4, 5, 1, '#d5d9dd'))}</g></g>`

const home = put(m => {
  chip(m, 5, 20, 34, 18, '#6b4a3a')
  m.r(30, 4, 5, 9, C.k).r(31, 5, 3, 8, C.wood).r(30, 3, 5, 2, C.s2)
  for (let j = 0; j < 14; j++) { const a = 10 - (j >> 1) * 1.2 | 0; m.r(a - 1, 7 + j, 46 - 2 * a - 0, 1, C.k).r(a, 7 + j, 44 - 2 * a, 1, j % 4 === 3 ? C.r2 : C.r); if (j % 4 !== 3) for (let i = a + (j % 8 < 4 ? 2 : 5); i < 44 - a; i += 7) m.s(i, 7 + j, '#f0705c') }
  m.r(10, 7, 24, 1, '#ff9684'); win(m, 9, 25); win(m, 31, 25); door(m, 19, 29)
  m.r(7, 33, 7, 2, C.wood).r(8, 31, 1, 2, C.r).r(10, 31, 1, 2, C.gold).r(12, 31, 1, 2, C.pink).r(30, 33, 7, 2, C.wood).r(31, 31, 1, 2, C.gold).r(33, 31, 1, 2, C.pink).r(35, 31, 1, 2, C.r)
  m.r(38, 30, 4, 3, C.b2).r(39, 33, 1, 5, C.wood2).r(41, 29, 1, 2, C.r)
}) + put(m => { m.r(9, 25, 4, 4, C.mint) }, 'px-tv') + smoke(29, -3) + smoke(29, -3, -1.8)

const CAT = frames([['..o...o.', '..ooooo.', 'oooookok', 'oOoooopo', 'oooooooo'], ['........', '..o...o.', 'ooooooo.', 'oOookokk', 'ooooopoo']].map(rows => px(8, 5, m => m.sp(0, 0, rows, { o: '#f0a050', O: '#c9733f', k: C.k, p: C.pink }))), ' px-slow')
const crate = (m: Px, x: number, y: number, s: number, f: string) => m.r(x, y, s, s, C.k).r(x + 1, y + 1, s - 2, s - 2, f).r(x + (s >> 1) - 1, y + 1, 2, s - 2, C.w).r(x + 1, y + 1, s - 2, 1, '#ffffff')
const tmp = put(m => {
  chip(m, 5, 14, 34, 24, C.k2)
  m.r(4, 11, 36, 6, C.k).r(5, 12, 34, 4, C.o).r(5, 12, 34, 1, '#ffb06b'); for (let i = 8; i < 38; i += 6) m.r(i, 13, 3, 3, C.o2)
  m.r(14, 20, 18, 17, C.k).r(15, 21, 16, 16, '#5c4632').r(15, 21, 16, 2, C.s2).r(15, 23, 16, 1, C.k3); crate(m, 16, 29, 8, C.tan); crate(m, 23, 30, 7, C.r)
  win(m, 8, 21, 3, 4); win(m, 35, 21, 2, 4); crate(m, 34, 30, 9, C.tan); crate(m, 1, 31, 8, C.gold)
  m.r(31, 1, 2, 10, C.k).r(8, 1, 25, 2, C.gold2).r(8, 1, 25, 1, C.gold)
}) + `<g class="px-crane">${put(m => { m.r(11, 2, 5, 2, C.r).r(13, 4, 1, 3, C.k); crate(m, 10, 6, 6, C.mint) })}</g>` + wrap(34, 25, CAT) + wrap(42, 18, `<g class="px-zzz">${px(3, 3, m => m.sp(0, 0, ['www', '.w.', 'www'], { w: C.w }))}</g>`)

const nvim = put(m => {
  chip(m, 4, 20, 36, 18, C.b); m.r(5, 21, 34, 1, C.b3)
  m.r(3, 6, 38, 15, C.k).r(4, 7, 36, 13, '#26325e')
  win(m, 8, 26); win(m, 32, 26); door(m, 19, 29); m.r(15, 23, 14, 4, C.k).r(16, 24, 12, 2, C.mint2).r(17, 24, 4, 1, C.w)
}) + Array.from({ length: 12 }, (_, i) => { const x = 5 + (i % 6) * 6 - (i > 5 ? 0 : 0), y = i > 5 ? 14 : 8, f = [C.w, C.w, C.r, C.w, C.gold, C.w, C.w, C.mint, C.w, C.w, C.w, C.o][i]!; return put(m => { m.r(x, y + 4, 5, 1, C.k).r(x, y, 5, 4, f).r(x, y + 3, 5, 1, C.s2).r(x, y, 1, 1, '#ffffff') }, 'px-key', `animation-delay:${((i * 5) % 12) * 0.25}s`) }).join('')

const motions = put(m => {
  chip(m, 8, 16, 28, 18, '#2f6d72'); m.r(5, 12, 34, 6, C.k).r(6, 13, 32, 4, '#4fb3a8').r(6, 13, 32, 1, '#9be8dc')
  m.r(17, 1, 10, 12, C.k).r(18, 2, 8, 11, C.w).r(18, 2, 8, 2, C.r); m.disc(22, 8, 3, C.k).disc(22, 8, 2, '#ffffff'); m.r(22, 6, 1, 3, C.k).r(22, 8, 2, 1, C.r)
  win(m, 11, 21); win(m, 29, 21); m.r(18, 22, 8, 10, C.k).r(19, 23, 6, 9, C.win).r(22, 23, 1, 9, C.gold2)
  m.r(0, 34, 44, 1, C.s).r(0, 35, 44, 1, C.k3); for (let i = 1; i < 44; i += 4) m.r(i, 36, 2, 2, C.wood)
  m.r(40, 20, 1, 14, C.k).r(38, 17, 5, 5, C.k).r(39, 18, 3, 3, C.mint)
}) + `<g class="px-cart">${put(m => { m.r(0, 26, 12, 6, C.k).r(1, 27, 10, 4, C.r).r(1, 27, 10, 1, '#ff9684').r(2, 24, 4, 3, C.gold).r(7, 25, 3, 2, C.mint).r(1, 32, 3, 2, C.k).r(8, 32, 3, 2, C.k).s(2, 32, C.s).s(9, 32, C.s) })}</g>`

const log = put(m => {
  chip(m, 6, 12, 32, 26, '#6a4c86'); m.r(4, 9, 36, 5, C.k).r(5, 10, 34, 3, '#a47fd0').r(5, 10, 34, 1, '#d3b8f2')
  m.r(12, 2, 20, 8, C.k).r(13, 3, 18, 6, C.w).r(13, 7, 18, 2, '#e3d5b0'); m.r(11, 4, 2, 4, C.s2).r(31, 4, 2, 4, C.s2)
  win(m, 9, 17, 3, 5); win(m, 33, 17, 3, 5); win(m, 9, 27, 3, 5); win(m, 33, 27, 3, 5)
  m.r(14, 15, 16, 3, C.k).r(14, 18, 16, 20, '#4b3563')
}) + `<svg x="-7" y="-20" width="14" height="23" viewBox="0 0 14 23"><g class="px-paper">${px(14, 40, m => { m.r(0, 0, 14, 40, C.w); for (let i = 0; i < 10; i++) m.r(2, 1 + i * 4, [9, 6, 10, 7][i % 4]!, 1, i % 4 === 2 ? C.r : C.s2) }, 0, -16)}</g></svg>` + put(m => m.r(12, 40, 20, 2, C.w).r(10, 41, 20, 2, '#e3d5b0').r(14, 41, 9, 1, C.s2))

const etc = put(m => {
  chip(m, 5, 17, 34, 21, '#3f6b57'); m.r(3, 14, 38, 5, C.k).r(4, 15, 36, 3, C.g2).r(4, 15, 36, 1, '#b9f0b0')
  m.r(8, 20, 28, 9, C.k).r(9, 21, 26, 7, '#1f2f3a'); for (const x of [12, 18, 24, 30]) m.r(x, 21, 1, 7, C.k3)
  door(m, 19, 31, 6, 6); m.r(9, 31, 6, 4, C.k).r(10, 32, 4, 2, C.r).r(29, 31, 6, 4, C.k).r(30, 32, 4, 2, C.gold)
  m.r(21, 3, 2, 11, C.k).r(17, 7, 10, 1, C.s).r(18, 10, 8, 1, C.s)
}) + [[11, C.r, 0], [17, C.gold, -1.3], [23, C.mint, -2.1], [29, C.w, -3]].map(([x, f, d]) => put(m => m.r(Number(x), 22, 3, 2, String(f)), 'px-slide', `animation-delay:${d}s`)).join('') + put(m => m.r(20, 0, 4, 4, C.k).r(21, 1, 2, 2, '#ff8a70'), 'px-blink')

const cog = (q: number, turn: number, f: string, hi: string) => px(2 * q + 9, 2 * q + 9, m => {
  const c = q + 4
  for (let y = 0; y < 2 * q + 9; y++) for (let x = 0; x < 2 * q + 9; x++) { const a = Math.atan2(y - c, x - c) + turn, d = Math.hypot(x - c, y - c), tooth = Math.cos(a * 8) > 0.1 ? 2.3 : 0; if (d <= q + tooth + 0.8) m.s(x, y, d > q + tooth - 0.5 ? C.k : d > q - 1.5 ? hi : d < 1.4 ? C.k : Math.cos(a * 4) > 0.55 && d < q - 2 ? C.k2 : f) }
}, -q - 4, -q - 4)
const gears = (x: number, y: number, q: number, f: string, hi: string, back = false) => wrap(x, y, frames((back ? [0, 1, 2, 3] : [3, 2, 1, 0]).map(i => cog(q, (i * Math.PI) / 16, f, hi))))
const proc = put(m => {
  chip(m, 5, 13, 34, 25, '#7a4a3a'); m.r(3, 10, 38, 5, C.k).r(4, 11, 36, 3, '#b0703f').r(4, 11, 36, 1, C.tan)
  m.r(8, 1, 5, 9, C.k).r(9, 2, 3, 8, C.s2).r(8, 1, 5, 2, C.s); m.r(31, 4, 5, 6, C.k).r(32, 5, 3, 5, C.s2).r(31, 4, 5, 2, C.s)
  door(m, 30, 30, 5, 7)
}) + gears(16, 24, 8, C.gold, '#ffe08a') + gears(31, 20, 4, C.r, '#ff9684', true) + smoke(7, -5) + smoke(30, -2, -1.5)

const bin = put(m => {
  chip(m, 6, 14, 32, 24, '#4a5468'); for (let j = 0; j < 7; j++) m.r(5 - 0 + j, 14 - j, 34 - 2 * j, 1, j === 6 ? C.s : j % 3 === 2 ? C.k3 : C.s2)
  m.r(29, 0, 7, 12, C.k).r(30, 1, 5, 11, '#8a4b3a').r(29, 0, 7, 2, C.k3)
  m.r(11, 20, 18, 17, C.k).r(12, 21, 16, 16, '#3a2420'); win(m, 32, 20, 3, 4); m.r(8, 4, 6, 4, C.k).r(9, 5, 4, 2, C.s).r(11, 8, 1, 5, C.wood)
}) + wrap(17, 23, frames([['..r..', '.rorr', '.ogor', 'rogor', 'oggoo'], ['.r...', '.rr.r', 'rogrr', 'roggr', 'ooggo']].map(rows => px(5, 5, m => m.sp(0, 0, rows, { r: C.r, o: C.o, g: C.win })))))
  + put(m => m.r(14, 31, 13, 3, C.s2).r(14, 31, 13, 1, C.s).r(17, 34, 6, 1, C.s2).r(16, 35, 9, 3, C.k3)) + put(m => m.r(20, 24, 6, 4, C.s).r(20, 27, 6, 1, C.s2).r(26, 25, 6, 1, C.wood), 'px-hammer') + put(m => m.s(13, 28, C.win).s(11, 26, C.gold).s(28, 29, C.win).s(30, 27, C.gold).s(18, 27, C.w).s(15, 25, C.win), 'px-zap') + smoke(28, -5) + smoke(28, -5, -1.7)

export const CHIPS: Record<Exclude<RegionId, 'root'>, string> = { home, tmp, nvim, motions, log, etc, proc, bin }

const flag = (late: number) => frames([['krr...', 'krrrr.', 'krrrrr', 'k.rrr.', 'k.....'], ['k.....', 'krrr..', 'krrrrr', 'krrr..', 'k.r...']].map(rows => px(6, 10, m => m.sp(0, 0, rows, { k: C.k, r: C.r }).r(0, 5, 1, 5, C.k))), ` px-late${late}`)
/** The castle, 60 x 52, doorstep at (0, 0). */
export const CASTLE = px(60, 56, m => {
  const wall = (x: number, y: number, w: number, h: number) => { m.r(x, y, w, h, C.k).r(x + 1, y + 1, w - 2, h - 1, C.s2).r(x + w - 4, y + 1, 3, h - 1, C.k3).r(x + 1, y + 1, 2, h - 1, C.s); for (let j = y + 4; j < y + h - 2; j += 5) for (let i = x + 3 + ((j - y) % 2) * 3; i < x + w - 6; i += 7) m.r(i, j, 3, 1, '#7c889a') }
  const top = (x: number, y: number, w: number) => { for (let i = 0; i < w; i += 5) m.r(x + i, y - 3, 3, 4, C.k).r(x + i + 1, y - 2, 1, 2, C.s) }
  m.r(0, 49, 60, 4, C.cl); wall(8, 24, 44, 27); top(8, 24, 44); wall(1, 14, 14, 37); top(1, 14, 14); wall(45, 14, 14, 37); top(45, 14, 14); wall(21, 8, 18, 30); top(21, 8, 18)
  for (const [x, y] of [[6, 22], [50, 22], [6, 34], [50, 34], [28, 14]]) m.r(x! - 1, y! - 1, 5, 7, C.k).r(x!, y!, 3, 5, C.win)
  m.r(21, 31, 18, 20, C.k).r(23, 30, 14, 2, C.k).r(23, 33, 14, 18, C.win).r(25, 32, 10, 1, C.win).r(26, 36, 8, 15, '#fff6e0')
  m.r(18, 24, 24, 5, C.gold2).r(18, 24, 24, 4, C.gold).sp(28, 24, ['.k.k', 'kkkk', '.k.k', 'kkkk'], { k: C.k })
}, -30, -51) + `<g transform="translate(-23 -51)">${flag(0)}</g><g transform="translate(21 -51)">${flag(1)}</g><g transform="translate(-1 -57)">${flag(0)}</g>`
export const GATE = px(18, 20, m => { m.r(1, 1, 16, 19, C.k2); for (let i = 2; i < 17; i += 4) m.r(i, 1, 2, 19, C.k3); for (let j = 3; j < 20; j += 5) m.r(1, j, 16, 1, C.k3); m.r(6, 7, 6, 6, C.k).r(7, 8, 4, 4, C.r).r(8, 9, 2, 2, C.k) }, -9, -20)
