/** The nine rooms of the night machine. Each is drawn lit, 250 x 186, floor line at 148. The dark version is the same drawing, recoloured. */
import type { RegionId } from '../../game/types.ts'
import { circ, cls, group, line, lum, mix, move, oval, path, recolor, rect, times, unanimated } from './kit.tsx'
import { N } from './palette.ts'

export const RW = 250, RH = 186, FL = 148

const shell = (wall: string, floor: string, inner: string, over = '') =>
  rect(0, 0, RW, RH, wall, 9) + inner.replace('@floor', path(`M0 ${FL}H${RW}V${RH - 9}a9 9 0 0 1-9 9H9a9 9 0 0 1-9-9Z`, floor) + rect(0, FL, RW, 3, mix(floor, '#ffffff', 0.18))
    + times(5, i => line(`M${30 + i * 48} ${FL + 4}l${-14 + i * 7} ${RH - FL - 5}`, mix(floor, '#000000', 0.14), 1.5))) + over
  + path(`M9 0H${RW - 9}a9 9 0 0 1 9 9v9H0V9a9 9 0 0 1 9-9Z`, '#000000', 'opacity=".1"')
const shade = (x: number, y: number, w: number) => oval(x, y, w, 4, '#000000', 'opacity=".16"')
const books = (x: number, base: number, spec: [number, number, string][]) => { let at = x; return spec.map(([w, h, f]) => { const s = rect(at, base - h, w, h, f, 1.5) + rect(at + 1.5, base - h + 4, w - 3, 2, '#fff1d6', 0, 'opacity=".45"'); at += w + 1.5; return s }).join('') }
const plant = (x: number, y: number, s = 1) => move(x, y, `${cls('n-a-sway', line('M0 0C-2-10-10-14-14-22M0 0C0-12 1-20 0-30M0 0C3-9 9-12 15-20', '#3f7d6a', 2.5) + path('M-14-22q-7-2-8-9q9 0 8 9ZM0-30q-6-5-3-12q8 4 3 12ZM15-20q1-8 8-9q1 9-8 9ZM-7-13q-8 1-11-4q7-4 11 4ZM6-10q7 3 12-1q-6-6-12 1Z', '#5fae8c'))}${path('M-10 0H10L7 14H-7Z', N.brick)}${rect(-11, -2, 22, 5, N.coral, 2)}`, s)
const lampshade = (x: number, y: number) => line(`M${x} 0V${y}`, N.plum, 2) + path(`M${x - 15} ${y + 13}Q${x - 13} ${y} ${x} ${y}T${x + 15} ${y + 13}Z`, N.coral) + oval(x, y + 13, 15, 2.5, N.brick) + circ(x, y + 15, 4, '#fff6dc')

/** A tabby that sleeps on whatever is warm. Origin is the middle of its base. */
export const cat = (s = 1) => `<g transform="scale(${s})">${cls('n-a-tail', line('M-17-4C-27-4-29-13-23-16', '#c9733f', 5))}${cls('n-a-breathe', path('M-20 0C-22-15-9-21 2-20C14-19 20-12 19 0Z', '#e08a4e') + line('M-9-18l-2 7M-2-20l-1 8M5-19l0 7', '#c9733f', 3))}${path('M7-2C4-12 9-17 15-17L16-22L21-18L26-22L27-15C31-11 30-2 24-1Z', '#e9985a')}${line('M12-8q2 2 4 0M20-8q2 2 4 0', N.plum, 1.4)}${path('M17-5h3l-1.5 1.8Z', N.brick)}</g>`

