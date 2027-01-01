import { memo, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import { REGIONS } from '../../game/types.ts'
import type { RegionId } from '../../game/types.ts'
import type { MapProps, RegionView } from '../api.ts'
import { Art, Mark, ORDER, Spots, byId, circ, cls, far, html, line, lit, mix, move, oval, path, rect, seeded, times, unanimated, usePause, useParallax, useTrip, useWide } from './kit.tsx'
import type { Html, Pt, Spot } from './kit.tsx'
import { N } from './palette.ts'
import { RH, ROOMS, RW, asleep, dusk, keeper, sunrise, wren } from './rooms.ts'

type Box = [x: number, y: number, w: number, h: number]
type RoomId = keyof typeof ROOMS
interface Layout { key: string; W: number; H: number; s: number; rooms: Record<RoomId, Pt>; base: Box; shaft: [x: number, w: number]; mon: Box; scr: Box; ground: number; who: number }

const grid = (xs: number[], ys: number[], ids: RoomId[][]) =>
  Object.fromEntries(ids.flatMap((row, j) => row.map((id, i) => [id, [xs[i]!, ys[j]!]]))) as Record<RoomId, Pt>
const WIDE: Layout = {
  key: 'w', W: 1200, H: 870, s: 1, base: [44, 378, 1112, 430], shaft: [582, 36], mon: [322, 34, 556, 306], scr: [350, 60, 500, 234], ground: 806, who: 1,
  rooms: grid([66, 328, 622, 884], [400, 598], [['log', 'etc', 'proc', 'bin'], ['home', 'tmp', 'nvim', 'motions']]),
}
const TALL: Layout = {
  key: 't', W: 420, H: 912, s: 0.72, base: [8, 258, 404, 598], shaft: [198, 24], mon: [58, 44, 304, 186], scr: [74, 60, 272, 138], ground: 854, who: 0.8,
  rooms: grid([16, 224], [268, 414, 560, 706], [['proc', 'bin'], ['log', 'etc'], ['nvim', 'motions'], ['home', 'tmp']]),
}

const boxOf = (l: Layout, id: RegionId): Box => (id === 'root' ? l.scr : [...l.rooms[id], RW * l.s, RH * l.s])
const mid = (l: Layout, id: RegionId): Pt => { const [x, y, w, h] = boxOf(l, id); return [x + w / 2, y + h / 2] }
const stand = (l: Layout, id: RegionId): Pt =>
  id === 'root' ? [l.scr[0] + l.scr[2] * 0.8, l.scr[1] + l.scr[3] - 8] : [l.rooms[id][0] + (id === 'motions' ? 196 : id === 'nvim' ? 234 : 206) * l.s, l.rooms[id][1] + 167 * l.s]
const way = (l: Layout) => (a: RegionId, b: RegionId): Pt[] => {
  const A = stand(l, a), B = stand(l, b), shaft = l.shaft[0] + l.shaft[1] / 2
  return Math.abs(A[1] - B[1]) < 2 ? [A, B] : [A, [shaft, A[1]], [shaft, B[1]], B]
}

const pine = (x: number, y: number, s: number, f: string) => move(x, y, `${rect(-2, -8, 4, 10, f)}${path('M0-64L11-44H6L16-26H9L20-6H-20L-9-26H-16L-6-44H-11Z', f)}`, s)
const cloud = (x: number, y: number, s: number, f: string) => move(x, y, path('M-60 0a14 14 0 0 1 4-27a24 24 0 0 1 44-9a18 18 0 0 1 32 8a15 15 0 0 1 24 28Z', f), s)

// ---- backdrop ----------------------------------------------------------------------------------
const sky = ({ W, H }: Layout) => {
  const rnd = seeded(7)
  const dust = times(W > 600 ? 190 : 110, () => { const t = rnd(), off = (rnd() + rnd() + rnd() - 1.5) * 170; return circ(-20 + t * (W + 40), 330 - t * 300 + off, 0.5 + rnd() * 0.7, '#cfe8dc', `opacity="${(0.2 + rnd() * 0.4).toFixed(2)}"`) })
  return rect(-40, -40, W + 80, H + 80, 'url(#n-sky)') + path(`M-40 420Q${W * 0.4} 210 ${W + 40} -60V120Q${W * 0.5} 330 -40 560Z`, '#3a7772', 'opacity=".16"') + path(`M-40 380Q${W * 0.4} 190 ${W + 40} -20V60Q${W * 0.5} 270 -40 470Z`, '#5a9a8e', 'opacity=".1"') + dust
}
const stars = ({ W, H }: Layout) => {
  const rnd = seeded(21), sets = ['', '', '', '']
  for (let i = 0; i < (W > 600 ? 110 : 64); i++) {
    const x = rnd() * W, y = rnd() * H * 0.52, big = i % 9 === 0
    sets[i % 4] += big ? path(`M${x.toFixed(1)} ${(y - 4).toFixed(1)}l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z`, N.cream) : circ(x, y, 0.8 + rnd() * 1.1, N.cream)
  }
  return sets.map((s, i) => cls('n-twinkle', s, `animation-delay:${-i * 1.3}s`)).join('')
}
const aurora = ({ W }: Layout) => times(3, i => cls('n-ribbon', path(`M-60 ${200 - i * 44}Q${W * 0.2} ${70 - i * 40} ${W * 0.45} ${170 - i * 40}T${W + 60} ${100 - i * 30}V${-20 - i * 40}Q${W * 0.7} ${60 - i * 30} ${W * 0.45} ${20 - i * 30}T-60 ${70 - i * 40}Z`, 'url(#n-aurora)', `opacity="${0.5 - i * 0.1}"`), `animation-delay:${-i * 3}s`))
const moonAndClouds = ({ W }: Layout) => {
  const [x, y, s] = W > 600 ? [176, 138, 1] : [46, 62, 0.56]
  return move(x!, y!, `${circ(0, 0, 150, 'url(#n-moon)')}${circ(0, 0, 50, N.cream)}${circ(-16, -14, 9, '#ecd9b6')}${circ(14, 12, 13, '#ecd9b6')}${circ(18, -20, 5, '#ecd9b6')}${circ(-20, 20, 5, '#ecd9b6')}${path('M10-49A50 50 0 1 1-24 44A56 56 0 0 0 10-49Z', '#e6cfa4', 'opacity=".55"')}`, s)
    + cls('n-drift', cloud(W * 0.14, 210, 1.1, '#2b5f62') + cloud(W * 0.9, 130, 0.9, '#2b5f62') + cloud(W * 0.55, 60, 0.7, '#2b5f62')) + cls('n-drift n-far', cloud(W * 0.3, 300, 1.5, '#255659') + cloud(W * 0.82, 262, 1.3, '#255659'))
    + cls('n-meteor', line(`M${W * 0.72} 50l74-26`, N.cream, 2) + circ(W * 0.72, 50, 2.2, '#ffffff'))
}
const hills = ({ W, ground }: Layout) => {
  const g = ground, pylon = (x: number, y: number, s: number) => move(x, y, line('M-10 0L0-62L10 0M-7-18H7M-5-34H5M-16-50H16M-12-42H12', '#173f45', 2.5), s)
  return path(`M-40 ${g - 210}Q${W * 0.1} ${g - 330} ${W * 0.28} ${g - 250}T${W * 0.66} ${g - 270}T${W + 40} ${g - 300}V${g + 90}H-40Z`, '#235558')
    + path(`M-40 ${g - 120}Q${W * 0.14} ${g - 250} ${W * 0.34} ${g - 150}T${W * 0.72} ${g - 170}T${W + 40} ${g - 190}V${g + 90}H-40Z`, '#1c484c')
    + (W > 600 ? pylon(20, g - 168, 0.9) + pylon(W - 18, g - 176, 1) + line(`M-40 ${g - 210}Q-10 ${g - 190} 6 ${g - 213}M34 ${g - 213}Q40 ${g - 190} 46 ${g - 200}`, '#173f45', 1.5) : '')
}
const windows = ({ W, ground }: Layout, i: number) => {
  const [x, y] = W > 600 ? ([[12, 172], [34, 146], [1188, 196], [1172, 168], [12, 112], [36, 88], [1186, 130], [1170, 100], [14, 62]] as Pt[])[i]! : [0, 0]
  return { house: W > 600 ? path(`M${x - 9} ${ground - y}v-11l9-8 9 8v11Z`, '#0c2a2f') + rect(x - 3, ground - y - 9, 6, 6, '#1f4a50') : '', light: W > 600 ? rect(x - 3, ground - y - 9, 6, 6, N.butter) + circ(x, ground - y - 6, 15, 'url(#n-glow)') : '' }
}

// ---- the machine -------------------------------------------------------------------------------
const machine = (l: Layout) => {
  const [bx, by, bw, bh] = l.base, [mx, my, mw, mh] = l.mon, [sx, sy, sw, sh] = l.scr, [hx, hw] = l.shaft, wide = l.W > 600, cx = l.W / 2, r0 = wide ? 30 : 18
  const roof = wide ? `
    ${line(`M120 ${by}V${by - 74}M104 ${by - 52}H136M109 ${by - 62}H131M114 ${by}L120 ${by - 30}L126 ${by}`, '#3f7075', 4)}${cls('n-beacon', circ(120, by - 78, 5, N.coral) + circ(120, by - 78, 20, 'url(#n-hot)'))}
    ${rect(196, by - 40, 74, 42, '#356469', 6)}${times(5, i => rect(206 + i * 12, by - 32, 6, 26, '#1d4449', 3))}${rect(190, by - 44, 86, 8, '#4b8085', 3)}
    <g transform="translate(1012 ${by})">${line('M0 0L8-34M18 0L8-34', '#3f7075', 5)}<g class="n-dish">${path('M-26-66Q-30-24 20-26Z', '#5a9296')}${path('M-26-66Q-6-52 20-26Q-16-30-26-66Z', '#2f6469')}${line('M-3-46L10-60', '#5a9296', 3)}${circ(11, -61, 4, N.coral)}</g></g>
    ${rect(922, by - 54, 44, 56, '#356469', 5)}${rect(916, by - 58, 56, 8, '#4b8085', 3)}${cls('n-smoke', circ(944, by - 72, 9, '#5d8a88', 'opacity=".5"'))}${cls('n-smoke n-late', circ(944, by - 72, 12, '#5d8a88', 'opacity=".4"'))}` : ''
  return `${oval(cx, l.ground + 8, bw * 0.54, wide ? 24 : 12, '#071a1d', 'opacity=".55"')}
  ${wide ? line(`M${bx + bw - 6} ${by + bh - 70}C${l.W + 10} ${by + bh - 60} ${l.W - 30} ${by + 180} ${l.W + 30} ${by + 130}`, '#0b2024', 13) + line(`M${bx + bw - 6} ${by + bh - 73}C${l.W + 7} ${by + bh - 63} ${l.W - 33} ${by + 180} ${l.W + 27} ${by + 127}`, '#24525a', 3) : ''}
  ${roof}
  ${path(`M${cx - mw * 0.16} ${my + mh - 6}H${cx + mw * 0.16}L${cx + mw * 0.24} ${by + 6}H${cx - mw * 0.24}Z`, '#1f4a50')}${path(`M${cx - mw * 0.16} ${my + mh - 6}H${cx}V${by + 6}H${cx - mw * 0.24}Z`, '#2a5a60')}
  ${rect(hx, my + mh - 20, hw, by - my - mh + 30, '#0b2125')}
  ${rect(mx + 12, my + 8, mw, mh, '#12363b', r0 + 6)}${rect(mx, my, mw, mh, 'url(#n-case)', r0 + 6)}${line(`M${mx + r0} ${my + 3}H${mx + mw - r0}`, '#7db0af', 3, 'opacity=".7"')}
  ${rect(sx - 10, sy - 10, sw + 20, sh + 20, '#16393e', r0)}${rect(sx, sy, sw, sh, '#081a1d', r0 - 8)}
  ${times(wide ? 9 : 5, i => rect(mx + mw - 34 - i * 11, my + mh - 25, 5, 13, '#1a4046', 2))}${cls('n-beacon n-late', circ(mx + 32, my + mh - 18, 6, N.coral))}${circ(mx + 54, my + mh - 18, 6, '#1a4046')}${rect(mx + 70, my + mh - 21, wide ? 60 : 34, 6, '#1a4046', 3)}
  ${rect(bx + 12, by + 8, bw, bh, '#12363b', r0)}${rect(bx, by, bw, bh, 'url(#n-case)', r0)}${line(`M${bx + r0} ${by + 3}H${bx + bw - r0}`, '#7db0af', 3, 'opacity=".7"')}
  ${rect(bx + 11 * l.s, by + 11 * l.s, bw - 22 * l.s, bh - 22 * l.s, '#0c2327', r0 - 8)}
  ${[[bx + 8, by + bh - 9], [bx + bw - 8, by + bh - 9], [bx + bw - 8, by + 12], [bx + 8, by + 12]].map(([x, y]) => circ(x!, y!, 2.6, '#1a4046')).join('')}
  ${[0.12, 0.86].map(t => path(`M${bx + bw * t - 30} ${by + bh - 2}h60l-8 14h-44Z`, '#173f45')).join('')}
  ${rect(hx, by + 2, hw, bh - 16, '#0a1f23')}${line(`M${hx + 7} ${my + mh - 18}V${by + bh - 18}M${hx + hw - 7} ${my + mh - 18}V${by + bh - 18}`, '#3f7075', wide ? 3 : 2)}${times(Math.floor((by + bh - my - mh) / 15), i => line(`M${hx + 7} ${my + mh - 10 + i * 15}H${hx + hw - 7}`, '#3f7075', wide ? 2.5 : 1.8))}
`
}
const wires = (l: Layout) => {
  const x0 = l.shaft[0] + 2, x1 = l.shaft[0] + l.shaft[1] - 2, top = l.scr[1] + l.scr[3] + 12, end = l.base[1] + l.base[3] - 20
  return line(`M${x0} ${end}V${top}`, N.butter, 2, 'opacity=".55"') + line(`M${x1} ${end}V${top}`, N.coral, 2, 'opacity=".55"')
    + times(4, i => cls('n-pulse', circ(i % 2 ? x1 : x0, end, 3.5, '#fff3cf') + circ(i % 2 ? x1 : x0, end, 12, 'url(#n-glow)'), `--run:${top - end}px;animation-delay:${-i * 1.1}s`))
}
/** Nine bulbs strung from the monitor to the roof, one for each repaired region. */
const bulb = (l: Layout, i: number) => {
  const [mx, my, mw] = l.mon, by = l.base[1], left = i < 5, k = left ? i : i - 5, t = (k + 1) / (left ? 6 : 5)
  const a: Pt = left ? [mx + 14, my + 26] : [mx + mw - 14, my + 26], b: Pt = left ? [l.base[0] + 14, by] : [l.base[0] + l.base[2] - 14, by], sag = l.W > 600 ? 60 : 24
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * sag] as Pt
}
const strings = (l: Layout) => {
  const [mx, my, mw] = l.mon, by = l.base[1], sag = l.W > 600 ? 120 : 48
  return [[mx + 14, l.base[0] + 14], [mx + mw - 14, l.base[0] + l.base[2] - 14]].map(([a, b]) => line(`M${a} ${my + 26}Q${(a! + b!) / 2} ${(my + 26 + by) / 2 + sag} ${b} ${by}`, '#0b2024', 2)).join('')
    + times(9, i => { const [x, y] = bulb(l, i); return rect(x - 2.5, y - 2, 5, 5, '#0b2024') + circ(x, y + 7, 5.5, '#24494e') })
}
const ground = (l: Layout) => {
  const { W, H, ground: g } = l, wide = W > 600
  return path(`M-40 ${g - 6}Q${W * 0.3} ${g - 22} ${W * 0.5} ${g - 6}T${W + 40} ${g - 12}V${H + 60}H-40Z`, '#0c282c')
    + (wide ? pine(16, g + 14, 1.5, '#0a2226') + pine(46, g + 24, 1, '#0c282c') + pine(W - 12, g + 18, 1.7, '#0a2226') : '')
}
const front = (l: Layout) => {
  const { W, H, ground: g } = l, rnd = seeded(4)
  return path(`M-40 ${g + 26}Q${W * 0.3} ${g + 10} ${W * 0.55} ${g + 28}T${W + 40} ${g + 20}V${H + 60}H-40Z`, '#08191c')
    + times(Math.round(W / 16), i => { const x = i * 16 + rnd() * 10, h = 8 + rnd() * 13; return path(`M${x.toFixed(1)} ${g + 30}q${(rnd() * 6 - 3).toFixed(1)} ${(-h * 0.6).toFixed(1)} ${(rnd() * 8 - 4).toFixed(1)} ${(-h).toFixed(1)}q2 ${(h * 0.6).toFixed(1)} 4 ${h.toFixed(1)}Z`, '#08191c') })
    + times(Math.round(W / 110) + 3, i => cls('n-fly', circ(30 + rnd() * (W - 60), g - 4 + rnd() * 30, 2.2, '#ffe9a8') + '', `animation-delay:${(-rnd() * 9).toFixed(1)}s`))
}

