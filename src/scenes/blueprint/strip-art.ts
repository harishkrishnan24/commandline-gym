/**
 * Lesson strips, 1280 x 250, ground line at 206. The room is an elevation drawing and the device an isometric one.
 * Both exist as outlines and in colour: colour seeps in with progress. The action sits between x = 460 and 820.
 */
import type { RegionId } from '../../game/types.ts'
import { LAMPS, circ, line, move, path, rect, times } from '../night/kit.tsx'
import { crate } from './dioramas.ts'
import { B, BG, D, G, INK, LINE, MINT, P, R, RED, SOFT, SUN, W, WHITE, Y, anim, ball, box, cyl, floor, gear, left, letter, poly, right, stand, wire, wire3 } from './iso.ts'
import { parts, working, wren } from './people.ts'

const L = -1100, RT = 2380, G0 = 206
const pen = `stroke="${INK}" stroke-width="2" stroke-linejoin="round"`
const r = (x: number, y: number, w: number, h: number, f: string, q = 0) => rect(x, y, w, h, f, q, pen)
/** A measured span, the way a draughtsman would note it. */
const span = (x: number, y: number, w: number) => line(`M${x} ${y}H${x + w}M${x} ${y - 6}v12M${x + w} ${y - 6}v12M${x - 4} ${y + 4}l8-8M${x + w - 4} ${y + 4}l8-8`, SOFT, 1.5)
const rise = (x: number, y: number, h: number) => line(`M${x} ${y}V${y + h}M${x - 6} ${y}h12M${x - 6} ${y + h}h12M${x - 4} ${y + 4}l8-8M${x - 4} ${y + h + 4}l8-8`, SOFT, 1.5)
const again = (xs: number[], f: (x: number) => string) => xs.map(f).join('')
const books = (x: number, y: number, c: number) => times(c, i => r(x + i * 17, y - [34, 27, 38, 23][i % 4]!, 14, [34, 27, 38, 23][i % 4]!, [RED, WHITE, SUN, MINT, B[0]][(i * 3) % 5]!))
const lamp = (x: number) => line(`M${x} 0V30`, INK, 3) + path(`M${x - 28} 56L${x - 12} 30H${x + 12}L${x + 28} 56Z`, SUN, pen) + circ(x, 58, 6, WHITE, pen)

