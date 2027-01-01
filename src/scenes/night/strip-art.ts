/**
 * Lesson strips, 1280 x 250 units, floor at 206. The strip is always scaled by its height, so a narrow one shows the
 * middle: everything that matters sits between x = 460 and 820. Walls and floor run far past both edges.
 */
import type { RegionId } from '../../game/types.ts'
import { LAMPS, circ, cls, line, mix, move, oval, path, rect, times } from './kit.tsx'
import { N } from './palette.ts'
import { ROOMS, cat, keeperParts, wren } from './rooms.ts'

const L = -1100, R = 2380, FLOOR = 206
const wall = (c: string, floor: string, pattern = '') => `${rect(L, 0, R - L, 250, c)}${pattern}${rect(L, FLOOR, R - L, 44, floor)}${rect(L, FLOOR, R - L, 4, mix(floor, '#ffffff', 0.2))}${times(44, i => line(`M${L + i * 80 + 30} ${FLOOR + 5}l-16 40`, mix(floor, '#000000', 0.16), 2))}`
const stripes = (c: string, w = 20, gap = 60) => times(Math.ceil((R - L) / gap), i => rect(L + i * gap, 0, w, FLOOR, c))
const skirting = (c: string, edge: string) => rect(L, 164, R - L, 42, c) + rect(L, 160, R - L, 5, edge)
const window = (x: number, y: number, frame: string) => `<g transform="translate(${x} ${y})">${rect(0, 0, 150, 106, frame, 8)}${rect(9, 9, 132, 88, '#15424c', 3)}${[[30, 30], [52, 54], [74, 26], [96, 66], [24, 70], [122, 34]].map(([a, b], i) => cls(i % 2 ? 'n-twinkle' : '', circ(a!, b!, 1.6, N.cream))).join('')}${circ(106, 40, 13, N.cream)}${circ(99, 36, 11, '#15424c')}${path('M9 97V80q24-18 48-4t84-8v29Z', '#0f333a')}${line('M75 10V97M10 53H140', frame, 5)}</g>`
const shelf = (x: number, y: number, w: number, f: string) => rect(x, y, w, 9, f, 3) + times(Math.floor(w / 24), i => rect(x + 8 + i * 23, y - [36, 28, 40, 24, 33][i % 5]!, [15, 11, 17, 13][i % 4]!, [36, 28, 40, 24, 33][i % 5]!, [N.teal, N.coral, N.cream, N.bark, N.butter][(i * 3) % 5]!, 2))
const bulbLamp = (x: number, h = 24) => line(`M${x} -4V${h}`, N.plum, 3) + path(`M${x - 30} ${h + 24}Q${x - 26} ${h} ${x} ${h}T${x + 30} ${h + 24}Z`, N.coral) + oval(x, h + 24, 30, 4, N.brick) + circ(x, h + 27, 7, '#fff6dc')
const pot = (x: number, s = 1.5) => move(x, FLOOR + 4, cls('n-a-sway', line('M0-20C-2-34-12-38-18-52M0-20C0-36 2-48 0-64M0-20C4-34 14-40 20-50', '#3f7d6a', 3) + path('M-18-52q-9-3-10-12q12 0 10 12ZM0-64q-8-7-4-16q10 6 4 16ZM20-50q2-10 11-11q1 11-11 11ZM-10-36q-10 1-14-6q9-5 14 6ZM10-36q9 4 15-1q-7-8-15 1Z', '#5fae8c')) + path('M-15-24H15L11 0H-11Z', N.brick) + rect(-17, -27, 34, 8, N.coral, 2), s)
/** The map's own room, seen through a hatch behind the work, so the strip is recognisably that room. */
const scenery = (id: Exclude<RegionId, 'root'>, x: number) => rect(x - 9, 5, 263, 196, N.bark, 12) + move(x, 14, ROOMS[id], 0.98)

