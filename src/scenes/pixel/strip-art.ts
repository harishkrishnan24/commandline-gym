/** Lesson strips on a 320 x 62 grid (about 4 px each at full size), floor at 50. The action sits between x = 115 and 205. */
import type { RegionId } from '../../game/types.ts'
import { LAMPS, seeded, times } from '../night/kit.tsx'
import { BIRD, C, Px, frames, px } from './px.ts'

const W = 320, H = 62, FLOOR = 50
const all = (draw: (m: Px) => void) => px(W, H, draw)
const put = (x: number, y: number, inner: string) => `<g transform="translate(${x} ${y})">${inner}</g>`
const books = (m: Px, x: number, base: number, n: number) => { for (let i = 0; i < n; i++) { const h = [8, 6, 9, 7, 5][i % 5]!, f = [C.r, C.b2, C.w, C.gold, C.mint2, C.v][(i * 5 + x) % 6]!; m.r(x + i * 4, base - h, 3, h, f).r(x + i * 4, base - h + 1, 3, 1, '#ffffff').r(x + i * 4 + 2, base - h, 1, h, C.k2) } }
const board = (m: Px, x: number, y: number, w: number) => m.r(x, y, w, 2, C.wood).r(x, y, w, 1, '#9a6238').r(x + 3, y + 2, 2, 2, C.wood2).r(x + w - 5, y + 2, 2, 2, C.wood2)
const crate = (m: Px, x: number, y: number, s: number, f: string) => m.r(x, y, s, s, C.k).r(x + 1, y + 1, s - 2, s - 2, f).r(x + 1, y + 1, s - 2, 1, '#ffffff').r(x + (s >> 1) - 1, y + 1, 3, s - 2, C.w).r(x + 3, y + s - 4, 4, 2, C.k2)
const window = (m: Px, x: number, y: number) => m.r(x, y, 30, 24, C.k).r(x + 2, y + 2, 26, 20, '#1f3f7a').r(x + 2, y + 14, 26, 8, '#1a3060').r(x + 20, y + 4, 4, 4, C.w).r(x + 6, y + 5, 1, 1, '#ffffff').r(x + 10, y + 9, 1, 1, '#ffffff').r(x + 24, y + 11, 1, 1, '#ffffff').r(x + 14, y + 2, 2, 20, C.k).r(x + 2, y + 11, 26, 2, C.k).r(x - 1, y + 24, 32, 2, C.wood)
const plant = (m: Px, x: number) => m.r(x, FLOOR - 7, 9, 8, C.k).r(x + 1, FLOOR - 6, 7, 6, C.r2).r(x + 1, FLOOR - 6, 7, 1, C.r).r(x + 4, FLOOR - 18, 1, 12, C.g3).r(x + 1, FLOOR - 15, 3, 2, C.g2).r(x + 5, FLOOR - 13, 4, 2, C.g).r(x, FLOOR - 11, 4, 2, C.g).r(x + 5, FLOOR - 18, 3, 3, C.g2).r(x + 2, FLOOR - 20, 3, 3, C.g)
const planks = (m: Px, f: string, seam: string, edge: string) => { m.r(0, FLOOR, W, H - FLOOR, f); for (let j = 0; j < 3; j++) for (let x = (j % 2) * 10; x < W; x += 20) m.r(x, FLOOR + j * 4, 1, 4, seam); m.r(0, FLOOR + 4, W, 1, seam).r(0, FLOOR + 8, W, 1, seam).r(0, FLOOR, W, 1, edge) }
const brick = (m: Px, f: string, seam: string, hi: string) => { m.r(0, 0, W, FLOOR, f); for (let y = 0; y < FLOOR; y += 6) { m.r(0, y + 5, W, 1, seam); for (let x = (y / 6) % 2 ? 7 : 0; x < W; x += 14) { m.r(x, y, 1, 5, seam); if ((x * 3 + y * 7) % 11 === 0) m.r(x + 2, y + 1, 9, 1, hi) } } }
const hanging = (m: Px, x: number) => m.r(x, 0, 1, 7, C.k).r(x - 5, 7, 11, 1, C.k).r(x - 6, 8, 13, 4, C.k).r(x - 4, 8, 9, 2, C.r).r(x - 5, 10, 11, 1, C.r2).r(x - 2, 12, 5, 2, C.win)