const ROOM: Partial<Record<RegionId, string>> = {
  home: again([-760, 200, 1010, 1720], x => r(x, 30, 140, 104, P[0]) + r(x + 10, 40, 120, 84, '#31538f') + line(`M${x + 70} 40V124M${x + 10} 82H${x + 130}`, INK, 4) + circ(x + 102, 62, 11, SUN, pen) + r(x - 8, 134, 156, 8, Y[0]))
    + again([-420, 372, 1200], x => r(x, 84, 110, 8, Y[0]) + books(x + 8, 84, 5)) + again([-30, 1300], x => r(x, 108, 10, 98, Y[1]) + r(x + 10, 168, 150, 26, Y[0]) + r(x + 10, 146, 150, 24, RED) + r(x + 14, 138, 42, 16, WHITE, 7) + r(x + 158, 168, 8, 38, Y[1])) + again([180, 1510], x => r(x, 150, 104, 8, Y[0]) + r(x + 8, 158, 8, 48, Y[1]) + r(x + 88, 158, 8, 48, Y[1]) + r(x + 20, 130, 18, 20, RED, 3) + path(`M${x + 38} 134q12 1 10 9t-12 4`, 'none', pen)) + lamp(640),
  tmp: r(L, 14, RT - L, 12, B[1]) + again([-700, -240, 176, 1000, 1480, 1900], x => r(x, 96, 200, 8, Y[0]) + r(x + 8, 104, 8, 102, Y[1]) + r(x + 184, 104, 8, 102, Y[1]) + [[14, 46, Y[0]], [66, 34, RED], [106, 50, WHITE], [162, 30, MINT]].map(([a, s, f]) => r(x + Number(a), 96 - Number(s), Number(s), Number(s), String(f)) + line(`M${x + Number(a) + Number(s) / 2} ${96 - Number(s)}v${Number(s)}`, INK, 1.5)).join('') + r(x + 24, 154, 52, 52, RED) + r(x + 82, 166, 40, 40, Y[0]) + line(`M${x + 50} 154v52M${x + 102} 166v40`, INK, 1.5)) + again([440, 1260], x => r(x - 22, 24, 44, 14, RED) + line(`M${x} 38V74M${x - 16} 92V82L${x} 74L${x + 16} 82V92`, INK, 4)),
  nvim: again([-700, -330, 150, 1010, 1400, 1900], x0 => ['h', 'j', 'k', 'l', 'w', 'b', 'd', 'i'].map((t, i) => { const x = x0 + (i % 4) * 58, y = 28 + Math.floor(i / 4) * 60; return r(x, y, 50, 50, [WHITE, WHITE, WHITE, WHITE, SUN, SUN, RED, MINT][i]!, 8) + r(x + 7, y + 5, 36, 34, '#f4f8ff', 5) + letter(x + 25, y + 31, t, 26) }).join('')) + lamp(640),
  motions: path(`M${L} 206V150Q-900 96-700 140T-300 130T100 146T500 126T900 148T1300 128T1700 146T${RT} 120V206Z`, MINT, pen) + again([-640, -260, 120, 330, 968, 1180, 1560, 1900], (x => { let i = 0; const t = ['0', 'gg', '^', 'w', 'e', '$', 'G', 'b'], f = [WHITE, MINT, RED, WHITE, SUN, RED, WHITE, SUN]; return (v: number) => { const k = i++; return line(`M${v} 206V${x}`, INK, 5) + r(v - 27, 66, 54, 50, f[k]!, 6) + letter(v, 101, t[k]!, 30) } })(116)) + again([30, 444, 1340], x => r(x - 24, 76, 48, 48, WHITE, 24) + line(`M${x} 100V84M${x} 100L${x + 10} 106`, INK, 3)),
  log: again([-740, -280, 140, 1000, 1460, 1920], x => r(x, 24, 250, 182, '#cfe0fa') + [78, 138, 196].map(y => r(x, y, 250, 8, Y[0])).join('') + books(x + 14, 78, 13) + times(5, i => circ(x + 32 + i * 46, 113, 19, WHITE, pen) + circ(x + 32 + i * 46, 113, 7, [RED, SUN, B[0]][i % 3]!, pen)) + books(x + 14, 196, 13)) + r(404, 172, 52, 34, WHITE) + line('M412 182h34M412 190h26M412 198h30', B[2], 2) + lamp(640),
}
const hall = again([-760, -330, 130, 1000, 1440, 1900], x => times(12, i => `<rect x="${x + 82}" y="26" width="20" height="26" fill="${SUN}" ${pen} transform="rotate(${i * 30} ${x + 92} 106)"/>`) + circ(x + 92, 106, 68, SUN, pen) + circ(x + 92, 106, 46, P[0], pen) + circ(x + 92, 106, 14, INK) + times(8, i => `<rect x="${x + 192}" y="92" width="16" height="18" fill="${RED}" ${pen} transform="rotate(${i * 45} ${x + 200} 138)"/>`) + circ(x + 200, 138, 38, RED, pen) + circ(x + 200, 138, 10, INK))
  + r(L, 8, RT - L, 12, B[1]) + again([-420, 60, 420, 920, 1320, 1800], x => r(x, 20, 14, 186, B[1]) + r(x - 5, 96, 24, 12, B[0]) + circ(x + 7, 70, 15, RED, pen) + circ(x + 7, 70, 5, WHITE, pen)) + lamp(640)
const notes = again([-700, 200, 1010, 1500], x => span(x, 222, 140)) + again([-120, 490, 940, 1290], x => rise(x, 40, 160))