// ---- rooms -------------------------------------------------------------------------------------
const boards = line('M26 140L222 34M30 36L220 132', '#1f474c', 20) + line('M26 136L222 30M30 32L220 128', '#2f6268', 3) + [[34, 132], [214, 42], [38, 44], [212, 124]].map(([x, y]) => circ(x!, y!, 3, '#0e272c')).join('')
const lamp = `${circ(125, 60, 110, 'url(#n-glow)')}${line('M125 0V30', '#0e272c', 2)}${circ(125, 34, 6, '#ffe6a6')}`
const standby = circ(234, 16, 3.5, '#d9583d')
const moth = (x: number, y: number, late: number) => cls('n-moth', `<g transform="translate(${x} ${y})">${cls('n-wing', path('M0 0Q-5-6-6-2T-3 3ZM0 0Q5-6 6-2T3 3Z', '#f7e6c4'))}</g>`, `animation-delay:${late}s`)
const LIT = Object.fromEntries(Object.entries(ROOMS).map(([id, a]) => [id, html(a + rect(0, 0, RW, RH, 'url(#n-warm)', 9))])) as Record<RoomId, Html>
const DARK = Object.fromEntries(Object.entries(ROOMS).map(([id, a]) => [id, html(asleep(a))])) as Record<RoomId, Html>
const DUSK = Object.fromEntries(Object.entries(ROOMS).map(([id, a]) => [id, html(dusk(a))])) as Record<RoomId, Html>
const LAMP = html(lamp), BOARDS = html(boards), STANDBY = html(standby)