const ROOM: Partial<Record<RegionId, string>> = {
  home: all(m => {
    brick(m, '#6b4560', '#553548', '#7d5470'); planks(m, '#a8683f', '#8a5232', '#c98752')
    window(m, 76, 10); window(m, 226, 10); hanging(m, 160)
    board(m, 30, 20, 38); books(m, 33, 20, 8); board(m, 268, 22, 42); books(m, 272, 22, 8); plant(m, 110); plant(m, 260)
    m.r(8, 36, 40, 4, C.k).r(8, 26, 3, 25, C.wood2).r(46, 36, 3, 15, C.wood2).r(11, 35, 35, 10, C.r).r(11, 35, 35, 1, '#ff9684').r(11, 33, 10, 5, C.w).r(11, 45, 35, 3, C.wood)
    m.r(284, 30, 30, 3, C.wood).r(286, 33, 2, 18, C.wood2).r(310, 33, 2, 18, C.wood2).r(292, 24, 5, 6, C.w).r(297, 25, 2, 3, C.w).r(304, 20, 7, 4, C.gold).r(307, 24, 1, 6, C.k)
    m.r(60, 54, 40, 4, C.v2).r(62, 55, 36, 2, '#a86fd0')
  }),
  tmp: all(m => {
    m.r(0, 0, W, FLOOR, '#4d6a86'); for (let x = 0; x < W; x += 6) m.r(x, 0, 2, FLOOR, '#456079').r(x + 2, 0, 1, FLOOR, '#5b7a98'); m.r(0, 4, W, 3, C.k).r(0, 4, W, 1, C.k3); planks(m, '#6b7488', '#5a6276', '#8c95aa')
    for (const x of [6, 214, 262]) { board(m, x, 26, 44); crate(m, x + 2, 15, 11, C.tan); crate(m, x + 15, 17, 9, C.r); crate(m, x + 27, 14, 12, C.gold) }
    for (const [x, s, f] of [[58, 16, C.tan], [75, 12, C.r], [96, 15, C.o], [236, 17, C.tan], [254, 11, C.mint], [296, 15, C.gold], [12, 14, C.b2]] as const) crate(m, x, FLOOR + 1 - s, s, f)
    hanging(m, 160)
  }) + put(97, 24, frames([['.o....o......', '.oo..oo......', '.oooooo......', 'ookookoooooo.', 'oopppooooooOo', '.oooooOoOoooo', '..oooooooooO.', '.ooo.oooo.oo.'], ['.............', '.o....o......', '.oo..oo.ooo..', '.ooooooooooo.', 'ookookooooooo', 'oopppoOoOoooo', '.ooooooooooO.', '.ooo.oooo.oo.']].map(r => px(13, 12, m => m.sp(0, 3, r, { o: '#f0a050', O: '#c9733f', k: C.k, p: C.pink }))), ' px-slow')),
  nvim: all(m => {
    m.r(0, 0, W, FLOOR, '#3a4a86'); for (let y = 3; y < FLOOR; y += 7) for (let x = (y % 2) * 5; x < W; x += 10) m.s(x, y, '#5468ae'); m.r(0, 40, W, 10, '#2c3868').r(0, 40, W, 1, C.b2); planks(m, '#7a4a2a', '#5e3720', '#a8683f')
    for (const x0 of [10, 222]) { m.r(x0, 6, 84, 30, C.k).r(x0 + 2, 8, 80, 26, '#26325e'); for (let i = 0; i < 10; i++) { const x = x0 + 5 + (i % 5) * 15, y = 11 + Math.floor(i / 5) * 11, f = [C.w, C.w, C.w, C.w, C.r, C.w, C.gold, C.w, C.mint, C.w][i]!; m.r(x, y + 8, 13, 2, C.k).r(x, y, 13, 8, f).r(x, y + 6, 13, 2, C.s2).sp(x + 5, y + 1, [['k..', 'k..', 'kk.', 'k.k'], ['..k', '...', '..k', 'kk.'], ['k..', 'k.k', 'kk.', 'k.k'], ['.k.', '.k.', '.k.', '.kk'], ['.k.', '...', '.k.', '.k.'], ['k.k', 'k.k', 'kkk', 'kkk'], ['k..', 'kk.', 'k.k', 'kk.'], ['.kk', 'k.k', 'k.k', '.kk'], ['k.k', '.k.', '.k.', 'k.k'], ['k.k', 'k.k', 'k.k', 'kkk']][i]!, { k: C.k }) } }
    hanging(m, 160); plant(m, 104); plant(m, 212)
  }),
  motions: all(m => {
    for (const [y, f] of [[0, '#4b9ad6'], [12, '#6db4e4'], [24, '#8cc9ee'], [34, '#b5def5']] as const) m.r(0, y, W, 20, f); m.r(22, 6, 22, 4, '#ffffff').r(28, 3, 11, 4, '#ffffff').r(240, 9, 26, 4, '#ffffff').r(246, 6, 12, 4, '#ffffff').r(96, 15, 16, 3, '#ffffff')
    for (let x = 0; x < W; x++) { const a = 30 + Math.sin(x / 19) * 5 + Math.sin(x / 7) * 1.5 | 0, b = 38 + Math.sin(x / 13 + 2) * 4 | 0; m.r(x, a, 1, FLOOR - a, C.g3).r(x, a, 1, 1, C.g).r(x, b, 1, FLOOR - b, C.g).r(x, b, 1, 1, C.g2) }
    m.r(0, FLOOR, W, 12, '#8f95ac').r(0, FLOOR, W, 1, '#c4cadb').r(0, FLOOR + 2, W, 1, C.gold); for (let x = 0; x < W; x += 16) m.r(x, FLOOR + 3, 1, 9, '#747a92')
    for (const [x, f, g] of [[20, C.w, ['k...k', 'k...k', 'k.k.k', 'k.k.k', 'kk.kk', '.k.k.']], [84, C.gold, ['.kkk.', 'k...k', 'kkkkk', 'k....', 'k...k', '.kkk.']], [228, C.r, ['k....', 'k....', 'kkkk.', 'k...k', 'k...k', 'kkkk.']], [290, C.mint, ['.kkk.', 'k..kk', 'k.k.k', 'kk..k', 'k...k', '.kkk.']]] as const) m.r(x + 5, 30, 2, 20, C.wood2).r(x - 1, 17, 15, 14, C.k).r(x, 18, 13, 12, f).sp(x + 4, 21, [...g], { k: C.k })
    for (let x = 0; x < W; x += 12) m.r(x, 1, 12, 1, C.k).r(x + 2, 2, 7, 1, [C.r, C.gold, C.w, C.b2][(x / 12) % 4]!).r(x + 3, 3, 5, 1, [C.r, C.gold, C.w, C.b2][(x / 12) % 4]!).r(x + 5, 4, 1, 2, [C.r, C.gold, C.w, C.b2][(x / 12) % 4]!)
  }),
  log: all(m => {
    brick(m, '#4f3d72', '#3e2f5c', '#604b88'); planks(m, '#7a4a2a', '#5e3720', '#a8683f')
    for (const x0 of [12, 62, 216, 268]) { m.r(x0, 6, 42, 45, C.k).r(x0 + 2, 8, 38, 42, '#3a2442'); for (const y of [20, 34, 48]) m.r(x0 + 1, y, 40, 2, C.wood).r(x0 + 1, y, 40, 1, '#9a6238'); books(m, x0 + 4, 20, 9); for (let i = 0; i < 4; i++) m.disc(x0 + 7 + i * 9, 30, 3, C.w).s(x0 + 7 + i * 9, 30, C.wood).r(x0 + 5 + i * 9, 33, 5, 1, C.tan); books(m, x0 + 3, 48, 9) }
    hanging(m, 160); m.r(108, 42, 12, 9, C.w).r(108, 44, 12, 1, C.tan).r(108, 47, 12, 1, C.tan)
  }),
}
const TINT: Partial<Record<RegionId, [string, string, string, string]>> = { etc: ['#3f6b57', '#33574a', '#4f806a', C.g2], proc: ['#6b4a3a', '#573a2e', '#80594a', C.gold], bin: ['#4a5468', '#3c4558', '#5b667d', C.o], root: ['#50566b', '#434859', '#646b83', C.r] }
const hall = (id: RegionId) => all(m => {
  const [f, s, h, flag] = TINT[id]!
  brick(m, f, s, h); planks(m, '#5a5f74', '#494d60', '#7d8399')
  for (const x of [24, 92, 220, 288]) m.r(x, 8, 16, 1, C.k).r(x + 1, 9, 14, 20, C.k).r(x + 2, 9, 12, 18, flag).r(x + 2, 9, 2, 18, '#ffffff').sp(x + 5, 15, ['.k.k.', 'kkkkk', '.k.k.', 'kkkkk', '.k.k.'], { k: C.k }).r(x + 6, 27, 4, 3, f)
  for (const x of [62, 256]) m.r(x - 1, 20, 7, 3, C.k).r(x, 23, 5, 9, C.wood).r(x + 1, 14, 3, 6, C.r).r(x + 1, 16, 3, 4, C.gold)
  for (const x of [8, 196, 306]) m.r(x, 0, 8, FLOOR, C.k).r(x + 1, 0, 6, FLOOR, C.s2).r(x + 1, 0, 2, FLOOR, C.s).r(x - 1, FLOOR - 4, 10, 5, C.k).r(x, FLOOR - 3, 8, 3, C.s2)
  hanging(m, 160)
})