const on = (s: string) => `<g class="bp-on">${s}</g>`, off = (s: string) => `<g class="bp-off">${s}</g>`
/** Each device: [works], drawn twice, then its broken and mended details. Origin is the middle of its footprint. */
const DEVICE: Partial<Record<RegionId, [string, string]>> = {
  home: [box(-46, -40, 0, 92, 80, 16, B) + box(-38, -34, 16, 76, 64, 78, W) + left(-30, 30, 86, rect(0, 0, 60, 46, INK, 4) + rect(3, 3, 54, 40, '#31538f', 3) + rect(0, 54, 22, 5, INK, 2)) + times(4, i => right(38, 22, 82 - i * 10, rect(0, 0, 40, 4, INK, 2))),
    left(-30, 30, 86, off(line('M16 14l8 8m0-8l-8 8M37 14l8 8m0-8l-8 8M22 34q9-8 18 0', LINE, 3)) + on(rect(3, 3, 54, 40, MINT, 3) + line('M14 20q5-8 10 0M36 20q5-8 10 0M19 28q11 10 22 0', INK, 3.2)))],
  tmp: [box(-62, -18, 0, 124, 38, 16, B) + box(-58, -40, 0, 54, 74, 74, R) + left(-50, 34, 56, rect(0, 0, 38, 32, INK, 2)) + poly([[-58, -40, 74], [-4, -40, 74], [6, -50, 94], [-68, -50, 94]], P[1]) + poly([[-58, 34, 74], [-4, 34, 74], [6, 44, 94], [-68, 44, 94]], W[1]) + poly([[-4, -40, 74], [-4, 34, 74], [6, 44, 94], [6, -50, 94]], W[2]) + times(6, i => floor(2 + i * 10, -14, 16, rect(0, 0, 3, 30, '#31538f', 1))),
    off(left(-50, 34, 56, `<g transform="rotate(-16 20 20)">${rect(8, 8, 22, 20, SUN, 1, pen)}${line('M19 8v20', INK, 2)}</g>`) + stand(40, 0, 20, `<g transform="rotate(20)">${rect(-10, -18, 20, 18, WHITE, 1, pen)}</g>`)) + on(left(-50, 34, 56, line('M9 16l8 9 13-17', MINT, 5)) + times(3, i => anim('bp-run-box', crate(-2, -9, 16, 20, [Y, G, W][i]!), `animation-delay:${-i * 1.1}s`)))],
  nvim: [box(-36, -52, 0, 70, 14, 30, D) + box(-50, -52, 26, 98, 12, 60, W) + left(-44, -40, 82, rect(0, 0, 86, 50, '#14315f', 3, pen)) + box(-66, -26, 0, 132, 72, 14, P),
    times(18, i => { const x = -60 + (i % 6) * 21, y = -20 + Math.floor(i / 6) * 21, t = [W, W, Y, W, R, W, G][(i * 3) % 7]!, k = anim('bp-key', box(x, y, 14, 17, 17, 8, t), `animation-delay:${((i * 5) % 9) * 0.16}s`); return i % 7 === 3 ? poly([[x, y, 14], [x + 17, y, 14], [x + 17, y + 17, 14], [x, y + 17, 14]], INK) + on(k) : k }) + left(-44, -40, 82, off(line('M8 12h26M8 22h16', SOFT, 3) + line('M66 2l-10 18 9 8-8 20', LINE, 2.2)) + on(line('M8 11h30M8 21h54M8 31h24M8 41h42', MINT, 3.4) + line('M44 11h24M38 31h16', SUN, 3.4) + anim('bp-blink', rect(56, 36, 7, 10, SUN))))],
  motions: [box(-74, -18, 0, 148, 40, 14, B) + times(9, i => floor(-70 + i * 16, -16, 14, rect(0, 0, 7, 36, '#d9a51c', 0, pen))) + wire3([[-74, -8, 15], [74, -8, 15]], 4) + wire3([[-74, 12, 15], [74, 12, 15]], 4) + cyl(66, -34, 0, 4, 74, D) + box(58, -44, 74, 16, 16, 36, D),
    off(floor(6, -12, 16, rect(0, 0, 26, 8, '#1f56ab', 0) + rect(0, 20, 26, 8, '#1f56ab', 0)) + left(60, -28, 106, circ(7, 8, 6, RED) + circ(7, 24, 6, '#31538f'))) + on(left(60, -28, 106, circ(7, 8, 6, '#31538f') + circ(7, 24, 6, MINT))) + anim('bp-run-cart', `<g data-p="jolt">${ball(-52, 14, 20, 7, INK) + ball(-20, 14, 20, 7, INK) + box(-62, -12, 24, 52, 28, 24, R) + crate(-56, -7, 48, 20, Y) + crate(-32, -5, 48, 16, G)}</g>`)],
  log: [box(-52, -52, 0, 104, 88, 12, D) + box(-50, -50, 12, 100, 62, 46, W) + poly([[-38, -44, 58], [38, -44, 58], [38, -18, 58], [-38, -18, 58]], '#31538f') + left(-42, 12, 48, rect(0, 0, 84, 8, INK, 2)) + right(50, 4, 50, circ(10, 8, 4, SUN, pen) + circ(24, 8, 4, WHITE, pen)),
    off(stand(0, 12, 38, path('M-40-12L-46 8L-26 2L-30 22L-6 14L2 32L14 20L34 34L28 16L42 22L34 4Z', WHITE, pen) + line('M-30 4l16 6M-4 16l18 6', SOFT, 2.5)) + stand(0, -32, 58, path('M-32 6L-26-26L30-20L24 14Z', WHITE, pen) + line('M-16-14l34 4M-18-4l26 3', SOFT, 2.5))) + on(floor(-38, 12, 13, `<svg width="76" height="52" viewBox="0 0 76 52">${anim('bp-paper', rect(0, -40, 76, 110, WHITE) + times(13, i => rect(10, -36 + i * 8, [48, 34, 56, 40][i % 4]!, 4, i % 4 === 2 ? RED : '#7f9fd4')))}</svg><path d="M0 0H76V52H0Z" fill="none" ${pen}/>`))],
}
const VAULT: [string, string] = [box(-48, -48, 0, 96, 96, 104, B) + left(-40, 48, 96, rect(0, 0, 80, 84, P[0], 4, pen) + circ(40, 42, 33, '#31538f', pen) + circ(40, 42, 27, WHITE, pen)) + times(3, i => right(48, 40, 88 - i * 26, rect(4, 0, 70, 16, B[1], 2, pen))),
  left(-40, 48, 96, `<g transform="translate(40 42)">${anim('bp-run-wheel', times(3, i => `<rect x="-3.5" y="-24" width="7" height="48" fill="${INK}" transform="rotate(${i * 60})"/>`) + times(6, i => `<circle cy="-24" r="5" fill="${SUN}" ${pen} transform="rotate(${i * 60})"/>`))}${off(circ(0, 0, 8, RED, pen))}${on(circ(0, 0, 8, MINT, pen))}</g>`)]