const ROOM: Partial<Record<RegionId, string>> = {
  home: wall(N.peach, N.wood, stripes('#f2b87e') + skirting('#e4a068', '#c47c4c'))
    + times(4, k => window([-700, 180, 980, 1740][k]!, 30, N.bark)) + times(4, k => shelf([-420, 370, 1190, 2000][k]!, 62, 150, N.bark)) + bulbLamp(640) + pot(430) + pot(1160) + pot(-120) + pot(1500)
    + rect(20, 156, 130, 54, N.coral, 10) + rect(20, 156, 130, 20, N.cream, 10) + rect(10, 130, 12, 84, N.bark, 4) + rect(1230, 140, 120, 10, N.bark, 3) + rect(1240, 150, 10, 60, N.bark) + rect(1332, 150, 10, 60, N.bark),
  tmp: wall('#8fc9c0', '#3f7d78', times(7, i => rect(L, 28 + i * 27, R - L, 2, '#7dbab1')) + times(90, i => rect(L + i * 78 + ((i % 3) * 20), 28 + (i % 6) * 27, 2, 27, '#7dbab1')))
    + line(`M${L} 20H${R}`, '#285854', 10) + times(5, k => shelf([-800, -300, 190, 1010, 1640][k]!, 92, 170, '#285854')) + times(5, k => { const x = [-620, -60, 330, 1120, 1560][k]!; return rect(x, 146, 66, 62, N.amber, 4) + rect(x, 146, 66, 17, '#f2b87e', 4) + rect(x + 26, 146, 14, 62, N.cream, 0, 'opacity=".8"') + rect(x + 52, 166, 48, 42, N.coral, 4) + rect(x + 70, 166, 11, 42, N.cream, 0, 'opacity=".8"') })
    + move(364, 146, cat(1.5)) + cls('n-a-zzz', `<text x="408" y="112" font-family="Figtree Variable, sans-serif" font-weight="800" font-size="20" fill="#285854">z</text>`),
  nvim: wall('#f3dca6', '#a8683f', times(70, i => times(5, j => circ(L + i * 52 + (j % 2) * 26, 20 + j * 38, 2.4, '#e6c988'))))
    + times(4, k => { const x = [-640, 190, 1010, 1720][k]!; return rect(x, 26, 190, 104, '#c98a4b', 10) + rect(x + 6, 32, 178, 92, '#7a4a2e', 7) + ['h', 'j', 'k', 'l', 'w', 'b', 'd', 'u'].map((t, i) => { const a = x + 15 + (i % 4) * 42, b = 39 + Math.floor(i / 4) * 41, f = [N.cream, N.cream, N.cream, N.cream, N.mint, N.butter, '#ff9a7c', N.cream][i]!; return rect(a, b + 5, 35, 32, mix(f, '#000000', 0.38), 7) + rect(a, b, 35, 32, f, 7) + `<text x="${a + 17.5}" y="${b + 22}" text-anchor="middle" font-size="18" font-weight="800" fill="#3a1f14" font-family="Figtree Variable, sans-serif">${t}</text>` }).join('') })
    + bulbLamp(640) + shelf(430, 74, 110, '#a8683f') + pot(1260) + pot(140) + pot(-300),
  motions: wall('#67aab0', '#2c6068', path(`M${L} 210V120Q-900 60-700 110T-300 100T100 116T500 92T900 116T1300 96T1700 116T${R} 90V210Z`, '#5a9ba2') + path(`M${L} 210V160Q-800 120-500 156T100 150T700 158T1300 148T${R} 150V210Z`, '#4b8b92'))
    + line(`M${L} 36H${R}`, '#2c6068', 3) + times(58, i => path(`M${L + i * 60} 36h34l-17 26Z`, [N.coral, N.butter, N.cream, N.mint][i % 4]!))
    + [['w', N.cream, 300], ['b', N.coral, 940], ['e', N.butter, 1130], ['0', N.mint, 90], ['$', N.cream, 1460], ['gg', N.mint, -200]].map(([t, f, x]) => line(`M${x} 206V120`, N.plum, 5) + rect(Number(x) - 24, 82, 48, 44, String(f), 8) + `<text x="${x}" y="113" text-anchor="middle" font-size="27" font-weight="800" fill="#3a1f14" font-family="Figtree Variable, sans-serif">${t}</text>`).join('')
    + circ(440, 104, 27, N.plum) + circ(440, 104, 22, N.cream) + line('M440 104V90M440 104L450 109', N.plum, 3),
  log: wall('#dd9a80', '#7c4031', stripes('#d68f74', 30, 64))
    + times(4, k => { const x = [-620, 150, 960, 1700][k]!; return rect(x, 30, 230, 9, N.bark, 3) + rect(x, 110, 230, 9, N.bark, 3) + rect(x + 4, 30, 8, 176, N.bark) + rect(x + 218, 30, 8, 176, N.bark) + times(4, i => `<g transform="translate(${x + 40 + i * 50} 74)">${cls('n-a-reel', circ(0, 0, 22, N.plum) + circ(0, 0, 17, [N.teal, N.cream, N.coral, N.butter][i]!) + times(3, j => `<circle cy="-10" r="4.4" fill="${N.plum}" transform="rotate(${j * 120})"/>`))}</g>`) + shelf(x + 14, 180, 200, N.bark) })
    + bulbLamp(640) + rect(400, 176, 46, 32, N.cream, 2) + times(4, i => line(`M404 ${182 + i * 7}h38`, '#d9c39a', 2)) + pot(1250),
}
const WORKSHOP: Partial<Record<RegionId, [string, string, string]>> = { etc: ['#a9c8a4', '#4f7a63', '#9dbf98'], proc: ['#b98496', '#5b3348', '#ad788b'], bin: ['#ecbb72', '#7c4031', '#e2ae62'], root: ['#c9736b', '#5b3348', '#bd675f'] }
const workshop = (id: RegionId) => {
  const [w, f, p] = WORKSHOP[id]!, src = id === 'root' ? 'proc' : (id as 'etc' | 'proc' | 'bin')
  return wall(w, f, stripes(p, 4, 74)) + (id === 'root' ? times(3, k => window([-600, 210, 980][k]!, 30, N.bark)) : scenery(src, 64) + scenery(src, 960) + scenery(src, -560) + scenery(src, 1700)) + bulbLamp(640)
}