// ---- devices, absolute on the strip grid: x 157..201, standing on 51 ----------------------------
const on = (s: string) => `<g class="px-on">${s}</g>`, off = (s: string) => `<g class="px-off">${s}</g>`
const lamps = (x: number, y: number, dx: number, dy = 0) => times(LAMPS, i => put(x + i * dx, y + i * dy, `<g data-lamp="" class="px-lamp">${px(5, 5, m => m.r(0, 0, 5, 5, C.k).r(1, 1, 3, 3, '#4a2b33'))}<g class="px-lamp-on">${px(9, 9, m => { const f = [C.gold, C.r, C.mint][i % 3]!; m.r(3, 0, 3, 1, f).r(3, 8, 3, 1, f).r(0, 3, 1, 3, f).r(8, 3, 1, 3, f).r(2, 2, 5, 5, C.k).r(3, 3, 3, 3, f).s(3, 3, '#ffffff') }, -2, -2)}</g></g>`))
const box = (m: Px, x: number, y: number, w: number, h: number, f: string, hi: string, lo: string) => m.r(x, y, w, h, C.k).r(x + 1, y + 1, w - 2, h - 2, f).r(x + 1, y + 1, w - 2, 1, hi).r(x + w - 3, y + 2, 2, h - 3, lo).r(x + 1, y + h - 2, w - 2, 1, lo)
const screen = (m: Px, x: number, y: number, w: number, h: number, f: string) => m.r(x, y, w, h, C.k).r(x + 1, y + 1, w - 2, h - 2, f)

