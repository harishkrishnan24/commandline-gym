/** A tiny pixel canvas that turns into SVG paths: one path per colour, runs merged. */
export type Ink = string | null
export class Px {
  readonly w: number
  readonly h: number
  readonly d: Ink[]
  constructor(w: number, h: number, bg: Ink = null) { this.w = w; this.h = h; this.d = Array<Ink>(w * h).fill(bg) }
  at(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x]! : null }
  s(x: number, y: number, c: Ink) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this }
  r(x: number, y: number, w: number, h: number, c: Ink) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.s(x + i, y + j, c); return this }
  /** Rows of letters, "." is clear. */
  sp(x: number, y: number, rows: string[], ink: Record<string, string>) { rows.forEach((l, j) => [...l].forEach((ch, i) => { if (ch !== '.') this.s(x + i, y + j, ink[ch]!) })); return this }
  disc(x: number, y: number, q: number, c: Ink) { for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) if (i * i + j * j <= q * q + q * 0.6) this.s(x + i, y + j, c); return this }
  line(x: number, y: number, a: number, b: number, c: Ink, t = 1) { const n = Math.max(Math.abs(a - x), Math.abs(b - y), 1); for (let i = 0; i <= n; i++) this.r(Math.round(x + ((a - x) * i) / n), Math.round(y + ((b - y) * i) / n), t, t, c); return this }
  svg() {
    const by: Record<string, string> = {}
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w;) {
      const c = this.d[y * this.w + x]
      let n = 1
      while (x + n < this.w && this.d[y * this.w + x + n] === c) n++
      if (c) by[c] = (by[c] ?? '') + `M${x} ${y}h${n}v1h-${n}z`
      x += n
    }
    return Object.entries(by).map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('')
  }
}
/** Draw on a fresh canvas and place the result. Coordinates may start below zero via ox, oy. */
export const px = (w: number, h: number, draw: (m: Px) => void, ox = 0, oy = 0) => {
  const m = new Px(w, h)
  draw(m)
  return ox || oy ? `<g transform="translate(${ox} ${oy})">${m.svg()}</g>` : m.svg()
}
/** Two or more frames, flipped by css. Only the first shows at rest. */
export const frames = (list: string[], more = '') => list.map((f, i) => `<g class="px-f px-f${i + 1}of${list.length}${more}"${i ? ' opacity="0"' : ''}>${f}</g>`).join('')

export const C = {
  sea: '#2f7fc1', sea2: '#4b9ad6', sea3: '#8cc9ee', deep: '#286fae', g: '#3fa35a', g2: '#58b96a', g3: '#2c7d48', cl: '#1f5a3c', cl2: '#174432', gold: '#f2c14b', gold2: '#c98f2b',
  k: '#20222e', k2: '#343849', k3: '#50566b', w: '#fff6e0', r: '#e4523f', r2: '#b53626', o: '#f08a3c', o2: '#c4642a', b: '#3350a8', b2: '#5577d6', b3: '#86a5f0', s: '#c9d2dc', s2: '#97a3b3', pin: '#dfe6ec',
  win: '#ffe38a', wood: '#7a4a2a', wood2: '#5e3720', tan: '#e8c48f', v: '#7a3fa0', v2: '#5b2c7d', mint: '#8fe0b0', mint2: '#4fae82', skin: '#f5c79a', hair: '#3a2030', navy: '#2a3566', pink: '#f0a0a8',
} as const

const INK = { h: C.hair, f: C.skin, k: C.k, r: C.r, d: C.r2, b: C.navy, g: C.gold, c: '#e0a878' }
const body = ['...hhhhh....', '..hhhhhhh...', '..hhhffff...', '..hhfkffk...', '..hcfffff...', '...cffff....', '..gggggg....', '.brrrrrrr...', '.brrrrrrrf..', '.brrrrrrf...', '..rrrrrr....', '..drrrdd....']
export const HERO = [
  [...body, '..bb..bb....', '..bb..bb....', '..kk..kkk...'],
  [...body, '...bbbb.....', '..bb..bb....', '..kk...kk...'],
  ['............', ...body, '...bbb......', '...kkk......'],
].map(rows => px(12, 15, m => m.sp(0, 0, rows, INK), -6, -15))
export const BIRD = [['....bb..', 'b..bbkby', '.bbdbbb.', '..bdww..', '...k.k..'], ['....bb..', 'bd.bbkby', '.bddbbb.', '..bbww..', '...k.k..']]
  .map(rows => px(8, 5, m => m.sp(0, 0, rows, { b: '#a8714a', d: '#7c5032', k: C.k, y: C.gold, w: C.w }), -4, -5))