// ---- devices: origin at the floor, centre of the machine ---------------------------------------
const lamps = (x: number, y: number, gap: number, down = false) => times(LAMPS, i => `<g transform="translate(${x + (down ? 0 : i * gap)} ${y + (down ? i * gap : 0)})">${circ(0, 0, 8.5, N.plum)}<g data-lamp="" class="n-lamp">${circ(0, 0, 6, '#4d3a44')}<g class="n-lamp-on">${circ(0, 0, 21, 'url(#n-glow)')}${circ(0, 0, 6, [N.butter, N.coral, N.mint][i % 3]!)}${circ(-2, -2, 2, '#ffffff')}</g></g></g>`)
const face = (sad: string, glad: string) => `${cls('n-off', sad)}${cls('n-on', glad)}`
const hurt = (s: string) => cls('n-off', s)
const feet = (w: number, f: string) => rect(-w / 2 + 8, -8, 20, 10, f, 3) + rect(w / 2 - 28, -8, 20, 10, f, 3)

const DEVICE: Partial<Record<RegionId, string>> = {
  // The old terminal by the door has forgotten who lives here.
  home: `${feet(170, N.plum)}${rect(-92, -52, 184, 46, '#d9cdb2', 8)}${rect(-92, -52, 184, 12, N.cream, 6)}${lamps(-62, -24, 25)}${path('M-82-176Q-82-188-70-188H70Q82-188 82-176V-60H-82Z', '#e9dcc0')}${path('M62-188H70Q82-188 82-176V-60H66Z', '#cdbf9f')}${rect(-68, -174, 130, 100, N.plum, 12)}${rect(-60, -166, 114, 84, '#1c3f44', 9)}
    ${face(line('M-28-136l12 12m0-12l-12 12M10-136l12 12m0-12l-12 12M-16-98q13-12 26 0', '#6ba3a4', 5), cls('n-glowup', rect(-60, -166, 114, 84, N.mint, 9) + line('M-26-128q8-12 16 0M8-128q8-12 16 0M-20-108q17 16 36 0', '#1c5a4d', 5) + circ(-34, -108, 5, '#ff9a7c') + circ(32, -108, 5, '#ff9a7c')))}
    ${hurt(line('M34-166l-12 18 10 8-14 20', '#8fc4c0', 2.5) + `<g transform="rotate(14 84 -150)">${rect(76, -160, 34, 12, '#cdbf9f', 2)}</g>`)}`,
  // The sorter: crates go in, and come out where they belong.
  tmp: `${feet(190, N.plum)}${rect(-98, -56, 196, 50, '#2c6068', 8)}${lamps(-66, -26, 26)}${rect(-84, -158, 120, 104, N.coral, 10)}${rect(-84, -158, 120, 16, '#ff9a7c', 8)}${rect(-66, -130, 84, 58, N.plum, 6)}${path('M-96-196H-4L-22-156H-78Z', '#2c6068')}${rect(-100, -200, 100, 9, '#4b8b92', 3)}
    ${rect(34, -76, 76, 10, '#285854', 4)}${times(4, i => `<g transform="translate(${44 + i * 18} -62)">${cls('n-run-spin', circ(0, 0, 6, '#4b8a83') + rect(-1, -5, 2, 10, '#285854'))}</g>`)}
    ${hurt(move(-24, -74, `<g transform="rotate(-19)">${rect(-26, -44, 50, 44, N.amber, 4)}${rect(-26, -44, 50, 12, '#f2b87e', 4)}${rect(-7, -44, 12, 44, N.cream)}</g>`) + `<g transform="rotate(24 62 -76)">${rect(48, -104, 28, 28, N.butter, 3)}</g>` + line('M-60-112l14 12M-46-112l-14 12', '#ffb9a5', 4))}
    ${cls('n-on', times(3, i => cls('n-run-box', `${rect(-36, -106, 28, 28, [N.butter, N.mint, N.amber][i]!, 3)}${rect(-26, -106, 8, 28, N.cream)}`, `animation-delay:${-i * 1.1}s`)) + rect(-84, -130, 18, 58, N.coral) + line('M-46-104l8 9 16-18', N.mint, 6) + circ(18, -148, 5, N.mint))}`,
  // A typewriter-sized keyboard with a few keys missing.
  nvim: `${feet(210, N.plum)}${rect(-70, -196, 140, 92, N.plum, 10)}${rect(-62, -188, 124, 76, '#17414a', 6)}
    ${face(line('M-50-172h34M-50-158h18', '#3f7d7a', 4) + line('M22-188l-12 24 14 8-10 22', '#3f7d7a', 2.5), cls('n-glowup', rect(-62, -188, 124, 76, '#1f5e58', 6) + line('M-50-174h40M-50-160h66M-50-146h28M-50-132h50', N.mint, 5) + line('M-2-174h30', N.butter, 5) + cls('n-a-caret', rect(8, -138, 9, 13, N.butter))))}
    ${rect(-14, -106, 28, 14, N.plum)}${path('M-112-94H112L124-8H-124Z', '#3c7f86')}${path('M-112-94H112L113.5-84H-113.5Z', '#5ea3a8')}
    ${times(3, j => times(7, i => { const w = 24, x = -98 + i * 28.5 - j * 2, y = -80 + j * 21, gone = (i * 5 + j * 3) % 11 === 0, f = (i + j * 2) % 6 === 2 ? N.coral : (i + j) % 5 === 1 ? N.butter : N.cream; const k = rect(x, y + 3, w, 16, '#1f4f57', 4) + `<g class="n-key" style="animation-delay:${((i * 3 + j * 5) % 9) * 0.16}s">${rect(x, y, w, 16, f, 4)}${rect(x + 3, y + 1.5, w - 6, 9, mix(f, '#ffffff', 0.45), 3)}</g>`; return gone ? rect(x, y + 2, w, 16, '#16393e', 4) + cls('n-on', k) + hurt('') : k }))}
    ${lamps(-65, -14, 26)}${hurt(`<g transform="translate(-136 -6) rotate(-24)">${rect(-12, -12, 24, 16, N.coral, 4)}</g><g transform="translate(-150 2)">${rect(-12, -12, 24, 15, N.cream, 4)}</g>`)}`,
  // The points are stuck, so the cart waits on a broken rail.
  motions: `${rect(-118, -62, 236, 9, N.plum)}${times(8, i => rect(-112 + i * 31, -53, 13, 8, N.bark))}${rect(-118, -45, 236, 7, '#2c6068')}${[-96, -4, 84].map(x => rect(x, -40, 12, 42, '#2c6068')).join('')}${lamps(-66, -16, 26).replaceAll(N.plum, '#1f4f57')}
    ${line('M92-62V-178', N.plum, 6)}${rect(74, -196, 36, 74, N.plum, 9)}${circ(92, -176, 11, '#4d2a30')}${circ(92, -144, 11, '#26483f')}${hurt(cls('n-beacon', circ(92, -176, 28, 'url(#n-hot)') + circ(92, -176, 11, N.coral)))}${cls('n-on', circ(92, -144, 30, 'url(#n-glow)') + circ(92, -144, 11, '#8ff0c4'))}
    ${hurt(rect(6, -64, 34, 12, '#67aab0') + line('M6-58l-7 14M40-58l7 12', N.plum, 6))}
    ${cls('n-run-cart', `<g transform="translate(-52 -62)"><g data-p="device"><g class="n-tilt">${path('M-46-54H46L37-17H-37Z', N.coral)}${path('M-46-54H46L44-45H-44Z', '#ff9a7c')}${rect(-51, -60, 102, 10, N.brick, 4)}${rect(-34, -88, 30, 28, N.butter, 4)}${rect(-23, -88, 8, 28, N.cream)}${rect(4, -78, 30, 18, N.cream, 4)}${rect(-44, -18, 88, 7, N.plum, 3)}${[-24, 24].map(x => `<g transform="translate(${x} -11)">${cls('n-run-spin', circ(0, 0, 12, N.plum) + circ(0, 0, 7, N.sea) + rect(-1.5, -11, 3, 22, N.plum))}</g>`).join('')}</g></g></g>`)}`,
  // The printer, jammed on someone's very long log.
  log: `${feet(190, N.plum)}${rect(-100, -60, 200, 54, N.bark, 6)}${rect(-100, -60, 200, 10, '#8a4b3a', 5)}${lamps(-66, -24, 26)}${rect(-92, -152, 184, 94, '#e7efe6', 14)}${rect(-92, -152, 184, 26, '#bcd0ca', 12)}${rect(-66, -164, 132, 16, N.plum, 6)}${rect(-72, -112, 144, 13, N.plum, 6)}${rect(50, -142, 30, 9, '#8fb0ac', 4)}
    ${hurt(`<g transform="translate(0 -104)">${path('M-54 0L-60 14L-34 10L-46 32L-10 20L-4 44L16 22L44 36L36 12L58 16L54 0Z', N.cream)}${line('M-44 8l22 4M-4 10l24 4M-20 20l14 8', '#8fb0ac', 2.5)}</g>` + cls('n-beacon', circ(-76, -139, 5, N.coral)) + `<g transform="rotate(-12 0 -180)">${path('M-50-160L-44-196L10-190L40-202L50-162Z', N.cream)}${line('M-36-182l40 2M-38-172l60-2', '#8fb0ac', 2.5)}</g>`)}
    ${cls('n-on', `<svg x="-54" y="-105" width="108" height="108" viewBox="0 0 108 108">${cls('n-run-paper', rect(0, -64, 108, 180, N.cream) + times(11, i => rect(14, -56 + i * 16, [66, 44, 78, 52][i % 4]!, 5, i % 4 === 2 ? N.coral : '#8fb0ac', 2) + circ(5, -54 + i * 16, 2, '#d9c39a') + circ(103, -54 + i * 16, 2, '#d9c39a')))}</svg>${path('M-54-6Q-60 14-78 10Q-20 24 54-4Z', '#e6d5b2')}${circ(-76, -139, 5, '#4fb98a')}`)}`,
}
// Everywhere else: Wren's vault, with a wheel that no longer turns.
const VAULT = `${feet(190, N.plum)}${rect(-100, -186, 200, 180, '#2c6068', 18)}${rect(-100, -186, 200, 16, '#4b8b92', 12)}${rect(-88, -166, 176, 148, '#25545c', 12)}${circ(-18, -94, 62, '#16393e')}${circ(-18, -94, 53, '#3f7f86')}<g transform="translate(-18 -94)"><g class="n-run-wheel">${times(4, i => `<rect x="-5" y="-46" width="10" height="92" rx="4" fill="#16393e" transform="rotate(${i * 45})"/>`)}${times(8, i => `<circle cy="-46" r="7" fill="#16393e" transform="rotate(${i * 45})"/>`)}${circ(0, 0, 17, '#16393e')}</g>${hurt(circ(0, 0, 11, N.coral))}${cls('n-on', circ(0, 0, 40, 'url(#n-glow)') + circ(0, 0, 11, '#8ff0c4'))}</g>${lamps(70, -150, 22, true)}${hurt(line('M-76-160l20 14-6 12 18 10', '#16393e', 3) + `<g transform="rotate(28 84 -22)">${rect(70, -30, 30, 12, '#4b8b92', 2)}</g>`)}`