const DEVICE: Partial<Record<RegionId, string>> = {
  home: all(m => { box(m, 158, 41, 42, 10, C.s2, C.s, C.k3); box(m, 161, 8, 36, 33, '#dccfa8', '#fff6e0', '#b0a27c'); screen(m, 165, 12, 28, 23, '#1d3a44'); m.r(188, 37, 5, 2, C.k3) })
    + off(all(m => m.sp(170, 17, ['k.k....k.k', '.k......k.', 'k.k....k.k', '..........', '..........', '..kkkkkk..', '.k......k.'], { k: '#6fa3ad' }).line(190, 13, 186, 19, '#b9dde4').line(186, 19, 189, 22, '#b9dde4')))
    + on(all(m => m.r(166, 13, 26, 21, '#8fe0b0').r(166, 13, 26, 1, '#d0ffe2').sp(172, 17, ['.kk.....kk.', 'k..k...k..k', '...........', '...........', '.k.......k.', '.kkkkkkkkk.', '..kkkkkkk..', '...krrrk...'], { k: C.k, r: C.r }).r(168, 21, 3, 2, C.pink).r(184, 21, 3, 2, C.pink))),
  tmp: all(m => { box(m, 157, 40, 44, 11, C.k3, C.s2, C.k2); box(m, 160, 15, 26, 25, C.o, '#ffb06b', C.o2); screen(m, 164, 20, 18, 15, '#2a1c22'); for (let j = 0; j < 7; j++) m.r(160 + j, 8 + j, 26 - j * 2, 1, C.k).r(161 + j, 8 + j, 24 - j * 2, 1, j ? C.s2 : C.s); m.r(186, 33, 18, 3, C.k).r(186, 33, 18, 1, C.s2); for (let x = 187; x < 204; x += 4) m.r(x, 36, 3, 3, C.k).s(x + 1, 37, C.s) })
    + off(all(m => { crate(m, 168, 24, 11, C.tan); m.r(166, 22, 3, 3, C.tan).r(178, 34, 4, 2, C.r); m.sp(191, 24, ['..kkkk...', '.kggggk..', 'kggggggk.', 'kggwwggk.', '.kggggk..', '..kkkk...'], { k: C.k, g: C.gold, w: C.w }) }))
    + on(times(3, i => `<g class="px-run-box" style="animation-delay:${-i * 0.9}s">${all(m => crate(m, 176, 24, 9, [C.gold, C.mint, C.tan][i]!))}</g>`) + all(m => m.r(160, 20, 5, 15, C.o).r(165, 20, 1, 15, C.k).sp(168, 24, ['......m', '.....mm', 'm...mm.', 'mm.mm..', '.mmm...', '..m....'], { m: C.mint }))),
  nvim: all(m => { box(m, 164, 8, 30, 21, C.k2, C.k3, C.k); screen(m, 166, 10, 26, 16, '#16202e'); m.r(176, 29, 6, 2, C.k); m.r(156, 31, 46, 20, C.k).r(157, 32, 44, 18, C.b).r(157, 32, 44, 1, C.b3).r(157, 42, 44, 1, '#26408a') })
    + times(16, i => { const x = 159 + (i % 8) * 5, y = 34 + Math.floor(i / 8) * 4, f = i % 7 === 3 ? C.r : i % 5 === 1 ? C.gold : C.w, k = `<g class="px-key" style="animation-delay:${((i * 5) % 9) * 0.15}s">${all(m => m.r(x, y, 4, 3, f).r(x, y + 2, 4, 1, C.s2))}</g>`; return i % 6 === 2 ? all(m => m.r(x, y, 4, 3, '#1c2a58')) + on(k) : k })
    + off(all(m => m.r(169, 13, 9, 1, '#4f7d78').r(169, 16, 5, 1, '#4f7d78').line(188, 11, 184, 17, '#86a5f0').line(184, 17, 187, 23, '#86a5f0').r(151, 47, 5, 4, C.k).r(152, 47, 3, 3, C.r)))
    + on(all(m => m.r(167, 11, 24, 14, '#1c4a44').r(169, 13, 12, 1, C.mint).r(183, 13, 5, 1, C.gold).r(169, 16, 17, 1, C.mint).r(171, 19, 9, 1, C.mint).r(169, 22, 13, 1, C.mint)) + `<g class="px-blink">${all(m => m.r(184, 21, 2, 3, C.gold))}</g>`),
  motions: all(m => { m.r(154, 38, 50, 1, C.s).r(154, 39, 50, 2, C.k3); for (let x = 155; x < 204; x += 5) m.r(x, 41, 3, 2, C.wood); m.r(155, 43, 48, 8, C.k).r(156, 44, 46, 6, C.s2).r(156, 44, 46, 1, C.s); m.r(196, 12, 2, 26, C.k); box(m, 192, 5, 10, 18, C.k2, C.k3, C.k); m.r(195, 8, 4, 4, '#4a2b33').r(195, 15, 4, 4, '#1f3d33') })
    + off(all(m => m.r(180, 38, 8, 3, '#6db4e4').r(178, 38, 2, 3, C.r).r(188, 38, 2, 3, C.r)) + `<g class="px-blink">${all(m => m.r(194, 7, 6, 6, C.r2).r(195, 8, 4, 4, '#ff6a55'))}</g>`) + on(all(m => m.r(194, 14, 6, 6, C.mint2).r(195, 15, 4, 4, '#b8ffd8')))
    + `<g class="px-run-cart">${all(m => { m.r(157, 23, 21, 11, C.k).r(158, 24, 19, 9, C.r).r(158, 24, 19, 1, '#ff9684').r(158, 31, 19, 2, C.r2).r(156, 22, 23, 2, C.k); crate(m, 159, 13, 9, C.gold); crate(m, 169, 15, 7, C.mint); for (const x of [159, 171]) m.r(x, 33, 5, 5, C.k).r(x + 1, 34, 3, 3, C.s).s(x + 2, 35, C.k) })}</g>`,
  log: all(m => { box(m, 157, 40, 44, 11, C.wood, '#9a6238', C.wood2); box(m, 159, 17, 40, 23, '#dfe6ec', '#ffffff', C.s2); m.r(164, 13, 30, 5, C.k).r(165, 14, 28, 2, C.k3).r(162, 26, 34, 4, C.k).r(189, 20, 5, 2, C.s2) })
    + off(all(m => m.sp(163, 27, ['w.wwwwwwwwwwwwwwwwwwwwwwwwww.w', 'wwwwwwswwwwwwwsswwwwwwwsswwwww', '.wwsswwwwwwwwwwwwwwwsswwwwwww.', 'www.wwwwwwsswwwwwwwwwwww.wwwww', '.w...wwwwwwwwwww.wwwwww....ww.', '......www.wwwww....www........', '..........www.................'], { w: C.w, s: C.s2 }).r(170, 6, 14, 8, C.w).r(172, 8, 9, 1, C.s2).r(172, 10, 7, 1, C.s2).r(184, 8, 3, 6, C.w)) + `<g class="px-blink">${all(m => m.r(162, 20, 3, 3, C.r))}</g>`)
    + on(all(m => m.r(162, 20, 3, 3, C.mint2)) + `<svg x="166" y="28" width="26" height="22" viewBox="0 0 26 22"><g class="px-paper">${px(26, 44, m => { m.r(0, 0, 26, 44, C.w); for (let i = 0; i < 11; i++) m.r(3, 2 + i * 4, [16, 11, 19, 13][i % 4]!, 1, i % 4 === 2 ? C.r : C.s2).s(1, 2 + i * 4, C.tan).s(24, 2 + i * 4, C.tan) }, 0, -18)}</g></svg>` + all(m => m.r(163, 50, 29, 2, C.w).r(160, 52, 28, 2, '#e3d5b0').r(163, 52, 20, 1, C.s2))),
}
const spokes = (turn: boolean) => all(m => { if (turn) m.line(169, 21, 183, 35, C.k, 3).line(183, 21, 169, 35, C.k, 3); else m.r(175, 18, 3, 21, C.k).r(166, 27, 21, 3, C.k); m.r(173, 25, 7, 7, C.k) })
const VAULT = all(m => { m.r(160, 49, 7, 3, C.k).r(191, 49, 7, 3, C.k); box(m, 157, 7, 44, 43, C.k3, C.s, C.k2); m.r(161, 11, 36, 35, C.k2).disc(176, 28, 13, C.k).disc(176, 28, 11, C.s2).disc(176, 28, 10, C.k3) })
  + `<g class="px-run-wheel">${spokes(false)}</g><g class="px-run-wheel px-b" opacity="0">${spokes(true)}</g>` + off(all(m => m.r(175, 27, 3, 3, C.r).line(163, 12, 168, 17, C.k).line(168, 17, 165, 20, C.k))) + on(all(m => m.r(174, 26, 5, 5, C.mint2).r(175, 27, 3, 3, '#b8ffd8')))

