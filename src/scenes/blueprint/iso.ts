/** Isometric drawing kit. x runs right and down, y runs left and down, z is up. Everything is drawn in ink on colour, and wire() turns it into white lines. */
import { circ, mix, oval, times } from '../night/kit.tsx'
import type { Pt } from '../night/kit.tsx'

export const INK = '#0d2a5c', BG = '#1c4fa0', LINE = '#dbe9ff', SOFT = '#7fa6e0', SUN = '#ffd23f', RED = '#ff6a4d', MINT = '#8fe3c8', WHITE = '#ffffff'
export const A = 0.866, K = 0.38
export type Tone = [top: string, left: string, right: string]
export const Y: Tone = [SUN, '#e0ac20', '#bd8a12'], R: Tone = [RED, '#d54c30', '#ad3822'], G: Tone = [MINT, '#5cbf9f', '#3f9c80'], W: Tone = [WHITE, '#cfdcf2', '#a9bfe4'], P: Tone = ['#eaf1ff', '#b9cdf0', '#94b0e0'], B: Tone = ['#8db8f5', '#5f93de', '#4676c2'], D: Tone = ['#31538f', '#1f3d75', '#17305f']
const n = (v: number) => String(Math.round(v * 10) / 10)
export const at = (x: number, y: number, z = 0): Pt => [(x - y) * A, (x + y) * K - z]
const p = (x: number, y: number, z = 0) => at(x, y, z).map(n).join(' ')
const pen = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`
export const poly = (pts: [number, number, number?][], f: string, more = '') => `<path ${pen} fill="${f}" d="M${pts.map(q => p(...q)).join('L')}Z" ${more}/>`
export const box = (x: number, y: number, z: number, w: number, d: number, h: number, [t, l, r]: Tone) =>
  poly([[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x, y + d, z]], l) + poly([[x + w, y, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x + w, y, z]], r) + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], t)
export const cyl = (x: number, y: number, z: number, q: number, h: number, [t, l, r]: Tone) => {
  const [cx, cy] = at(x, y, z), a = q * 1.2247, b = q * 0.537
  return `<path ${pen} fill="${l}" d="M${n(cx - a)} ${n(cy - h)}V${n(cy)}A${n(a)} ${n(b)} 0 0 0 ${n(cx + a)} ${n(cy)}V${n(cy - h)}Z"/><path fill="${r}" d="M${n(cx + a * 0.25)} ${n(cy - h + b)}V${n(cy + b * 0.96)}A${n(a)} ${n(b)} 0 0 0 ${n(cx + a - 0.8)} ${n(cy)}V${n(cy - h)}Z"/><ellipse ${pen} fill="${t}" cx="${n(cx)}" cy="${n(cy - h)}" rx="${n(a)}" ry="${n(b)}"/>`
}
export const wire3 = (pts: [number, number, number?][], w = 1.6, c = INK, more = '') => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${pts.map(q => p(...q)).join('L')}" ${more}/>`
export const spot = (x: number, y: number, z: number, q: number, f: string) => { const [a, b] = at(x, y, z); return oval(a, b, q * 1.2247, q * 0.537, f, pen) }
export const ball = (x: number, y: number, z: number, q: number, f: string) => { const [a, b] = at(x, y, z); return circ(a, b, q, f, pen) }
/** Put flat art on the ground plane, on a wall facing left, or on a wall facing right. */
export const floor = (x: number, y: number, z: number, inner: string) => `<g transform="translate(${p(x, y, z)}) matrix(${A} ${K} ${-A} ${K} 0 0)">${inner}</g>`
export const left = (x: number, y: number, z: number, inner: string) => `<g transform="translate(${p(x, y, z)}) matrix(${A} ${K} 0 1 0 0)">${inner}</g>`
export const right = (x: number, y: number, z: number, inner: string) => `<g transform="translate(${p(x, y, z)}) matrix(${A} ${-K} 0 1 0 0)">${inner}</g>`
export const stand = (x: number, y: number, z: number, inner: string) => `<g transform="translate(${p(x, y, z)})">${inner}</g>`
export const anim = (name: string, inner: string, style = '') => `<g class="${name}"${style ? ` style="${style}"` : ''}>${inner}</g>`
export const letter = (x: number, y: number, t: string, size = 13, f: string = INK) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="700" font-family="Saira Semi Condensed, sans-serif" fill="${f}">${t}</text>`

/** The outline drawing: paper-blue faces, white lines, nothing that moves. */
export const wire = (s: string) => s.replace(/ class="[^"]*"/g, '').replace(/stroke="#[0-9a-f]{6}"/gi, 'stroke="#c4dafc"').replace(/fill="(#[0-9a-f]{6})"/gi, (_, f: string) => `fill="${f.toLowerCase() === INK ? '#153f86' : BG}"`).replace(/<text[^>]*>[^<]*<\/text>/g, '')

/** Work in progress: white lines, colours only just coming through the paper. */
export const tint = (s: string) => s.replace(/ class="[^"]*"/g, '').replace(/stroke="#[0-9a-f]{6}"/gi, 'stroke="#eaf2ff"').replace(/fill="(#[0-9a-f]{6})"/gi, (_, f: string) => `fill="${mix(f.toLowerCase() === INK ? '#0a2350' : f, '#1f56ab', 0.62)}"`)

export const gear = (q: number, teeth: number, tone: Tone, h: number, name: string) => {
  const flat = (f: string, detail: boolean) => `<g class="${name}">` + `<path ${pen} vector-effect="non-scaling-stroke" fill="${f}" d="${times(teeth, i => { const a = (i / teeth) * 6.2832, s = 6.2832 / teeth, v = (t: number, k: number) => `${n(Math.cos(a + s * t) * k)} ${n(Math.sin(a + s * t) * k)}`; return `${i ? 'L' : 'M'}${v(0, q)}L${v(0.12, q * 1.22)}L${v(0.42, q * 1.22)}L${v(0.54, q)}` })}Z"/>` + (detail ? times(5, i => `<circle ${pen} cx="${n(q * 0.56)}" r="${n(q * 0.17)}" fill="${tone[2]}" transform="rotate(${i * 72})"/>`) + `<circle ${pen} r="${n(q * 0.22)}" fill="${INK}"/>` : '') + '</g>'
  return (x: number, y: number, z: number) => times(Math.ceil(h / 2), i => floor(x, y, z + i * 2, flat(tone[1], false))) + floor(x, y, z + h, flat(tone[0], true))
}