// ---- the keeper at work ------------------------------------------------------------------------
const worker = `<g transform="translate(516 ${FLOOR + 8}) scale(1.95)">${oval(4, 6, 20, 3.5, '#000000', 'opacity=".22"')}<g data-p="hero"><g class="n-bob">${keeperParts.legs}${keeperParts.coat}<g data-p="head">${keeperParts.head}</g><g class="n-work">${line('M4-31L19-27', N.skin, 5.5)}</g><g data-p="arm" style="transform-origin:4px -31px">${line('M5-31L24-29', N.skin, 5.5)}</g><g class="n-cheer">${line('M8-33L20-52M-7-34L-18-52', N.skin, 5.5)}</g></g></g></g>`
const desk = `<g transform="translate(588 ${FLOOR + 6})">${rect(-5, -62, 10, 60, N.plum, 2)}${rect(-20, -5, 40, 7, N.plum, 3)}${path('M-30-68L26-76L30-66L-28-58Z', '#3c7f86')}${path('M-24-71L20-77.5L22-73L-24-66Z'.replace('.5', '.5'), N.cream)}${rect(2, -116, 9, 46, N.plum, 2)}${rect(-10, -126, 46, 38, N.plum, 5)}${rect(-5, -121, 36, 28, '#1f5e58', 3)}<g data-p="screen">${rect(-5, -121, 36, 28, N.mint, 3)}${line('M0-114h18M0-106h26M0-99h12', '#2f7f72', 3)}</g></g>${line(`M604 ${FLOOR + 4}C630 ${FLOOR + 20} 636 ${FLOOR - 8} 668 ${FLOOR - 2}`, N.plum, 6)}<g class="n-feed">${line(`M604 ${FLOOR + 4}C630 ${FLOOR + 20} 636 ${FLOOR - 8} 668 ${FLOOR - 2}`, N.butter, 3)}</g>`
const star = (f: string) => path('M0-9L2.2-2.2 9 0 2.2 2.2 0 9-2.2 2.2-9 0-2.2-2.2Z', f)
const puffs = `<g transform="translate(588 84)">${['', '', ''].map((_, i) => `<g data-p="tap">${rect(-16 + i * 15, -6 - (i % 2) * 7, 9, 9, [N.butter, N.coral, N.mint][i]!, 2)}</g>`).join('')}</g>`
const sparks = `<g transform="translate(742 90)">${times(7, i => `<g transform="rotate(${-80 + i * 27})"><g data-p="spark" class="n-hide">${line('M0-26V-48', i % 2 ? N.butter : N.coral, 5)}</g></g>`)}<g data-p="spark" class="n-hide">${star('#fff6dc')}</g></g><g transform="translate(528 64)"><g data-p="hmm" class="n-hide">${path('M-3 0C-16 0-17-20 0-21C17-21 16 0 4 0L-5 9Z', N.cream)}${line('M-5-10h.1M0-10h.1M5-10h.1', N.plum, 3.5)}</g></g>`
const confetti = `<g transform="translate(730 120)">${times(34, i => { const a = i * 2.399, f = [N.butter, N.coral, N.cream, N.mint][i % 4]!; return `<g transform="rotate(${((a * 57.3) % 360).toFixed(0)})"><g data-p="party" class="n-hide">${i % 3 ? rect(-4, -4, 9, 9, f, i % 2 ? 5 : 2) : star(f)}</g></g>` })}</g>`