const power = (v: RegionView) => ({ '--lit': lit(v) }) as CSSProperties
const kind = (v: RegionView) => `is-${v.state}${v.rusty ? ' is-rusty' : ''}`

const Room = memo(function Room({ id, v, at, s, here }: { id: RoomId; v: RegionView; at: Pt; s: number; here: boolean }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]}) scale(${s})`}>
      <g className={`n-room ${kind(v)}`} data-r={id} style={power(v)}>
        <g clipPath="url(#n-room)">
          {/* a repaired room that flickers needs its dusk behind it */}
          <Art art={v.state === 'locked' || v.state === 'soon' ? DARK[id] : DUSK[id]} />
          {(v.state === 'repaired' || v.state === 'open') && <Art art={LIT[id]} className="n-lit" />}
          {v.state === 'open' && <Art art={LAMP} className="n-hail" />}
          {v.state === 'locked' && <Art art={STANDBY} className="n-beacon" />}
          {v.state === 'soon' && <Art art={BOARDS} />}
        </g>
        <rect className={`n-frame${here ? ' is-here' : ''}`} x="-4" y="-4" width={RW + 8} height={RH + 8} rx="12" />
      </g>
    </g>
  )
})

/** The boot log: one line for each region, ticked off as it comes back. */
const bootLine = (l: Layout, id: RegionId, i: number, ok: boolean) => {
  const [x, y, w, h] = l.scr, name = REGIONS.find(r => r.id === id)!.path
  return `<text x="${x + (i % 2 ? w * 0.67 : w * 0.06)}" y="${y + h * (0.5 + Math.floor(i / 2) * 0.125)}" font-family="Fragment Mono, monospace" font-size="12.5" fill="${ok ? N.mint : '#3d7a7d'}">${ok ? '[ok]' : '[  ]'} ${name}</text>`.replace('12.5', '12.5').replace('[  ]', '[&#160;&#160;]')
}
const screenArt = (l: Layout) => {
  const [x, y, w, h] = l.scr
  return {
    off: html(move(x, y, `${times(Math.floor(h / 8), i => rect(6, 6 + i * 8, w - 12, 1, '#123238'))}${line(`M${w * 0.06} ${h * 0.1}Q${w / 2} ${h * 0.03} ${w * 0.94} ${h * 0.1}`, '#2f5f63', 3)}`)),
    ask: html(move(x + w / 2, y + h * 0.56, `${path('M-17-4V-13a17 17 0 0 1 34 0V-4H24V30H-24V-4ZM-9-4H9V-13a9 9 0 0 0-18 0Z', '#3d7a7d', 'fill-rule="evenodd"')}${circ(0, 10, 4.5, '#0a1d20')}${rect(-2, 11, 4, 10, '#0a1d20')}`, l.s)),
    open: html(move(x, y, rect(0, 0, w, h, '#143c42', 16) + `<text x="${w / 2}" y="${h * 0.64}" text-anchor="middle" font-family="Fragment Mono, monospace" font-size="${h * 0.3}" fill="${N.butter}">#</text>` + cls('n-a-caret', rect(w / 2 + h * 0.14, h * 0.45, h * 0.09, h * 0.2, N.butter)))),
    on: html(`<g transform="translate(${x} ${y})" clip-path="url(#n-scr-${l.key})">${sunrise(w, h)}<text x="${w / 2 - h * 0.05}" y="${h * 0.79}" text-anchor="middle" font-family="Fragment Mono, monospace" font-weight="700" font-size="${h * 0.36}" fill="#5b2f3c">#</text>${cls('n-a-caret', rect(w / 2 + h * 0.1, h * 0.55, h * 0.1, h * 0.24, '#5b2f3c'))}${cls('n-a-flight', move(w * 0.2, h * 0.3, path('M0 0Q-8-10-18-6Q-8-4-2 4Q4-4 16-8Q6-10 0 0Z', '#5b2f3c'), l.s))}</g>`),
    glare: html(path(`M${x + w * 0.06} ${y + h * 0.9}L${x + w * 0.34} ${y + 6}H${x + w * 0.46}L${x + w * 0.18} ${y + h * 0.9}Z`, '#ffffff', 'opacity=".045"')),
  }
}

