/** The island: two compositions, wide for desktops and tall for phones, both drawn from region positions and trace routes. */
import type { RegionId } from '../../game/types.ts'
import type { Pt } from '../night/kit.tsx'
import { far, seeded, walk } from '../night/kit.tsx'
import { C, Px, px } from './px.ts'

export interface World { key: 'w' | 't'; W: number; H: number; at: Record<RegionId, Pt>; roads: [RegionId, RegionId, Pt[]][]; inside: (x: number, y: number) => number; trees: Pt[]; logs: Pt[]; fins: Pt; pond: Pt }
const blob = (cx: number, cy: number, a: number, b: number) => (x: number, y: number) => { const t = Math.atan2((y - cy) / b, (x - cx) / a); return Math.hypot((x - cx) / a, (y - cy) / b) / (1 + 0.045 * Math.sin(t * 5) + 0.035 * Math.sin(t * 9 + 1) + 0.02 * Math.sin(t * 17)) }

export const WIDE: World = {
  key: 'w', W: 320, H: 212, inside: blob(160, 102, 146, 89), fins: [36, 46], pond: [284, 100],
  at: { home: [70, 152], tmp: [132, 172], nvim: [196, 164], motions: [256, 146], log: [62, 104], etc: [126, 114], proc: [190, 106], bin: [124, 60], root: [226, 68] },
  roads: [
    ['home', 'tmp', [[70, 156], [90, 176], [132, 176]]], ['tmp', 'nvim', [[132, 176], [158, 176], [166, 168], [196, 168]]], ['nvim', 'motions', [[196, 168], [226, 168], [244, 150], [256, 150]]],
    ['motions', 'proc', [[256, 150], [230, 150], [222, 142], [222, 110], [190, 110]]], ['proc', 'etc', [[190, 110], [160, 110], [152, 118], [126, 118]]], ['etc', 'log', [[126, 118], [96, 118], [86, 108], [62, 108]]],
    ['etc', 'bin', [[126, 118], [96, 118], [96, 72], [104, 64], [124, 64]]], ['bin', 'root', [[124, 64], [156, 64], [164, 72], [226, 72]]], ['log', 'home', [[62, 108], [38, 108], [32, 114], [32, 148], [40, 156], [70, 156]]],
  ],
  trees: [[46, 74], [56, 66], [150, 34], [160, 40], [172, 30], [266, 84], [274, 92], [160, 86], [168, 92], [286, 120], [290, 132], [108, 136], [100, 142], [162, 146], [170, 140], [228, 128], [24, 128], [20, 118], [282, 150], [92, 38], [84, 46], [270, 60], [276, 68]],
  logs: [[106, 184], [214, 178], [52, 168], [172, 182], [146, 90]],
}
export const TALL: World = {
  key: 't', W: 150, H: 322, inside: blob(75, 168, 73, 152), fins: [110, 64], pond: [75, 262],
  at: { home: [40, 276], tmp: [104, 298], nvim: [108, 240], motions: [40, 218], log: [38, 160], etc: [108, 182], proc: [110, 124], bin: [42, 102], root: [75, 60] },
  roads: [
    ['home', 'tmp', [[40, 280], [62, 302], [104, 302]]], ['tmp', 'nvim', [[104, 302], [130, 302], [136, 296], [136, 250], [130, 244], [108, 244]]], ['nvim', 'motions', [[108, 244], [84, 244], [62, 222], [40, 222]]],
    ['motions', 'log', [[40, 222], [18, 222], [12, 216], [12, 170], [18, 164], [38, 164]]], ['log', 'etc', [[38, 164], [62, 164], [84, 186], [108, 186]]], ['etc', 'proc', [[108, 186], [132, 186], [138, 180], [138, 134], [132, 128], [110, 128]]],
    ['proc', 'bin', [[110, 128], [86, 128], [64, 106], [42, 106]]], ['bin', 'root', [[42, 106], [20, 106], [16, 102], [16, 74], [26, 64], [75, 64]]],
  ],
  trees: [[70, 200], [76, 206], [72, 142], [66, 148], [136, 210], [10, 132], [132, 92], [124, 98], [76, 84], [70, 90], [14, 246], [20, 252], [134, 158], [72, 228]],
  logs: [[18, 294], [64, 312], [66, 176], [64, 118]],
}