const gear = (x: number, y: number, q: number, teeth: number, f: string, hub: string, way: string) =>
  `<g transform="translate(${x} ${y})"><g class="${way}">${times(teeth, i => `<path d="M${-q * 0.17} ${-q + 1}L${-q * 0.11} ${-q - q * 0.24}H${q * 0.11}L${q * 0.17} ${-q + 1}Z" fill="${f}" transform="rotate(${(i * 360) / teeth})"/>`)}${circ(0, 0, q, f)}${circ(0, 0, q * 0.78, mix(f, '#000000', 0.12))}${times(5, i => `<circle cx="0" cy="${-q * 0.5}" r="${q * 0.15}" fill="${f}" transform="rotate(${i * 72})"/>`)}${circ(0, 0, q * 0.27, hub)}${circ(0, 0, q * 0.1, N.plum)}</g></g>`

const home = () => shell(N.peach, N.wood, `
${times(9, i => rect(8 + i * 28, 0, 11, 118, '#f2b87e'))}${rect(0, 116, RW, 32, '#e4a068')}${rect(0, 114, RW, 4, '#c47c4c')}${times(10, i => rect(12 + i * 25, 122, 1.5, 24, '#c98450'))}
${rect(20, 24, 66, 60, N.bark, 5)}${rect(25, 29, 56, 50, '#1b4a57', 2)}${circ(66, 43, 8, N.cream)}${circ(62, 41, 7, '#1b4a57')}${[[33, 38], [42, 50], [52, 36], [36, 62], [70, 62]].map(([x, y]) => circ(x!, y!, 1.3, N.cream)).join('')}${path('M25 79V68q14-9 28-2t28-4v17Z', '#123840')}${line('M53 29V79M25 54H81', N.bark, 3.5)}
${path('M14 20H46Q42 52 24 78L14 88Z', N.coral)}${path('M92 20H60Q64 52 82 78L92 88Z', N.coral)}${line('M10 20H96', N.bark, 4)}${line('M24 24Q24 50 18 78M82 24Q82 50 88 78', N.brick, 2)}
<g transform="rotate(-3 118 40)">${rect(102, 24, 32, 26, N.bark, 2)}${rect(105, 27, 26, 20, N.cream)}${path('M110 41q5-9 12-7l6-3-2 6q-3 7-10 6l-3 3Z', N.teal)}</g>
${rect(152, 46, 88, 5, N.bark, 2)}${books(158, 46, [[9, 22, N.teal], [7, 27, N.coral], [10, 19, N.cream], [8, 24, N.bark]])}${plant(222, 32, 0.62)}
@floor
${oval(150, 168, 66, 11, N.brick)}${oval(150, 168, 55, 8, N.peach)}${oval(150, 168, 40, 5, N.coral)}
${rect(8, 92, 7, 54, N.bark, 3)}${rect(98, 116, 6, 30, N.bark, 3)}${rect(12, 126, 88, 14, N.bark, 3)}${rect(14, 114, 86, 16, N.cream, 5)}${path('M42 108Q72 100 102 110V134H42Z', N.coral)}${path('M42 108Q72 100 102 110V116Q72 107 42 115Z', N.cream)}${times(3, i => circ(54 + i * 17, 124, 3.5, N.butter))}${rect(16, 104, 28, 14, '#ffffff', 7)}
${shade(190, 152, 54)}${rect(132, 102, 110, 7, N.bark, 2)}${rect(137, 109, 6, 41, N.bark)}${rect(231, 109, 6, 41, N.bark)}${rect(196, 109, 36, 22, '#7c4031')}${circ(214, 120, 2.5, N.butter)}
${rect(158, 60, 54, 37, N.plum, 5)}${cls('n-a-flicker', rect(163, 64, 44, 28, N.mint, 2) + line('M168 71h16M168 77h26M168 83h10', '#2f7f72', 2.5))}${cls('n-a-blink', rect(182, 81, 4, 5, '#1c4d46'))}${rect(179, 97, 12, 5, N.plum)}
${rect(139, 90, 12, 12, N.cream, 2)}${line('M151 93q5 1 4 4t-5 2', N.cream, 2.5)}${cls('n-a-steam', line('M142 86q-3-5 0-9t0-9', N.cream, 2, 'opacity=".8"'))}${cls('n-a-steam n-late', line('M148 86q-3-5 0-9t0-9', N.cream, 2, 'opacity=".8"'))}
${rect(222, 98, 14, 4, N.plum, 2)}${line('M229 98V84', N.plum, 2.5)}${path('M218 86L223 72H235L240 86Z', N.butter)}`)