// ---- celebration -------------------------------------------------------------------------------
/** A wave of light from the repaired room, up the shaft, out of the roof and across the sky. One-shot, rests invisible. */
const surgeArt = (l: Layout, from: RegionId) => {
  const c = mid(l, from), reach = Math.hypot(l.W, l.H), rnd = seeded(from.length * 31 + from.charCodeAt(0)), sh = l.scr[3], shaft = l.shaft[0] + l.shaft[1] / 2, end = l.base[1] + l.base[3] - 16
  const wait = (p: Pt) => (far(c, p) / reach) * 1.05
  const late = (d: number) => `animation-delay:${d.toFixed(2)}s`
  return cls('n-s-veil', rect(-40, -40, l.W + 80, l.H + 80, '#061518'))
    + cls('n-s-sky', aurora(l))
    + `<g transform="translate(${c[0]} ${c[1]})">${cls('n-s-bloom', circ(0, 0, 130 * l.s + 60, 'url(#n-hail)'))}${cls('n-s-ring', circ(0, 0, reach * 0.62, 'url(#n-wave)') + `<circle r="${reach * 0.55}" fill="none" stroke="#fff8e6" stroke-width="5"/>`)}${cls('n-s-ring', `<circle r="${reach * 0.5}" fill="none" stroke="${N.coral}" stroke-width="12" opacity=".7"/>`, late(0.16))}</g>`
    + ORDER.map(id => {
      const [x, y, w, h] = boxOf(l, id), when = late(wait(mid(l, id)))
      const glimpse = id === 'root' ? move(x, y, `<g clip-path="url(#n-scr-${l.key})">${unanimated(sunrise(w, h))}</g>`) : move(x, y, `<g clip-path="url(#n-room)">${unanimated(ROOMS[id])}</g>`, l.s)
      return cls('n-s-glimpse', glimpse, when) + cls('n-s-flash', rect(x - 5, y - 5, w + 10, h + 10, '#fff3cf', 12), when)
    }).join('')
    + `<g transform="translate(${shaft} ${end})">${cls('n-s-column', rect(-l.shaft[1] / 2, l.scr[1] + sh - end, l.shaft[1], end - l.scr[1] - sh, '#fff3cf', 6), late(0.3))}</g>`
    + times(9, i => { const [x, y] = bulb(l, i); return `<g transform="translate(${x.toFixed(1)} ${(y + 7).toFixed(1)})">${cls('n-s-pop', circ(0, 0, 30, 'url(#n-hail)') + circ(0, 0, 6, '#ffffff'), late(0.55 + i * 0.09))}</g>` })
    + times(l.W > 600 ? 44 : 26, i => { const a = rnd() * 6.28, d = 30 + rnd() * 90 * l.s, x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d * 0.7, f = [N.butter, N.coral, N.cream, N.mint][i % 4]!; return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${cls('n-s-spark', i % 3 ? circ(0, 0, 2 + rnd() * 3, f) : path('M0-8L2-2 8 0 2 2 0 8-2 2-8 0-2-2Z', f), `--x:${(Math.cos(a) * (80 + rnd() * 240) * l.s).toFixed(0)}px;--y:${(-120 - rnd() * 320 * l.s).toFixed(0)}px;${late(0.1 + rnd() * 0.6)}`)}</g>` })
    + times(6, i => `<g transform="translate(${(l.W * (0.12 + i * 0.17)).toFixed(0)} ${(40 + ((i * 53) % 130)).toFixed(0)})">${cls('n-s-comet', line('M0 0L-90 34', N.cream, 2.5) + circ(0, 0, 3, '#ffffff'), late(1 + i * 0.12))}</g>`)
}

/** Rays that open behind the monitor when the wave arrives. */
const surgeBack = (l: Layout) => {
  const [x, y, w, h] = l.scr
  return `<g transform="translate(${x + w / 2} ${y + h / 2})">${cls('n-s-rays', circ(0, 0, w * 0.9, 'url(#n-hail)') + times(14, i => `<path d="M-14 0L-70 -900H70L14 0Z" fill="url(#n-beam)" transform="rotate(${(i * 360) / 14})"/>`))}</g>`
}

// ---- component ---------------------------------------------------------------------------------
const build = (l: Layout) => {
  const room = (id: RegionId): Spot => { const [x, y, w, h] = boxOf(l, id); return { x, y, w, h } }
  return {
    l, way: way(l), size: [l.W, l.H] as Pt, spots: Object.fromEntries(ORDER.map(id => [id, room(id)])) as Record<RegionId, Spot>,
    sky: html(sky(l)), stars: html(stars(l)), aurora: html(aurora(l)), moon: html(moonAndClouds(l)), hills: html(hills(l) + ORDER.map((_, i) => windows(l, i).house).join('')), windows: ORDER.map((_, i) => html(windows(l, i).light)),
    boot: ORDER.slice(0, 8).map((id, i) => [html(bootLine(l, id, i, false)), html(bootLine(l, id, i, true))] as const), ground: html(ground(l)), machine: html(machine(l)), wires: html(wires(l)), strings: html(strings(l)),
    bulbs: ORDER.map((_, i) => { const [x, y] = bulb(l, i), f = [N.butter, N.coral, N.mint][i % 3]!; return html(circ(x, y + 7, 22, 'url(#n-glow)') + circ(x, y + 7, 5.5, mix(f, '#ffffff', 0.35))) }),
    front: html(front(l)), screen: screenArt(l), moths: html(moth(0, 0, 0) + moth(20, 14, -3.4)),
    spill: (Object.entries(l.rooms) as [RoomId, Pt][]).map(([id, [x, y]]) => ({ id, art: y + RH * l.s > l.base[1] + l.base[3] - 30 * l.s - 8 ? html(path(`M${x + 24 * l.s} ${l.ground + 6}h${(RW - 48) * l.s}l${30 * l.s} ${l.H - l.ground}h${-(RW + 12) * l.s}Z`, N.butter, 'opacity=".15"')) : null })),
  }
}
const cache: Record<string, ReturnType<typeof build>> = {}
const KEEPER = html(keeper), WREN = html(wren)
const defs = html(`<clipPath id="n-room"><rect width="${RW}" height="${RH}" rx="9"/></clipPath>${[WIDE, TALL].map(l => `<clipPath id="n-scr-${l.key}"><rect width="${l.scr[2]}" height="${l.scr[3]}" rx="${l.W > 600 ? 22 : 10}"/></clipPath>`).join('')}<linearGradient id="n-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b2227"/><stop offset=".55" stop-color="#1d4c50"/><stop offset="1" stop-color="#2f6b68"/></linearGradient>
<linearGradient id="n-case" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#427479"/><stop offset=".5" stop-color="#2c595e"/><stop offset="1" stop-color="#1f474c"/></linearGradient>
<radialGradient id="n-glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".62"/><stop offset=".4" stop-color="#ffd27a" stop-opacity=".24"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
<radialGradient id="n-hail"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#ffe9b8" stop-opacity=".9"/><stop offset="1" stop-color="#ffb37a" stop-opacity="0"/></radialGradient>
<radialGradient id="n-hot"><stop offset="0" stop-color="#ff7d5c" stop-opacity=".6"/><stop offset="1" stop-color="#ff7d5c" stop-opacity="0"/></radialGradient>
<radialGradient id="n-moon"><stop offset="0" stop-color="#fff1d6" stop-opacity=".32"/><stop offset=".5" stop-color="#cfe8dc" stop-opacity=".1"/><stop offset="1" stop-color="#cfe8dc" stop-opacity="0"/></radialGradient>
<radialGradient id="n-warm" cx=".5" cy=".35" r=".8"><stop offset=".3" stop-color="#fff1c8" stop-opacity=".12"/><stop offset="1" stop-color="#3b1830" stop-opacity=".26"/></radialGradient>
<radialGradient id="n-aura"><stop offset="0" stop-color="#ffcf8a" stop-opacity=".5"/><stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/></radialGradient>
<radialGradient id="n-wave"><stop offset=".55" stop-color="#ffd27a" stop-opacity="0"/><stop offset=".86" stop-color="#ffe3a6" stop-opacity=".55"/><stop offset="1" stop-color="#ffb37a" stop-opacity="0"/></radialGradient>
<linearGradient id="n-aurora" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd8c0" stop-opacity="0"/><stop offset=".7" stop-color="#7fe0c0" stop-opacity=".5"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></linearGradient>
<linearGradient id="n-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff3cf" stop-opacity=".9"/><stop offset=".45" stop-color="#ffe0a0" stop-opacity=".3"/><stop offset="1" stop-color="#9fd8c0" stop-opacity="0"/></linearGradient>`)

export function Map({ regions, at, onPick, surge }: MapProps) {
  const box = useRef<HTMLDivElement>(null), who = useRef<SVGGElement>(null)
  const l = useWide(box) ? WIDE : TALL
  const a = (cache[l.key] ??= build(l))
  usePause(box)
  useParallax(box)
  useTrip(who, at, a.way, l.W > 600 ? 420 : 260)
  const party = useMemo(() => (surge ? { front: html(surgeArt(l, surge)), back: html(surgeBack(l)) } : null), [surge, l])
  const v = byId(regions), root = v.root, done = regions.filter(x => x.state === 'repaired').length, all = regions.length ? done / regions.length : 0
  const [hx, hy] = stand(l, at), glow = [l.W / 2, l.base[1] + l.base[3] * 0.4]
  return (
    <div ref={box} className={`n-map n-${l.key}`} style={{ aspectRatio: `${l.W} / ${l.H}` }}>
      <svg viewBox={`0 0 ${l.W} ${l.H}`} aria-hidden="true" focusable="false">
        <defs dangerouslySetInnerHTML={defs} />
        <Art art={a.sky} />
        <Art art={a.stars} data-depth={3} />
        <Art art={a.aurora} className="n-aurora" style={{ opacity: all * all }} />
        <Art art={a.moon} data-depth={7} />
        <Art art={a.hills} data-depth={11} />
        <g data-depth={11}>{a.windows.map((w, i) => <Art key={i} art={w} className="n-fade" style={{ opacity: i < done ? 1 : 0 }} />)}</g>
        <ellipse className="n-fade" cx={glow[0]} cy={glow[1]} rx={l.W * 0.72} ry={l.H * 0.56} fill="url(#n-aura)" style={{ opacity: 0.15 + all * 0.85 }} />
        {party && <Art key={`back-${surge}`} art={party.back} className="n-surge" />}
        <Art art={a.ground} />
        <Art art={a.machine} />
        <Art art={a.wires} className="n-wires n-fade" style={{ opacity: done ? 1 : 0 }} />
        <Art art={a.strings} />
        {a.bulbs.map((b, i) => <Art key={i} art={b} className="n-bulb" style={{ opacity: i < done ? 1 : 0, animationDelay: `${-i * 0.7}s` }} />)}
        {a.spill.map(({ id, art }) => art && v[id] && <Art key={id} art={art} className="n-fade" style={{ opacity: lit(v[id]) }} />)}
        {root && (
          <g className={`n-room ${kind(root)}`} data-r="root" style={power(root)}>
            <Art art={a.screen.off} />
            {(root.state === 'locked' || root.state === 'soon') && <Art art={a.screen.ask} />}
            {root.state !== 'repaired' && l.W > 600 && a.boot.map(([off, on], i) => <Art key={i} art={v[ORDER[i]!]?.state === 'repaired' ? on : off} />)}
            {root.state === 'open' && <Art art={a.screen.open} className="n-hail" />}
            {root.state === 'repaired' && <Art art={a.screen.on} className="n-lit" />}
            <Art art={a.screen.glare} />
            <rect className={`n-frame${at === 'root' ? ' is-here' : ''}`} x={l.scr[0] - 3} y={l.scr[1] - 3} width={l.scr[2] + 6} height={l.scr[3] + 6} rx="20" />
          </g>
        )}
        {(Object.keys(l.rooms) as RoomId[]).map(id => v[id] && <Room key={id} id={id} v={v[id]} at={l.rooms[id]} s={l.s} here={at === id} />)}
        {(['nvim', 'log'] as const).map(id => v[id]?.state === 'repaired' && <g key={id} transform={`translate(${l.rooms[id][0] + (id === 'nvim' ? 200 : 172) * l.s} ${l.rooms[id][1] + 30 * l.s}) scale(${l.s})`}><Art art={a.moths} /></g>)}
        <g transform={`translate(${l.mon[0] + l.mon[2] * 0.7} ${l.mon[1] + 1}) scale(${l.W > 600 ? 1.5 : 1})`}><Art art={WREN} /></g>
        <g ref={who} className="n-who" style={{ transform: `translate(${hx}px, ${hy}px)` }}><g transform={`scale(${l.who})`}><Art art={KEEPER} /></g></g>
        <Art art={a.front} data-depth={-9} />
        {party && <Art key={`front-${surge}`} art={party.front} className="n-surge" />}
      </svg>
      <Spots p="n-" size={a.size} regions={regions} spots={a.spots} at={at} onPick={onPick} extra={id => (id === 'root' ? 'n-screen' : '')}
        label={x => <span className="n-tag"><Mark state={x.state} />{x.path}</span>} />
    </div>
  )
}