const ids = (w: World) => Object.keys(w.at) as RegionId[]
/** Which region a spot of land belongs to. A little noise keeps the borders from looking ruled. */
const owner = (w: World, x: number, y: number) => {
  let best: RegionId = 'home', d = 1e9
  for (const id of ids(w)) { const [a, b] = w.at[id], v = far([x, y], [a, b - 14]) + Math.sin(x * 0.17 + b) * 4 + Math.sin(y * 0.23 + a) * 4 + (((x * 7 + y * 13) ^ (x * 3)) % 7) * 0.9; if (v < d) { d = v; best = id } }
  return best
}
export const sea = (w: World) => px(w.W, w.H, m => {
  m.r(0, 0, w.W, w.H, C.sea)
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) { const d = w.inside(x, y - 4); if (d < 1.16 && ((x + y) & 1 || d < 1.1)) m.s(x, y, '#3b8fd0'); else if (d > 1.55 && (x * 3 + y * 5) % 7 === 0) m.s(x, y, C.deep) }
})
export const waves = (w: World, set: number) => px(w.W, w.H, m => {
  const rnd = seeded(set * 17 + 3)
  for (let i = 0; i < w.W * w.H / 620; i++) { const x = rnd() * w.W | 0, y = rnd() * w.H | 0; if (w.inside(x, y - 6) > 1.12) m.r(x, y, 4 + (i % 4), 1, i % 3 ? C.sea2 : C.sea3).r(x + 2, y - 1, 2, 1, i % 3 ? C.sea2 : C.sea3) }
})
const DEPTH = 9
const land = (w: World) => (x: number, y: number) => y >= 0 && w.inside(x, y) < 1
export const foam = (w: World, k: number) => px(w.W, w.H, m => {
  const on = land(w), cliff = (x: number, y: number) => { for (let i = 0; i <= DEPTH; i++) if (on(x, y - i)) return true; return false }
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (!cliff(x, y) && (cliff(x - 1 - k, y) || cliff(x + 1 + k, y) || cliff(x, y - 1 - k) || cliff(x, y + 1 + k)) && (k === 0 || (x * 5 + y * 3) % 7 < 3)) m.s(x, y, k ? C.sea3 : '#d4effc')
})
export const island = (w: World) => px(w.W, w.H, m => {
  const on = land(w), rnd = seeded(5)
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (on(x, y)) {
    const e = w.inside(x, y)
    m.s(x, y, e > 0.975 ? C.g2 : (x * 7 + y * 13) % 29 === 0 ? C.g2 : (x * 5 + y * 3) % 37 === 0 ? C.g3 : C.g)
    for (let k = 1; k <= DEPTH; k++) if (!on(x, y + k)) m.s(x, y + k, k < 2 ? C.g3 : k < 6 ? (x % 5 === 0 ? C.g3 : C.cl) : C.cl2)
  }
  // fine copper under the grass, with plated holes at the ends
  for (let i = 0; i < w.W * w.H / 1150; i++) {
    let x = rnd() * w.W | 0, y = rnd() * w.H | 0
    const gold = i % 4 === 0
    for (let k = 0; k < 3; k++) { const dx = [1, 0, 1, -1][(rnd() * 4) | 0]!, dy = [0, 1, 1, 1][(rnd() * 4) | 0]!, n = 4 + rnd() * 12 | 0; for (let j = 0; j < n; j++) { if (w.inside(x, y) < 0.94) m.s(x, y, C.g3); x += dx; y += dy } }
    if (w.inside(x, y) < 0.93) m.r(x - 1, y - 1, 3, 3, gold ? C.gold2 : C.g3).s(x, y, C.cl2)
  }
  const [fx, fy] = w.fins // heat-sink hills
  for (let i = 0; i < 6; i++) { const h = [9, 14, 18, 17, 12, 8][i]!, x = fx + i * 5; if (w.inside(x, fy) < 1) m.r(x - 1, fy + 1, 7, 2, C.cl).r(x, fy - h, 4, h + 1, C.k).r(x + 1, fy - h + 1, 2, h, C.s2).r(x + 1, fy - h + 1, 1, h, C.s).r(x + 1, fy - h + 1, 2, 2, '#ffffff') }
  const [a, b] = w.pond; for (let y = -6; y <= 6; y++) for (let x = -14; x <= 14; x++) { const d = Math.hypot(x / 13, y / 5.5); if (d < 1.12) m.s(a + x, b + y, d > 0.95 ? C.cl : d > 0.78 ? '#8fa3b8' : C.s) }
  m.r(a - 6, b - 2, 6, 1, '#ffffff').r(a + 2, b + 1, 5, 1, '#ffffff')
  for (const [x, y] of w.logs) m.r(x, y + 4, 14, 1, C.cl).r(x - 1, y + 1, 16, 1, C.s).r(x + 2, y - 1, 10, 5, C.tan).r(x + 2, y - 1, 10, 1, '#fff0cf').r(x + 4, y - 1, 1, 5, C.r).r(x + 6, y - 1, 1, 5, C.k).r(x + 8, y - 1, 1, 5, C.gold2)
  for (const [i, [x, y]] of w.trees.entries()) { const [p, q, t] = i % 3 ? [C.b, '#26408a', C.b2] : [C.v, C.v2, '#a86fd0']; if (w.inside(x, y) < 0.97) m.r(x - 1, y + 1, 9, 2, C.cl).r(x, y - 9, 7, 11, C.k).r(x + 1, y - 8, 5, 9, p).r(x + 4, y - 8, 2, 9, q).r(x + 1, y - 8, 1, 9, t).r(x, y - 10, 7, 2, C.s).r(x + 1, y - 11, 5, 1, '#ffffff').r(x + 2, y - 4, 1, 2, '#ffffff') }
  for (let i = 0; i < w.W * w.H / 900; i++) { const x = rnd() * w.W | 0, y = rnd() * w.H | 0; if (w.inside(x, y) < 0.9 && m.at(x, y) === C.g) m.s(x, y - 1, [C.r, C.gold, '#ffffff', C.pink][i % 4]!).s(x, y, C.cl) }
})
/** One shadow for each territory. It lifts as the region comes back. */
export const shade = (w: World) => {
  const by = Object.fromEntries(ids(w).map(id => [id, new Px(w.W, w.H)])) as Record<RegionId, Px>, on = land(w)
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) { let hit = false; for (let k = 0; k <= DEPTH && !hit; k++) hit = on(x, y - k); if (hit) by[owner(w, x, y)]!.s(x, y, '#14183a') }
  return Object.fromEntries(ids(w).map(id => [id, by[id]!.svg()])) as Record<RegionId, string>
}
export const road = (w: World, pts: Pt[], lit: boolean) => px(w.W, w.H, m => {
  const each = (f: (x: number, y: number) => void) => { for (let i = 1; i < pts.length; i++) { let [x, y] = pts[i - 1]!; const [a, b] = pts[i]!; for (;;) { f(x, y); if (x === a && y === b) break; x += Math.sign(a - x); y += Math.sign(b - y) } } }
  each((x, y) => m.r(x - 2, y - 1, 5, 5, lit ? C.gold2 : C.cl2))
  each((x, y) => m.r(x - 1, y - 1, 3, 3, lit ? C.gold : C.cl))
  if (lit) each((x, y) => { if ((x + y) % 6 === 0) m.s(x, y, '#ffe9a6') })
})

export const way = (w: World) => (a: RegionId, b: RegionId): Pt[] => {
  const stops = walk(w.roads.map(([p, q]) => [p, q]), a, b) as RegionId[], out: Pt[] = []
  stops.slice(1).forEach((s, i) => { const from = stops[i]!, r = w.roads.find(([p, q]) => (p === from && q === s) || (p === s && q === from))!; out.push(...(r[0] === from ? r[2] : [...r[2]].reverse()).slice(i ? 1 : 0)) })
  return out.length ? out : [w.at[a], w.at[b]]
}