const box = (x: number, y: number, w: number, h: number, f: string) => `${rect(x, y, w, h, f, 2.5)}${rect(x, y, w, h * 0.26, mix(f, '#ffffff', 0.2), 2.5)}${rect(x + w * 0.4, y, w * 0.2, h, N.cream, 0, 'opacity=".8"')}${rect(x + w * 0.1, y + h * 0.62, w * 0.22, h * 0.2, '#fff1d6', 1)}`
const tmp = () => shell('#8fc9c0', '#3f7d78', `
${times(6, i => rect(0, 18 + i * 22, RW, 1.5, '#7dbab1'))}${times(16, i => rect(10 + (i * 47) % 240, 18 + (i % 6) * 22, 1.5, 22, '#7dbab1'))}
${line('M8 20H242', '#285854', 7)}${line('M8 17H242', '#4b8a83', 2)}
${rect(8, 76, 74, 6, '#285854', 2)}${books(13, 76, [[13, 26, N.amber], [9, 20, N.coral], [14, 30, N.cream], [10, 23, N.amber], [12, 27, N.teal]])}${line('M16 82v8M74 82v8', '#285854', 4)}
<g transform="rotate(3 210 60)">${rect(192, 42, 44, 32, N.cream, 2)}${rect(198, 48, 22, 3, N.teal)}${rect(198, 55, 30, 3, N.sea)}${rect(198, 62, 16, 3, N.sea)}${circ(214, 42, 3, N.coral)}</g>
@floor
${shade(56, 153, 46)}${shade(186, 153, 58)}
${box(14, 106, 44, 43, N.amber)}${box(60, 111, 40, 38, N.coral)}${box(24, 74, 34, 32, N.butter)}${move(76, 111, cat(0.95))}${cls('n-a-zzz', `<text x="102" y="88" font-family="Figtree Variable, sans-serif" font-weight="800" font-size="13" fill="#285854">z</text>`)}
${rect(132, 126, 112, 8, '#285854', 4)}${times(6, i => cls('n-a-roll', circ(142 + i * 18.4, 137, 5.5, '#4b8a83') + rect(141.2 + i * 18.4, 132, 1.6, 10, '#285854')))}${rect(138, 141, 5, 12, '#285854')}${rect(232, 141, 5, 12, '#285854')}
${cls('n-a-crate', box(150, 102, 26, 24, N.butter))}
${cls('n-a-crane', rect(150, 15, 26, 11, N.coral, 3) + circ(156, 27, 3, N.plum) + circ(170, 27, 3, N.plum) + cls('n-a-hoist', rect(161, -50, 4, 128, '#285854') + path('M152 84V76H174V84L170 92M152 84L156 92', 'none', `stroke="${N.plum}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`)))}`)

const cap = (x: number, y: number, t: string, f: string, late: number, s = 32) => `${rect(x, y + 5, s, s, mix(f, '#000000', 0.38), 7)}${cls('n-a-press', rect(x, y, s, s, f, 7) + rect(x + 4, y + 2, s - 8, s - 9, mix(f, '#ffffff', 0.4), 5) + `<text x="${x + s / 2}" y="${y + s * 0.61}" text-anchor="middle" font-size="${s * 0.53}" font-weight="800" fill="#3a1f14" font-family="Figtree Variable, sans-serif">${t}</text>`, `animation-delay:${late}s`)}`
const nvim = () => shell('#f3dca6', '#a8683f', `
${times(7, i => times(5, j => circ(18 + i * 36 + (j % 2) * 18, 16 + j * 24, 1.8, '#e6c988')))}
${rect(22, 22, 156, 78, '#c98a4b', 8)}${rect(25, 25, 150, 72, '#7a4a2e', 6)}
${cap(31, 28, 'h', N.cream, 0)}${cap(67, 28, 'j', N.cream, 0.35)}${cap(103, 28, 'k', N.cream, 0.7)}${cap(139, 28, 'l', N.cream, 1.05)}
${cap(49, 65, 'i', '#ff9a7c', 1.6, 26)}${rect(81, 70, 52, 26, '#3b6f5e', 6)}${cls('n-a-press', rect(81, 65, 52, 26, N.mint, 6) + rect(85, 67, 44, 18, '#c8ecdc', 4), 'animation-delay:2.1s')}${cap(139, 65, 'x', N.butter, 2.6, 26)}
${lampshade(212, 26)}
@floor
${shade(124, 154, 104)}${rect(26, 108, 198, 8, '#3c7f86', 3)}${rect(26, 108, 198, 3, '#5ea3a8', 2)}${rect(36, 116, 8, 36, '#6b3c24')}${rect(206, 116, 8, 36, '#6b3c24')}${line('M44 138H206', '#6b3c24', 4)}
${rect(66, 93, 62, 15, N.plum, 3)}${times(12, i => rect(70 + (i % 6) * 9.2, 96 + Math.floor(i / 6) * 5.5, 7, 4, i % 5 === 2 ? N.coral : N.cream, 1))}
${rect(146, 76, 48, 32, N.plum, 4)}${rect(150, 80, 40, 23, '#17414a', 2)}${line('M154 86h12M154 92h20M154 98h8', N.mint, 2)}${cls('n-a-hop', rect(154, 83.5, 4, 6, N.butter))}
${line('M52 108l6-16', N.brick, 5)}${line('M58 92l4-10', '#c9d6d3', 2.5)}${rect(204, 96, 11, 12, N.brick, 2)}${line('M207 96l-2-11M211 96l2-14', '#c9d6d3', 2.5)}
${rect(58, 130, 40, 21, N.amber, 3)}${rect(58, 130, 40, 6, '#f2b87e', 3)}${rect(74, 128, 8, 6, N.bark, 2)}`)

const post = (x: number, t: string, f: string) => line(`M${x} 94V64`, N.plum, 3) + rect(x - 11, 46, 22, 20, f, 4) + `<text x="${x}" y="60.5" text-anchor="middle" font-size="14" font-weight="800" font-family="Figtree Variable, sans-serif" fill="#3a1f14">${t}</text>`
const motions = () => shell('#67aab0', '#2c6068', `
${path('M0 118V70Q30 48 62 66T132 56T200 62T250 46V148H0Z', '#5a9ba2')}${path('M0 148V104Q50 82 104 100T250 88V148Z', '#4b8b92')}
${circ(214, 30, 15, N.plum)}${circ(214, 30, 12, N.cream)}${line('M214 30V22', N.plum, 2)}${cls('n-a-hand', line('M214 30L221 33', N.coral, 2))}
${line('M14 24H150', '#2c6068', 2)}${times(5, i => path(`M${20 + i * 27} 24h16l-8 13Z`, [N.coral, N.butter, N.cream, N.mint, N.coral][i]!))}
${post(40, 'w', N.cream)}${post(110, 'e', N.butter)}${post(180, 'b', N.coral)}
${rect(0, 94, RW, 5, N.plum)}${times(13, i => rect(4 + i * 20, 99, 8, 5, N.bark))}${rect(0, 104, RW, 4, '#2c6068')}${[24, 88, 152, 222].map(x => rect(x, 108, 7, 42, '#2c6068') + line(`M${x - 8} 108L${x + 3} 122L${x + 15} 108`, '#2c6068', 3)).join('')}
@floor
<g class="n-a-cart" style="transform:translate(74px,94px)">${[`${path('M-24-28H24L19-9H-19Z', N.coral)}${rect(-27, -31, 54, 6, N.brick, 2)}${rect(-15, -43, 13, 13, N.butter, 2)}${rect(0, -39, 14, 9, N.cream, 2)}${[-12, 12].map(x => `<g transform="translate(${x} -6)">${cls('n-a-roll', circ(0, 0, 6.5, N.plum) + rect(-1, -6, 2, 12, N.sea))}</g>`).join('')}`].join('')}</g>
${line('M232 148V100M246 148V100M232 110H246M232 122H246M232 134H246', N.amber, 3)}
${rect(112, 128, 76, 22, N.bark, 3)}${rect(112, 128, 76, 6, '#a8683f', 3)}${times(3, i => rect(120 + i * 24, 138, 14, 12, '#7c4031', 2))}`)

const log = () => shell('#dd9a80', '#7c4031', `
${times(8, i => rect(i * 34, 0, 16, FL, '#d68f74'))}
${rect(10, 20, 108, 6, N.bark, 2)}${rect(10, 70, 108, 6, N.bark, 2)}${rect(12, 20, 5, 100, N.bark)}${rect(111, 20, 5, 100, N.bark)}${rect(10, 114, 108, 6, N.bark, 2)}
${[36, 64, 92].map((x, i) => `<g transform="translate(${x} 48)">${cls(i % 2 ? 'n-a-reel' : 'n-a-reel n-slow', circ(0, 0, 13, N.plum) + circ(0, 0, 10, [N.teal, N.cream, N.coral][i]!) + times(3, k => `<circle cx="0" cy="-6" r="2.6" fill="${N.plum}" transform="rotate(${k * 120})"/>`) + circ(0, 0, 2, N.plum))}</g>`).join('')}
${books(20, 114, [[11, 30, N.teal], [11, 30, N.cream], [11, 30, N.coral], [11, 30, N.teal], [11, 30, N.butter], [11, 30, N.cream], [11, 30, N.teal]])}
${lampshade(184, 20)}
@floor
${shade(182, 155, 62)}
${rect(140, 76, 92, 46, '#e7efe6', 7)}${rect(140, 76, 92, 13, '#bcd0ca', 7)}${rect(150, 70, 72, 9, N.plum, 3)}${rect(148, 96, 76, 7, N.plum, 3)}${cls('n-a-blink', circ(222, 112, 3, '#4fb98a'))}${circ(212, 112, 3, N.coral)}
<svg x="156" y="100" width="60" height="52" viewBox="0 0 60 52">${cls('n-a-paper', rect(0, -52, 60, 108, N.cream) + times(13, i => rect(7, -48 + i * 8, [38, 26, 44, 32][i % 4]!, 2.5, i % 4 === 2 ? N.coral : '#8fb0ac') + circ(3, -47 + i * 8, 1, '#c7b48e') + circ(57, -47 + i * 8, 1, '#c7b48e')))}</svg>
${path('M150 152Q186 138 222 152L218 166Q186 156 156 166Z', N.cream)}${path('M156 166Q186 156 218 166L214 173Q186 164 162 173Z', '#e6d5b2')}${line('M166 156Q186 150 208 156', '#8fb0ac', 2)}
${rect(134, 122, 104, 9, N.bark, 2)}${rect(138, 131, 6, 22, N.bark)}${rect(228, 131, 6, 22, N.bark)}
<g transform="translate(38 142)">${cls('n-a-peer', line('M8 8L19 19', N.bark, 6) + circ(0, 0, 12, '#d9efe9', 'opacity=".85"') + `<circle r="12" fill="none" stroke="${N.plum}" stroke-width="4"/>` + line('M-5-5q4-4 8-2', '#ffffff', 2))}</g>`)

const etc = () => shell('#a9c8a4', '#4f7a63', `
${times(6, i => times(3, j => rect(6 + i * 42, 6 + j * 48, 38, 44, '#9dbf98', 3)))}
${rect(16, 22, 176, 88, '#2c6068', 9)}${rect(21, 27, 166, 78, '#3c7f86', 6)}
${[46, 88].map((x, i) => `<g transform="translate(${x} 52)">${circ(0, 0, 17, N.plum)}${circ(0, 0, 14, N.cream)}<path d="M-9 6A11 11 0 0 1 9 6" fill="none" stroke="${i ? N.mint : N.coral}" stroke-width="3"/>${cls(i ? 'n-a-needle n-late' : 'n-a-needle', line('M0 2V-10', N.brick, 2.5))}${circ(0, 2, 3, N.plum)}</g>`).join('')}
${rect(116, 35, 62, 34, N.plum, 4)}${cls('n-a-wave', line('M-30 52q5-14 10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0', N.mint, 2.5), '').replace('<g class', `<g transform="translate(120 0)"><svg x="0" y="35" width="54" height="34" viewBox="0 35 54 34"><g class`) + '</svg></g>'}
${times(5, i => rect(30 + i * 20, 78, 11, 22, '#205058', 5) + cls('n-a-switch', circ(35.5 + i * 20, 84, 5, [N.butter, N.coral, N.cream, N.butter, N.mint][i]!) , `animation-delay:${i * 0.7}s`))}
${times(6, i => cls('n-a-blink', circ(138 + (i % 3) * 16, 81 + Math.floor(i / 3) * 14, 4.5, [N.butter, N.mint, N.coral][(i * 2) % 3]!), `animation-delay:${i * 0.37}s`))}
@floor
${shade(106, 154, 90)}${shade(220, 154, 24)}
${path('M14 116H200L210 126H6Z', '#5ea3a8')}${rect(6, 126, 204, 9, '#3c7f86', 2)}${rect(18, 135, 182, 18, '#2c6068', 2)}
${[40, 66, 92].map((x, i) => line(`M${x} 122V110`, N.plum, 4) + cls('n-a-lever', line(`M${x} 122V106`, N.plum, 4) + circ(x, 104, 5, [N.coral, N.butter, N.cream][i]!), `transform:rotate(-16deg);animation-delay:${i * 1.1}s`)).join('')}
${rect(122, 102, 44, 20, N.cream, 2)}${line('M128 108h26M128 114h18', '#8fb0ac', 2)}
${rect(206, 66, 36, 86, N.amber, 3)}${times(3, i => rect(210, 71 + i * 26, 28, 22, '#f2b87e', 2) + rect(218, 79 + i * 26, 12, 4, N.bark, 2))}${plant(224, 54, 0.75)}`)

const proc = () => shell('#b98496', '#5b3348', `
${times(5, i => rect(0, 12 + i * 28, RW, 2, '#ad788b'))}${[14, 236].map(x => times(6, i => circ(x, 14 + i * 24, 2, '#ad788b'))).join('')}
${line('M0 26H60Q76 26 76 12V0M250 120H226Q212 120 212 106V0', '#8d5a6b', 10)}${line('M0 24H60Q73 24 73 12V0', '#a67084', 2)}${rect(40, 19, 9, 14, N.bark, 2)}${rect(205, 60, 14, 9, N.bark, 2)}
${gear(84, 84, 42, 12, N.amber, N.cream, 'n-a-gear')}${gear(150, 56, 25, 9, N.coral, N.cream, 'n-a-gear n-back')}${gear(150, 112, 24, 9, N.mint, N.cream, 'n-a-gear n-back')}${gear(196, 84, 17, 7, N.butter, N.bark, 'n-a-gear n-fast')}
@floor
${shade(120, 155, 88)}${rect(28, 136, 190, 16, N.plum, 4)}${rect(28, 136, 190, 5, '#5b3a48', 3)}${times(7, i => circ(42 + i * 27, 146, 2.5, N.amber))}
${rect(20, 104, 12, 34, N.plum, 3)}${cls('n-a-piston', rect(14, 92, 24, 14, N.sea, 3) + rect(22, 104, 8, 20, '#dce8e4'))}
${rect(222, 128, 20, 24, N.brick, 3)}${rect(219, 124, 26, 7, N.coral, 3)}${cls('n-a-puff', circ(232, 116, 6, N.cream, 'opacity=".75"') + circ(238, 111, 4, N.cream, 'opacity=".75"'))}${cls('n-a-puff n-late', circ(230, 116, 5, N.cream, 'opacity=".7"'))}`)

const bin = () => shell('#ecbb72', '#7c4031', `
${rect(14, 16, 152, 84, '#c98a4b', 5)}${times(13, i => times(6, j => circ(24 + i * 11, 26 + j * 13, 1.2, '#a8683f')))}
<g transform="translate(40 26)">${cls('n-a-swing', rect(-3, 8, 6, 50, N.brick, 3) + rect(-15, 0, 30, 14, '#5d7377', 3) + rect(-15, 0, 30, 5, '#8fa5a8', 3) + circ(0, 4, 2, N.plum))}</g>
<g transform="translate(76 26)">${cls('n-a-swing n-late', path('M-7 0a9 9 0 1 0 14 0l0 9l-7 4l-7-4Z', '#8fa5a8') + rect(-4, 14, 8, 44, '#8fa5a8', 4) + circ(0, 50, 2.2, N.plum))}</g>
<g transform="translate(108 26)">${cls('n-a-swing', rect(-2, 22, 4, 32, '#c9d6d3', 1) + rect(-5, 0, 10, 26, N.coral, 4) + rect(-5, 8, 10, 3, N.brick))}</g>
<g transform="translate(140 28)">${cls('n-a-swing n-late', rect(-9, 0, 18, 14, N.teal, 5) + path('M-5 12H13L9 58L-1 62Z', '#c9d6d3') + line('M13 14l-3 5 2 4-3 5 2 4-3 5 2 4-3 5', '#8fa5a8', 2))}</g>
${path('M180 148V74Q180 54 208 54T236 74V148Z', '#7c4031')}${path('M188 148V84Q188 66 208 66T228 84V148Z', N.plum)}${cls('n-a-fire', path('M192 146Q188 126 200 116Q200 126 206 122Q204 106 214 98Q212 114 220 120Q228 132 224 146Z', N.coral) + path('M200 146Q197 134 207 126Q208 136 214 132Q218 140 216 146Z', N.butter))}${rect(194, 0, 28, 56, '#8f4d3c')}${times(4, i => line(`M194 ${10 + i * 13}H222`, '#7c4031', 1.5))}
@floor
${shade(92, 155, 64)}
${path('M58 116H132Q128 128 112 128L116 142H124V151H64V142H72L78 128Q62 128 58 116Z', '#4a5f64')}${rect(58, 113, 74, 5, '#8fa5a8', 2)}${rect(84, 109, 34, 5, N.coral, 1)}
<g transform="translate(30 108)">${cls('n-a-hammer', rect(0, -3, 62, 6, N.bark, 3) + rect(54, -12, 16, 24, '#5d7377', 3) + rect(54, 7, 16, 5, '#8fa5a8', 2), 'transform:rotate(-9deg)')}</g>${rect(18, 100, 20, 51, N.teal, 4)}${circ(30, 108, 6, N.butter)}
${cls('n-a-sparks', line('M108 104l10-12M114 107l15-7M98 103l-5-12M104 102l2-14', N.butter, 2.5))}`)

/** What the monitor shows once root is restored: morning. */
export const sunrise = (w: number, h: number) => `${rect(0, 0, w, h, '#f4a67c')}${rect(0, 0, w, h * 0.3, '#c9736b')}${rect(0, h * 0.24, w, h * 0.2, '#e58a72')}${cls('n-a-sun', circ(w / 2, h * 0.66, h * 0.34, '#ffdf9c', 'opacity=".45"') + circ(w / 2, h * 0.66, h * 0.25, '#ffe9b8'))}
${path(`M0 ${h * 0.72}L${w * 0.14} ${h * 0.48}L${w * 0.24} ${h * 0.62}L${w * 0.36} ${h * 0.44}L${w * 0.52} ${h * 0.7}L${w * 0.66} ${h * 0.5}L${w * 0.78} ${h * 0.64}L${w * 0.9} ${h * 0.46}L${w} ${h * 0.6}V${h}H0Z`, '#a8575a')}${path(`M0 ${h * 0.8}Q${w * 0.25} ${h * 0.62} ${w * 0.5} ${h * 0.76}T${w} ${h * 0.72}V${h}H0Z`, '#6b3b4c')}
${times(5, i => cls('n-a-cloud', rect(w * (0.06 + i * 0.2), h * (0.14 + (i % 3) * 0.09), w * 0.13, h * 0.035, '#ffe0c0', h * 0.02), `animation-delay:${-i * 5}s`))}`

export const ROOMS: Record<Exclude<RegionId, 'root'>, string> = { home: home(), tmp: tmp(), nvim: nvim(), motions: motions(), log: log(), etc: etc(), proc: proc(), bin: bin() }

/** Lamplight only: the same colours with the day taken out of them. */
export const dusk = (art: string) => unanimated(recolor(art, h => mix(mix(h, '#1a4a52', 0.26), '#06171c', 0.46)))
/** Night version of any drawing: same shapes, four fathoms down. */
export const asleep = (art: string) => unanimated(recolor(art, h => mix('#0e272c', '#2b5a60', Math.pow(lum(h), 1.3) * 0.9)))

// ---- the keeper --------------------------------------------------------------------------------
const head = `${circ(0, -52, 10.5, N.skin)}${circ(10, -51, 2.2, '#e5b288')}${path('M-11.5-50C-13-66 2-68 8-64C13-61 13-56 10.5-55C4-58-3-58-5-54C-5-50-8-46-11.5-50Z', N.plum)}${circ(5.5, -51.5, 1.5, N.plum)}${line('M5-46.5q2.5 1.2 4.5-.5', '#a8604a', 1.3)}`
const coat = `${rect(-16, -38, 9, 20, N.teal, 4)}${path('M-12-6L-9-36Q0-45 9-36L12-6Q0-2-12-6Z', N.coral)}${path('M2-5L2-41Q7-40 9-36L12-6Q7-4 2-5Z', N.brick)}${path('M-9-39Q0-33 9-39L9-34Q0-29-9-34Z', N.butter)}${line('M-7-36L-13-25', N.butter, 4)}`
const leg = (x: number, c: string) => cls(c, rect(x, -8, 7.5, 11, N.ink, 2) + path(`M${x} 2h8q4 1 4 5h-12Z`, N.plum))
/** Origin between the feet, faces right. */
export const keeper = `<g data-p="face"><g class="n-bob">${leg(-8, 'n-leg-a')}${leg(1, 'n-leg-b')}${coat}${head}<g class="n-lantern">${circ(25, -18, 34, 'url(#n-glow)')}${line('M6-31L24-32', N.skin, 5)}${line('M25-32V-28', N.plum, 2)}${rect(20, -28, 10, 13, '#ffe6a6', 2.5)}${rect(19, -29, 12, 3, N.plum, 1)}${rect(19, -16, 12, 3, N.plum, 1)}</g></g></g>`
export const keeperParts = { head, coat, legs: leg(-8, '') + leg(1, '') }
/** The little bird the machine was named for, perhaps. */
export const wren = group(`${cls('n-a-hopbird', `${line('M-2 0V-5M3 0V-5', '#8a5a3c', 1.3)}${path('M-10-9L-19-17L-15-7Z', '#8a5a3c')}${path('M-12-8C-12-18 2-21 8-18C14-17 14-9 8-6C2-2-10-2-12-8Z', '#a8714a')}${path('M-2-4C3-3 11-5 11-12C7-9 1-9-2-4Z', '#ffe3bd')}${path('M-8-9Q-3-16 3-11Q0-5-8-9Z', '#8a5a3c')}${path('M13-14l6 1.5-6 1.5Z', '#e9a45f')}${circ(8, -14, 1.5, N.plum)}`)}`)