const PROC: [string, string] = [box(-60, -56, 0, 120, 112, 12, B), stand(0, 0, 0, gear(38, 12, Y, 10, 'bp-run-wheel')(-14, 12, 14) + cyl(-14, 12, 24, 7, 40, W) + gear(20, 8, R, 8, 'bp-run-wheel')(40, -22, 14) + cyl(40, -22, 22, 5, 20, W) + gear(24, 9, G, 8, 'bp-run-wheel')(-14, 12, 56) + cyl(-14, 12, 64, 6, 8, D)) + off(stand(34, 34, 14, line('M-10 4L10-8', INK, 9) + line('M-10 4L10-8', LINE, 5)))]
const lamps = `<g transform="translate(716 232)">${line('M-98 0H98M-98-7v14M98-7v14', LINE, 2)}${times(LAMPS, i => `<g transform="translate(${-75 + i * 30} 0)">${circ(0, 0, 10, '#123a7c', `stroke="${LINE}" stroke-width="2"`)}<g data-lamp="" class="bp-lamp">${circ(0, 0, 10, '#123a7c', 'opacity="0"')}<g class="bp-lamp-on">${circ(0, 0, 10, SUN, `stroke="${INK}" stroke-width="2"`)}${line('M-4 0l3 4 6-8', INK, 2.6)}</g></g></g>`)}</g>`