// ---- hero, console, effects --------------------------------------------------------------------
const INK = { h: C.hair, f: C.skin, k: C.k, r: C.r, d: C.r2, b: C.navy, B: '#3f4c8c', g: C.gold, c: '#e0a878', n: '#2f3a5e', m: '#b5654a', o: C.k2 }
const HERO = px(16, 28, m => m.sp(0, 0, ['....hhhhhh......', '..hhhhhhhhh.....', '..hhhhhhhhhh....', '..hhhhhhffhh....', '..hhhhffffff....', '..hhfffkffkf....', '..hccffkffkf....', '..hcfffffffff...', '...cffffffff....', '....cfffmmf.....', '.....cffff......', '...gggggggg.....', '.BBgrrrrrrgr....', 'Bbbrrrrrrrrr....', 'Bbbrrrrrrrr.....', 'Bbbrrrrrrrr.....', 'Bbbrrrrrrrr.....', '.bbrrrrrrrr.....', '...drrrrrrd.....', '...ddrrrrdd.....', '...nnnnnnnn.....', '...nnnnnnnn.....', '...nnn..nnn.....', '...nnn..nnn.....', '...nnn..nnn.....', '...ooo..ooo.....', '...oooo.oooo....'], INK))
const hero = put(121, 25, `<g data-p="hero"><g class="px-hero">${HERO}<g data-p="arm">${px(18, 20, m => m.r(8, 14, 5, 3, C.r2).r(13, 14, 3, 3, C.skin))}</g><g class="px-cheer">${px(22, 20, m => m.r(0, 5, 2, 8, C.r2).r(0, 2, 2, 3, C.skin).r(12, 5, 2, 8, C.r2).r(12, 2, 2, 3, C.skin), -1, -1)}</g></g></g>`)
const desk = all(m => m.r(145, 36, 3, 14, C.k).r(142, 50, 9, 2, C.k).r(138, 35, 13, 2, C.k).r(139, 34, 10, 1, C.s).r(145, 20, 11, 11, C.k).r(150, 31, 2, 4, C.k).r(146, 21, 9, 8, '#1c4a44').r(150, 52, 8, 1, C.k)) + `<g data-p="screen">${all(m => m.r(146, 21, 9, 8, C.mint).r(147, 23, 5, 1, C.k2).r(147, 25, 7, 1, C.k2).r(147, 27, 3, 1, C.k2))}</g>`
const bit = (f: string, s = 3) => px(s, s, m => m.r(0, 0, s, s, f), -s >> 1, -s >> 1)
const star = px(7, 7, m => m.sp(0, 0, ['...w...', '...w...', '..wgw..', 'wwgggww', '..wgw..', '...w...', '...w...'], { w: '#ffffff', g: C.gold }), -3, -3)
const rnd = seeded(9)
const effects = put(146, 18, times(3, i => put(i * 5 - 2, -(i % 2) * 3, `<g data-p="tap">${bit([C.gold, C.r, C.mint][i]!)}</g>`)))
  + put(178, 22, times(8, i => { const a = (i / 8) * 6.283; return put(Math.round(Math.cos(a) * 13), Math.round(Math.sin(a) * 11), `<g data-p="spark" class="px-hide">${i % 2 ? bit(C.win, 2) : star}</g>`) }))
  + put(126, 20, `<g data-p="hmm" class="px-hide">${px(13, 11, m => m.r(1, 0, 11, 9, C.k).r(0, 1, 13, 7, C.k).r(1, 1, 11, 7, C.w).r(3, 8, 3, 2, C.k).r(4, 7, 1, 2, C.w).r(3, 4, 1, 1, C.k).r(6, 4, 1, 1, C.k).r(9, 4, 1, 1, C.k), -3, -10)}</g>`)
  + put(176, 30, times(26, i => `<g data-p="party" class="px-hide" style="--x:${Math.round(Math.cos(i * 2.4) * (30 + rnd() * 46))}px;--y:${-Math.round(8 + rnd() * 26)}px">${i % 4 === 0 ? star : bit([C.gold, C.r, '#ffffff', C.mint, C.b3][i % 5]!, i % 2 ? 3 : 2)}</g>`))

