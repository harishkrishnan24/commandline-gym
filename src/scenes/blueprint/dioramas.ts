/** One small machine for each directory, on a tile from -76 to 76 in x and y. Kept low at the back so the plate above never hides it. */
import type { RegionId } from '../../game/types.ts'
import { circ, line, oval, path, rect, times } from '../night/kit.tsx'
import { B, D, G, INK, MINT, P, R, RED, SUN, W, WHITE, Y, anim, at, ball, box, cyl, floor, gear, left, letter, poly, right, spot, stand, wire3 } from './iso.ts'

const pen = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`
const steam = (late: number) => anim('bp-steam', line('M0 0q-4-5 0-9t0-9', '#9db6e0', 2.2), `animation-delay:${late}s`)
const crate = (x: number, y: number, z: number, s: number, t: typeof Y) => box(x, y, z, s, s, s * 0.8, t) + poly([[x + s * 0.4, y, z + s * 0.8], [x + s * 0.6, y, z + s * 0.8], [x + s * 0.6, y + s, z + s * 0.8], [x + s * 0.4, y + s, z + s * 0.8]], WHITE) + poly([[x + s * 0.4, y + s, z + s * 0.8], [x + s * 0.6, y + s, z + s * 0.8], [x + s * 0.6, y + s, z + s * 0.45], [x + s * 0.4, y + s, z + s * 0.45]], WHITE)
export const cat = `${anim('bp-tail', line('M-15-3C-24-3-26-11-20-14', INK, 6) + line('M-15-3C-24-3-26-11-20-14', RED, 3.2))}${anim('bp-breathe', path('M-18 0C-20-13-8-18 2-17C12-16 18-10 17 0Z', RED, pen) + line('M-8-15l-2 6M-1-17l-1 7M6-16l0 6', INK, 1.5))}${path('M6-1C3-10 8-14 13-14L14-19L18-15L23-19L24-13C28-9 27-1 21 0Z', '#ff8a70', pen)}${line('M11-7q2 2 4 0M18-7q2 2 4 0', INK, 1.5)}`

const home = poly([[-20, 20], [60, 20], [60, 66], [-20, 66]], '#ffc9bc') + poly([[-12, 28], [52, 28], [52, 58], [-12, 58]], WHITE)
  + box(-70, -62, 0, 34, 24, 26, B) + times(2, i => left(-66, -38, 22 - i * 12, rect(0, 0, 26, 9, '#cfe0fa', 1, pen) + circ(13, 4.5, 1.5, INK)))
  + cyl(-53, -50, 26, 6, 2, D) + stand(-53, -50, 28, line('M0 0V-14', INK, 2) + path('M-10-10L-5-22H5L10-10Z', SUN, pen))
  + box(-26, -62, 5, 8, 28, 18, Y) + box(54, -62, 5, 8, 28, 18, Y) + box(-30, -68, 23, 96, 38, 5, Y)
  + box(-4, -60, 28, 44, 12, 5, W) + box(-4, -60, 33, 44, 12, 32, W) + left(0, -48, 61, rect(0, 0, 36, 24, '#1d4a5c', 2, pen) + anim('bp-flicker', rect(0, 0, 36, 24, MINT, 2, pen) + line('M5 7h12M5 12h22M5 17h9', '#1f6b57', 2)))
  + cyl(54, -46, 28, 5, 9, R) + stand(54, -46, 42, steam(0)) + stand(58, -46, 42, steam(-1.3))
  + box(-72, 2, 0, 42, 70, 8, Y) + box(-72, 2, 8, 42, 70, 7, W) + box(-73, 28, 13, 44, 45, 5, R) + box(-68, 6, 15, 30, 16, 5, W) + box(-74, -2, 0, 46, 5, 26, Y)
  + cyl(18, -12, 0, 10, 14, R) + spot(18, -12, 14, 8, '#ffb9a8')

const tmp = crate(-70, -70, 0, 38, Y) + crate(-28, -70, 0, 32, R) + crate(-66, -66, 30, 26, W) + crate(10, -68, 0, 26, G) + stand(-12, -52, 26, cat) + anim('bp-zzz', stand(8, -70, 56, letter(0, 0, 'z', 16, WHITE)))
  + box(-74, 2, 0, 138, 30, 12, B) + times(9, i => floor(-66 + i * 15, 4, 12, rect(0, 0, 4, 26, '#31538f', 1)))
  + times(3, i => anim('bp-belt', crate(-70, 7, 12, 20, [Y, R, W][i]!), `animation-delay:${-i * 2.4}s`))
  + box(58, -6, 0, 18, 46, 34, D) + right(76, 34, 26, rect(0, 0, 34, 14, INK, 2) + anim('bp-blink', circ(7, 7, 3, MINT)) + circ(17, 7, 3, SUN) + circ(27, 7, 3, RED)) + left(60, 40, 22, rect(1, 0, 12, 20, INK, 1))
  + crate(-40, 46, 0, 24, R) + crate(-8, 50, 0, 18, Y)

const cap = (x: number, y: number, s: number, t: typeof Y, l: string, late: number) => box(x - 1, y - 1, 9, s + 2, s + 2, 1, D) + anim('bp-key', box(x, y, 10, s, s, 9, t) + floor(x + s / 2, y + s / 2, 19, letter(0, 5, l, 15)), `animation-delay:${late}s`)
const nvim = box(-28, -74, 0, 60, 16, 6, D) + box(-50, -74, 6, 104, 12, 40, W) + left(-44, -62, 42, rect(0, 0, 92, 30, '#14315f', 2, pen) + line('M6 7h26M6 14h44M6 21h18', MINT, 2.4) + line('M40 7h14M58 14h16', SUN, 2.4) + anim('bp-blink', rect(28, 18, 5, 7, SUN)))
  + box(-76, -36, 0, 152, 100, 9, P)
  + [['h', W], ['j', W], ['k', W], ['l', W], ['i', R]].map(([l, t], i) => cap(-70 + i * 29, -30, 24, t as typeof W, String(l), i * 0.35)).join('')
  + [['d', R], ['w', Y], ['b', Y], ['x', W], ['u', G]].map(([l, t], i) => cap(-70 + i * 29, 0, 24, t as typeof W, String(l), 1.8 + i * 0.3)).join('')
  + cap(-70, 30, 24, W, ':', 3.1) + box(-41, 29, 9, 84, 26, 1, D) + anim('bp-key', box(-40, 30, 10, 82, 24, 9, G), 'animation-delay:2.4s') + cap(46, 30, 24, B, '/', 3.5)

const sign = (x: number, y: number, t: string, f: string) => stand(x, y, 0, line('M0 0V-26', INK, 3) + rect(-11, -46, 22, 20, f, 3, pen) + letter(0, -31, t, 16))
const loop: [number, number][] = [[-52, -46], [46, -46], [58, -34], [58, 34], [46, 46], [-52, 46], [-64, 34], [-64, -34]]
const ring = (k: number) => loop.map(([x, y]) => [x * k + 3 * (1 - k), y * k] as [number, number])
export const LOOP = [...loop, loop[0]!].map(([x, y]) => at(x, y, 5))
const motions = times(26, i => { const t = (i / 26) * 6.283, x = Math.max(-62, Math.min(56, Math.cos(t) * 84 - 3)), y = Math.max(-44, Math.min(44, Math.sin(t) * 66)), v = Math.abs(y) > 43.9; return v ? floor(x - 2, y - 8, 0, rect(0, 0, 5, 17, '#b98a3a')) : floor(x - 8, y - 2, 0, rect(0, 0, 17, 5, '#b98a3a')) })
  + poly(ring(1.07), 'none') + poly(ring(0.9), 'none')
  + sign(-34, -66, 'w', WHITE) + sign(8, -66, 'e', SUN) + sign(50, -66, '$', MINT)
  + box(-30, -14, 0, 56, 28, 12, G) + box(-26, -10, 12, 48, 20, 18, W) + poly([[-32, -16, 30], [28, -16, 30], [28, 0, 40], [-32, 0, 40]], RED) + poly([[-32, 16, 30], [28, 16, 30], [28, 0, 40], [-32, 0, 40]], '#ff8a70') + times(3, i => left(-20 + i * 14, 10, 25, rect(0, 0, 8, 9, SUN, 0, pen)))
  + sign(-76, 10, 'b', RED)
  + anim('bp-cart', box(-13, -9, 3, 26, 18, 11, R) + crate(-9, -7, 14, 13, Y) + ball(-8, 10, 3, 3.5, INK) + ball(8, 10, 3, 3.5, INK))

const log = times(3, i => { const x = -72 + i * 26; return box(x, -70, 0, 20, 34, 40, i === 1 ? B : P) + left(x + 3, -36, 35, times(5, j => rect(0, j * 6.5, 14, 4, j % 2 ? '#31538f' : INK, 1)) + times(5, j => anim('bp-blink', circ(11, j * 6.5 + 2, 1.4, [MINT, SUN, RED][(i + j) % 3]!), `animation-delay:${((i * 3 + j) % 5) * 0.4}s`))) })
  + box(4, -62, 0, 70, 46, 8, D) + box(4, -62, 8, 70, 46, 26, W) + poly([[14, -58, 34], [64, -58, 34], [64, -44, 34], [14, -44, 34]], '#31538f') + left(10, -16, 27, rect(0, 0, 58, 5, INK, 1)) + right(74, -22, 28, circ(8, 4, 2.5, MINT) + circ(16, 4, 2.5, SUN))
  + floor(14, -14, 1, rect(-2, -2, 54, 84, INK, 0, 'opacity=".25"')) + `${floor(14, -14, 4, `<svg width="50" height="80" viewBox="0 0 50 80">${anim('bp-paper', rect(0, -40, 50, 130, WHITE) + times(16, i => rect(7, -36 + i * 8, [30, 20, 35, 26][i % 4]!, 3, i % 4 === 2 ? RED : '#7f9fd4') + circ(3, -35 + i * 8, 1, '#a9bfe4') + circ(47, -35 + i * 8, 1, '#a9bfe4')))}</svg>` + `<path d="M0 0H50V80H0Z" fill="none" ${pen}/>`)}`
  + cyl(-50, 26, 0, 15, 20, W) + spot(-50, 26, 20, 6, '#31538f') + cyl(-26, 56, 0, 11, 16, W) + spot(-26, 56, 16, 4, '#31538f') + stand(-64, 62, 4, anim('bp-peer', line('M8 8L18 17', INK, 5) + circ(0, 0, 11, '#dff3ff', `stroke="${INK}" stroke-width="3.5"`) + line('M-5-4q4-4 8-2', WHITE, 2)))

const etc = box(-74, -70, 0, 40, 34, 44, B) + times(3, i => { const d = box(-71, -38, 30 - i * 13, 34, 4, 11, P) + left(-60, -34, 36 - i * 13, rect(0, 0, 12, 3, INK, 1)); return i === 1 ? anim('bp-drawer', d) : d })
  + box(-22, -72, 0, 92, 18, 40, D) + left(-18, -54, 36, [14, 42, 70].map((x, i) => circ(x, 15, 11, WHITE, pen) + `<g transform="translate(${x} 17)">${anim('bp-needle', line('M0 0V-9', RED, 2.5), `animation-delay:${-i * 1.1}s`)}</g>`).join(''))
  + box(-70, -18, 0, 140, 70, 16, G) + box(-64, -12, 16, 128, 58, 2, P)
  + times(5, i => floor(-52 + i * 20, -6, 18, rect(-2, 0, 5, 44, '#31538f', 2)) + anim('bp-slide', box(-57 + i * 20, 0, 18, 14, 9, 7, [R, Y, W, R, Y][i]!), `animation-delay:${-i * 0.9}s`))
  + times(4, i => anim('bp-blink', spot(52, -2 + i * 12, 18, 4, [MINT, SUN, RED, MINT][i]!), `animation-delay:${i * 0.5}s`))

const proc = box(-76, -72, 0, 22, 60, 22, D) + times(2, i => cyl(-65, -56 + i * 28, 22, 8, 4, P) + anim('bp-piston', cyl(-65, -56 + i * 28, 20, 5, 20, W) + cyl(-65, -56 + i * 28, 40, 9, 6, R), `animation-delay:${-i * 0.7}s`))
  + box(40, -74, 0, 32, 28, 24, B) + cyl(56, -60, 24, 7, 14, D) + stand(56, -60, 42, anim('bp-puff', circ(0, 0, 6, '#dbe9ff', pen)) + anim('bp-puff', circ(0, 0, 5, '#dbe9ff', pen), 'animation-delay:-1.5s'))
  + cyl(-8, 14, 0, 8, 10, D) + gear(38, 12, Y, 9, 'bp-gear')(-8, 14, 8) + cyl(-8, 14, 17, 6, 12, W)
  + cyl(48, -14, 0, 6, 10, D) + gear(21, 8, R, 8, 'bp-gear bp-back')(48, -14, 8) + cyl(48, -14, 16, 4, 9, W)
  + cyl(48, 48, 0, 6, 10, D) + gear(22, 8, G, 8, 'bp-gear bp-back')(48, 44, 8) + cyl(48, 44, 16, 4, 9, W)

const bin = box(-74, -74, 0, 148, 7, 46, Y) + left(-66, -67, 41, line('M12 4V30', INK, 7) + line('M12 4V30', RED, 4) + rect(3, 0, 18, 8, '#a9bfe4', 1, pen) + line('M40 6V32', INK, 7) + line('M40 6V32', '#cfdcf2', 4) + `<circle cx="40" cy="5" r="5" fill="none" stroke="${INK}" stroke-width="3"/>` + line('M66 20V34', INK, 3) + rect(62, 2, 8, 19, RED, 3, pen) + path('M88 2h14v12h-3L97 34l-5-1-1-19h-3Z', '#cfdcf2', pen) + rect(114, 4, 20, 6, MINT, 2, pen) + rect(121, 10, 6, 22, MINT, 2, pen))
  + box(-70, -20, 0, 42, 30, 20, R) + box(-70, -20, 20, 42, 30, 4, W) + wire3([[-60, -5, 24], [-60, -5, 34], [-38, -5, 34], [-38, -5, 24]], 3)
  + box(6, 2, 0, 34, 28, 12, D) + box(14, 8, 12, 18, 16, 8, D) + box(-4, 0, 20, 58, 32, 9, W) + box(8, 8, 29, 24, 14, 4, R)
  + stand(20, 14, 36, anim('bp-zap', line('M-16-4L-28-12M16-4L28-12M-9-9L-15-20M9-9L15-20', SUN, 3)))
  + anim('bp-hammer', box(8, 4, 42, 24, 22, 15, B) + box(15, 10, 57, 10, 10, 26, P))
  + box(52, -44, 0, 18, 18, 30, G) + cyl(-50, 46, 0, 12, 12, B) + wire3([[-50, 46, 13], [-44, 42, 34]], 3, RED) + wire3([[-52, 48, 13], [-58, 46, 32]], 3) + wire3([[-48, 48, 13], [-46, 54, 30]], 3, '#3f9c80')

/** The core. Drawn on its own plate, origin at the centre. */
const root = box(-62, -62, 0, 124, 124, 10, B) + box(-46, -46, 10, 92, 92, 10, P)
  + [[-62, -62], [50, -62], [-62, 50]].map(([x, y]) => box(x!, y!, 10, 12, 12, 30, Y) + box(x! - 1, y! - 1, 40, 14, 14, 4, R)).join('')
  + stand(0, 0, 20, `<g class="bp-halo">${oval(0, 0, 62, 27, '#fff3b0', 'opacity=".55"')}</g>`) + cyl(0, 0, 20, 24, 16, D) + cyl(0, 0, 36, 18, 5, Y)
  + stand(0, 0, 78, oval(0, 0, 52, 19, 'none', `stroke="${INK}" stroke-width="5"`) + oval(0, 0, 52, 19, 'none', `stroke="${SUN}" stroke-width="2.5"`) + anim('bp-float', path('M0-40L25-8L0 30L-25-8Z', MINT, pen) + path('M0-40L25-8L4-2Z', '#d5fff0', pen) + path('M4-2L25-8L0 30Z', '#5cbf9f', pen) + path('M0-40L4-2L-25-8Z', WHITE, pen)) + line('M-52 0A52 19 0 0 0 52 0', INK, 5) + line('M-52 0A52 19 0 0 0 52 0', SUN, 2.5) + anim('bp-orbit', circ(52, 0, 6, RED, pen)))
  + box(50, 50, 10, 12, 12, 30, Y) + box(49, 49, 40, 14, 14, 4, R)

export const DIORAMAS: Record<RegionId, string> = { home, tmp, nvim, motions, log, etc, proc, bin, root }
export { crate, steam }