const STRIP_DEFS = `<defs><radialGradient id="n-cone" cx=".5" cy=".3" r=".5"><stop offset="0" stop-color="#ffe9b0" stop-opacity=".62"/><stop offset=".65" stop-color="#ffd27a" stop-opacity=".2"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
<radialGradient id="n-glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".62"/><stop offset=".4" stop-color="#ffd27a" stop-opacity=".24"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
<radialGradient id="n-hot"><stop offset="0" stop-color="#ff7d5c" stop-opacity=".6"/><stop offset="1" stop-color="#ff7d5c" stop-opacity="0"/></radialGradient>
<radialGradient id="n-win"><stop offset="0" stop-color="#fff3cf" stop-opacity=".95"/><stop offset=".5" stop-color="#ffd98f" stop-opacity=".5"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>`

export const stripArt = (id: RegionId) => `${STRIP_DEFS}${ROOM[id] ?? workshop(id)}
  <g class="n-night">${rect(L, 0, R - L, 250, '#0b262c')}</g>
  <g class="n-cone">${oval(660, 120, 520, 290, 'url(#n-cone)')}</g>
  <g transform="translate(736 110)"><g data-p="burst" class="n-hide">${circ(0, 0, 230, 'url(#n-win)')}</g></g>
  <g transform="translate(736 ${FLOOR + 10})">${oval(0, 2, 124, 8, '#000000', 'opacity=".22"')}<g data-p="${id === 'motions' ? 'rig' : 'device'}"><g transform="scale(.94)">${DEVICE[id] ?? VAULT}</g></g></g>
  ${desk}${worker}${puffs}${sparks}${confetti}<g transform="translate(${id === 'motions' ? 872 : 866} ${FLOOR + 10}) scale(1.5)">${wren}</g>`