const pool = px(W, H, m => { for (let y = 0; y < H; y++) for (let x = 90; x < 232; x++) { const d = Math.hypot((x - 160) / (26 + y * 0.75), (y - 30) / 60); if (d < 0.62 || (d < 0.82 && (x + y) % 2 === 0) || (d < 1 && x % 2 === 0 && y % 2 === 0)) m.s(x, y, '#ffe38a') } })
const use = (id: string) => `<g id="px-room-${id}">`

export const stripArt = (id: RegionId) => `${use(id)}${ROOM[id] ?? hall(id)}</g><use href="#px-room-${id}" x="-320"/><use href="#px-room-${id}" x="320"/>
  <g class="px-night"><rect x="-330" width="980" height="62" fill="#14183a"/></g><g class="px-pool"><g opacity=".2">${pool}</g></g>
  <g data-p="burst" class="px-hide"><rect x="-330" width="980" height="62" fill="#fff6c8"/></g>
  <g data-p="device">${DEVICE[id] ?? VAULT}${id === 'home' ? lamps(161, 43, 7) : id === 'tmp' ? lamps(160, 43, 7) : id === 'nvim' ? lamps(160, 44, 7) : id === 'motions' ? lamps(159, 44, 7) : id === 'log' ? lamps(160, 43, 7) : lamps(193, 11, 0, 6)}</g>
  ${desk}${hero}${put(212, 50, `<g class="px-hopper">${frames(BIRD, ' px-slow')}</g>`)}${effects}`