const hero = `<g transform="translate(528 ${G0 + 4}) scale(2.3)"><g data-p="hero"><g class="bp-bob">${parts.legs}${parts.torso}<g data-p="head">${parts.head}</g><g data-p="arm" style="transform-origin:4px -29px">${working.reach}</g><g class="bp-cheer">${working.cheer}</g></g></g></g>`
const desk = `<g transform="translate(606 ${G0 - 6})">${box(-10, -10, 0, 20, 20, 52, D)}${box(-22, -20, 52, 40, 40, 6, P)}${box(-14, -18, 58, 30, 6, 34, W)}<g data-p="screen">${left(-10, -12, 88, rect(0, 0, 23, 24, MINT, 1, pen) + line('M4 7h12M4 13h15M4 19h8', INK, 2))}</g></g><g class="bp-feed">${line(`M616 ${G0 + 8}C640 ${G0 + 22} 650 ${G0 + 6} 680 ${G0 - 12}`, LINE, 3)}</g>`
const MARKS = [path('M-7 6L0-7L7 6Z', SUN, pen), line('M-7 0H7M0-7V7', WHITE, 4), rect(-6, -6, 12, 12, RED, 0, pen), circ(0, 0, 6, MINT, pen)]
const effects = `<g transform="translate(600 88)">${times(3, i => `<g transform="translate(${-16 + i * 16} 0)"><g data-p="tap">${MARKS[i]}</g></g>`)}</g>
  <g transform="translate(736 96)">${times(9, i => `<g transform="rotate(${-88 + i * 22})"><g data-p="spark" class="bp-hide">${line('M0-46V-66', i % 2 ? SUN : RED, 5)}</g></g>`)}</g>
  <g transform="translate(540 62)"><g data-p="hmm" class="bp-hide">${path('M-4 0H-20V-24H20V0H4L-3 9Z', WHITE, pen)}${line('M-9-12h.1M0-12h.1M9-12h.1', INK, 4.5)}</g></g>
  <g transform="translate(736 120)">${times(34, i => `<g transform="rotate(${((i * 137.5) % 360).toFixed(0)})"><g data-p="party" class="bp-hide">${MARKS[i % 4]}</g></g>`)}</g>`
const hatch = times(Math.ceil((RT - L) / 26), i => line(`M${L + i * 26} ${G0 + 18}l16-16`, '#3a6fc4', 1.6))

export const stripArt = (id: RegionId) => {
  const room = ROOM[id] ?? hall, [body, live] = DEVICE[id] ?? (id === 'proc' ? PROC : VAULT)
  return `<defs><pattern id="bp-s1" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#2a5db1" stroke-width="1"/></pattern><pattern id="bp-s2" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#3468bd" stroke-width="1.5"/></pattern>
  <radialGradient id="bp-slight"><stop offset="0" stop-color="#8fc0ff" stop-opacity=".5"/><stop offset="1" stop-color="#8fc0ff" stop-opacity="0"/></radialGradient><radialGradient id="bp-swin"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".45" stop-color="#ffe680" stop-opacity=".55"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient></defs>
  ${rect(L, 0, RT - L, 250, BG)}${rect(L, 0, RT - L, 250, 'url(#bp-s1)')}${rect(L, 0, RT - L, 250, 'url(#bp-s2)')}
  <g opacity=".5">${wire(room)}</g><g class="bp-room-lit"><g opacity=".8">${room}</g></g>${notes}
  ${rect(L, G0, RT - L, 44, '#184690')}${hatch}${line(`M${L} ${G0}H${RT}`, LINE, 2.5)}
  <ellipse cx="660" cy="120" rx="420" ry="170" fill="url(#bp-slight)"/>
  <g data-p="burst" class="bp-hide"><circle cx="736" cy="110" r="220" fill="url(#bp-swin)"/></g>
  <g transform="translate(736 166)"><g data-p="device">${wire(body)}<g class="bp-made">${body}</g>${live}</g></g>
  ${lamps}${desk}${hero}${move(866, G0 + 2, wren, 1.6)}${effects}`
}
