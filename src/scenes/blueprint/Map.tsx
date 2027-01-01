import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import type { RegionId } from '../../game/types.ts'
import type { MapProps, RegionView } from '../api.ts'
import { Art, Mark, ORDER, Spots, byId, circ, far, html, isStill, line, lit, move, path, rect, seeded, stateWord, times, travel, useParallax, usePause, useTrip, useWide } from '../night/kit.tsx'
import type { Html, Pt, Spot } from '../night/kit.tsx'
import { DIORAMAS, LOOP } from './dioramas.ts'
import { BG, INK, LINE, MINT, P, RED, SOFT, SUN, WHITE, box, tint, wire } from './iso.ts'
import { fitter, wren } from './people.ts'

const TX = 150, HW = 147, HH = 64.6, T = 12
const ROWS: RegionId[][] = [['root'], ['proc', 'bin'], ['log', 'etc'], ['nvim', 'motions'], ['home', 'tmp']]
interface Sheet { key: 'w' | 't'; W: number; H: number; cx: number; s: number; rows: number[] }
const WIDE: Sheet = { key: 'w', W: 1200, H: 916, cx: 600, s: 1, rows: [152, 318, 486, 654, 822] }
const TALL: Sheet = { key: 't', W: 420, H: 800, cx: 210, s: 0.68, rows: [118, 272, 424, 576, 728] }
const rowOf = (id: RegionId) => ROWS.findIndex(r => r.includes(id))
const side = (id: RegionId) => (id === 'root' ? 0 : ROWS[rowOf(id)]![0] === id ? -1 : 1)
const mid = (l: Sheet, id: RegionId): Pt => [l.cx + side(id) * TX * l.s, l.rows[rowOf(id)]!]
const stand = (l: Sheet, id: RegionId): Pt => { const [x, y] = mid(l, id); return id === 'root' ? [x + 62 * l.s, y + 40 * l.s] : [x - side(id) * (id === 'nvim' ? 110 : 96) * l.s, y + 50 * l.s] }
const way = (l: Sheet) => (a: RegionId, b: RegionId): Pt[] => {
  const p = stand(l, a), q = stand(l, b)
  return rowOf(a) === rowOf(b) ? [p, q] : [p, [l.cx, p[1]], [l.cx, q[1]], q]
}

// ---- plates ------------------------------------------------------------------------------------
const pen = `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`
/** Half a plate: the two together make one long hexagon with a seam down the middle. */
const half = (d: number) => {
  const x = (v: number) => d * v
  return path(`M${x(TX + HW)} 0L${x(TX)} ${HH}V${HH + T}L${x(TX + HW)} ${T}Z`, d < 0 ? P[1] : P[2], pen) + path(`M${x(TX)} ${HH}H0V${HH + T}H${x(TX)}Z`, '#c6d7f4', pen)
    + path(`M${x(TX + HW)} 0L${x(TX)} ${-HH}H0V${HH}H${x(TX)}Z`, P[0], pen)
    + line(`M${x(TX + HW - 22)} 0L${x(TX - 4)} ${-HH + 9}H${x(10)}V${HH - 9}H${x(TX - 4)}Z`, '#b4cbef', 1.3) + [[TX + HW - 14, 0], [TX, HH - 5], [TX, -HH + 5]].map(([a, b]) => circ(x(a!), b!, 2, '#94b0e0')).join('')
}
const rootPlate = box(-95, -95, -T, 190, 190, T, P) + line('M-142 0L0 -62L142 0L0 62Z', '#b4cbef', 1.3)
const placed = (id: RegionId) => (id === 'root' ? rootPlate + DIORAMAS.root : half(side(id)) + move(side(id) * TX, 0, DIORAMAS[id]))
const edge = (id: RegionId) => id === 'root' ? path('M-164.5 0L0 -72.2L164.5 0V12L0 84.2L-164.5 12Z', 'none') : path(`M${side(id) * (TX + HW)} 0L${side(id) * TX} ${-HH}H0V${HH + T}H${side(id) * TX}L${side(id) * (TX + HW)} ${T}Z`, 'none')
const all = <V,>(f: (id: RegionId) => V) => Object.fromEntries(ORDER.map(id => [id, f(id)])) as Record<RegionId, V>
const LIT = all(id => html(placed(id))), WIRE = all(id => html(wire(placed(id)))), TINT = all(id => html(tint(placed(id)))), EDGE = all(id => html(edge(id)))
const FITTER = html(fitter), WREN = html(wren)

// ---- sheet -------------------------------------------------------------------------------------
const paper = ({ W, H }: Sheet) => `${rect(-60, -60, W + 120, H + 120, BG)}${rect(-60, -60, W + 120, H + 120, 'url(#bp-g1)')}${rect(-60, -60, W + 120, H + 120, 'url(#bp-g2)')}${rect(-60, -60, W + 120, H + 120, 'url(#bp-light)')}`
const T1 = `font-family="Saira Semi Condensed, sans-serif" fill="${LINE}"`
const doodles = (l: Sheet) => {
  const { W, H } = l
  if (l.key === 't') return cloudLine(360, 52, 0.5) + cloudLine(30, 190, 0.4)
  return `${rect(14, 14, W - 28, H - 28, 'none', 0, `stroke="${SOFT}" stroke-width="1.5"`)}${times(23, i => line(`M${64 + i * 47} 14v${i % 5 ? 7 : 13}M${64 + i * 47} ${H - 14}v-${i % 5 ? 7 : 13}`, SOFT, 1.4))}${times(17, i => line(`M14 ${64 + i * 47}h${i % 5 ? 7 : 13}M${W - 14} ${64 + i * 47}h-${i % 5 ? 7 : 13}`, SOFT, 1.4))}
    ${rect(40, 42, 292, 126, '#1a4a98', 0, `stroke="${LINE}" stroke-width="1.8"`)}${line('M40 78H332M40 122H332M226 78V122', LINE, 1.3)}<text x="54" y="67" ${T1} font-size="19" font-weight="700">The machine, exploded view</text><text x="54" y="107" ${T1} font-size="16">Drawn by Wren</text><text x="240" y="107" ${T1} font-size="16">Sheet 1 of 1</text>
    <g transform="translate(1122 86)"><g fill="none" stroke="${SOFT}" stroke-width="1.5"><circle r="46" stroke-dasharray="6 7"/><circle r="28"/><path d="M0-58V58M-58 0H58"/></g><g class="bp-compass">${path('M0-40L7 0L0 9L-7 0Z', LINE)}${path('M0 40L7 0L0-9L-7 0Z', BG, `stroke="${LINE}" stroke-width="1.5"`)}</g></g>
    ${cloudLine(420, 210, 0.9)}${cloudLine(806, 70, 0.8)}`
}
const cloudLine = (x: number, y: number, s: number) => move(x, y, `<g class="bp-drift">${path('M-60 0a14 14 0 0 1 4-27a24 24 0 0 1 44-9a18 18 0 0 1 32 8a15 15 0 0 1 24 28Z', BG, `stroke="${SOFT}" stroke-width="1.8"`)}${line('M-40-8h26M-4-14h20', SOFT, 1.5)}</g>`, s)
const plane = (l: Sheet) => `<g class="bp-plane" style="--run:${l.W + 160}px"><g transform="translate(-60 ${l.key === 'w' ? 240 : 196}) scale(${l.s})">${path('M0 0L46-16L14 12Z', WHITE, `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"`)}${path('M46-16L14 12L20 22Z', '#a9bfe4', `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"`)}${line('M-10 6Q-50 30-90 8T-170 14', SOFT, 1.6, 'stroke-dasharray="6 7"')}</g></g>`
const guides = (l: Sheet) => [-TX - HW, TX + HW].map(x => line(`M${l.cx + x * l.s} ${l.rows[1]! - 70 * l.s}V${l.rows[4]! + 70 * l.s}`, SOFT, 1.5, 'stroke-dasharray="7 9"')).join('') + [-164, 164].map(x => line(`M${l.cx + x * l.s} ${l.rows[0]! + 20 * l.s}V${l.rows[1]! - HH * l.s}`, SOFT, 1.5, 'stroke-dasharray="7 9"')).join('')
/** The riser that joins a plate to the one above. */
const riser = (l: Sheet, row: number, on: boolean) => {
  const y = l.rows[row]!, top = l.rows[row - 1]! + (row === 1 ? 84 : HH + T) * l.s, x = l.cx, w = 8 * l.s, c = on ? SUN : SOFT
  return rect(x - w, top - 8, w * 2, y - top + 8, on ? '#8a6a10' : '#184690', 0, `stroke="${c}" stroke-width="1.8"`) + times(Math.floor((y - top) / 11), i => line(`M${x - w} ${top + 7 + i * 11}H${x + w}`, c, 1.6))
    + (on ? times(2, i => `<g class="bp-rise" style="--run:${top - y}px;animation-delay:${-i * 1.1 - row * 0.4}s">${circ(x, y, 9 * l.s, SUN, 'opacity=".35"')}${circ(x, y, 4.5 * l.s, WHITE)}</g>`) : '')
}
const leader = (l: Sheet, id: RegionId, on: boolean) => {
  if (l.key === 't') return ''
  const y = l.rows[rowOf(id)]!, c = on ? SUN : LINE, d = id === 'root' ? 1 : side(id), x = l.cx + d * (id === 'root' ? 164 : TX + HW)
  return line(`M${x + d * 4} ${y}H${id === 'root' ? 930 : l.cx + d * 345}`, c, 1.8) + circ(x + d * 3, y, 4.5, c)
}

const Plate = memo(function Plate({ id, v, here, wave }: { id: RegionId; v: RegionView; here: boolean; wave: number | null }) {
  return (
    <g className={`bp-part is-${v.state}${v.rusty ? ' is-rusty' : ''}${here ? ' is-here' : ''}`} data-r={id} style={{ '--lit': lit(v) } as CSSProperties}>
      {v.state !== 'repaired' ? <Art art={v.state === 'open' ? TINT[id] : WIRE[id]} className="bp-wire" /> : v.rusty && <Art art={TINT[id]} />}
      {(v.state === 'open' || v.state === 'repaired') && <Art art={LIT[id]} className="bp-lit" />}
      {wave !== null && <Art art={LIT[id]} className="bp-s-glimpse" style={{ animationDelay: `${wave}s` }} />}
      <Art art={EDGE[id]} className="bp-edge" />
    </g>
  )
})

const surgeArt = (l: Sheet, from: RegionId) => {
  const c = mid(l, from), rnd = seeded(from.length), late = (d: number) => `animation-delay:${d.toFixed(2)}s`, hub: Pt = [l.cx, l.rows[2]!]
  const dial = (q: number, f: string, w: number, ticks: number) => `<circle r="${q}" fill="none" stroke="${f}" stroke-width="${w}"/>` + times(ticks, i => `<path d="M0 ${-q - 12}V${-q + (i % 5 ? 0 : 14)}" stroke="${f}" stroke-width="${i % 5 ? 2 : 4}" transform="rotate(${(i * 360) / ticks})"/>`)
  return `<g class="bp-s-wash">${rect(-60, -60, l.W + 120, l.H + 120, 'url(#bp-burst)')}</g>`
    + `<g transform="translate(${c[0]} ${c[1]})"><g class="bp-s-dial">${dial(120 * l.s, SUN, 5, 60)}</g><g class="bp-s-dial bp-rev" style="${late(0.16)}">${dial(84 * l.s, WHITE, 3, 40)}</g></g>`
    + `<g transform="translate(${hub[0]} ${hub[1]})"><g class="bp-s-rays" style="${late(0.62)}">${times(24, i => `<path d="M0 ${-240 * l.s}V${-(i % 2 ? 420 : 560) * l.s}" stroke="${i % 3 ? WHITE : SUN}" stroke-width="${i % 2 ? 4 : 8}" stroke-linecap="round" transform="rotate(${i * 15})"/>`)}</g><g class="bp-s-dial" style="${late(0.62)}">${dial(230 * l.s, SUN, 8, 72)}</g></g>`
    + times(l.key === 'w' ? 40 : 26, i => { const a = rnd() * 6.283, d = (230 + rnd() * 330) * l.s, f = [SUN, WHITE, RED, MINT][i % 4]!; return `<g transform="translate(${hub[0]} ${hub[1]})"><g class="bp-s-bit" style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d * 0.9)}px;${late(0.62 + rnd() * 0.15)}">${[path('M-8 7L0-8L8 7Z', f, `stroke="${INK}" stroke-width="1.5"`), line('M-7 0H7M0-7V7', f, 3.5), rect(-6, -6, 12, 12, f, 0, `stroke="${INK}" stroke-width="1.5"`), circ(0, 0, 6, 'none', `stroke="${f}" stroke-width="3.5"`)][i % 4]}</g></g>` })
}

const build = (l: Sheet) => ({
  l, way: way(l), size: [l.W, l.H] as Pt, paper: html(paper(l)), doodles: html(doodles(l)), plane: html(plane(l)), guides: html(guides(l)),
  riser: [1, 2, 3, 4].map(r => [html(riser(l, r, false)), html(riser(l, r, true))] as const), leader: all(id => [html(leader(l, id, false)), html(leader(l, id, true))] as const),
  spots: all((id): Spot => {
    const [, y] = mid(l, id), d = side(id)
    if (l.key === 't') return id === 'root' ? { x: 84, y: y - 104, w: 252, h: 168 } : { x: d < 0 ? 9 : 213, y: y - 90, w: 198, h: 146 }
    return id === 'root' ? { x: 430, y: y - 116, w: 740, h: 200 } : { x: d < 0 ? 28 : 606, y: y - 78, w: 566, h: 158 }
  }),
})
const cache: Record<string, ReturnType<typeof build>> = {}
const defs = html(`<pattern id="bp-g1" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#2a5db1" stroke-width="1"/></pattern><pattern id="bp-g2" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#3468bd" stroke-width="1.4"/></pattern>
<radialGradient id="bp-light" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#4f8be0" stop-opacity=".34"/><stop offset="1" stop-color="#0d2a5c" stop-opacity=".3"/></radialGradient>
<radialGradient id="bp-burst"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".4" stop-color="#ffe680" stop-opacity=".55"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient>
<style>${travel('bp-loop', LOOP)}</style>`)

export function Map({ regions, at, onPick, surge }: MapProps) {
  const box = useRef<HTMLDivElement>(null), who = useRef<SVGGElement>(null)
  const l = useWide(box) ? WIDE : TALL
  const a = (cache[l.key] ??= build(l))
  usePause(box)
  useParallax(box)
  useTrip(who, at, a.way, l.key === 'w' ? 360 : 240)
  const party: Html | null = useMemo(() => (surge ? html(surgeArt(l, surge)) : null), [surge, l])
  // For a moment the exploded drawing is a whole machine again.
  useLayoutEffect(() => {
    if (!surge || isStill()) return
    for (const el of box.current?.querySelectorAll<SVGElement>('[data-row]') ?? []) {
      const row = Number(el.dataset.row), gap = l.rows[2]! - l.rows[1]!, y = (2 - row) * gap * 0.66
      const shut = `translateY(${y}px)`
      el.animate([{ transform: 'translateY(0)', easing: 'cubic-bezier(.6,0,.3,1)' }, { transform: shut, offset: 0.3 }, { transform: `translateY(${y * 1.04}px)`, offset: 0.35 }, { transform: shut, offset: 0.52, easing: 'cubic-bezier(.3,1.5,.5,1)' }, { transform: 'translateY(0)' }], { duration: 2100, id: 'surge' })
    }
  }, [surge, l])
  const v = byId(regions), on = (r: number) => ROWS[r]!.some(id => v[id]?.state === 'repaired'), done = regions.filter(x => x.state === 'repaired').length
  const [hx, hy] = stand(l, at)
  const reach = l.rows[4]! - l.rows[0]!
  return (
    <div ref={box} className={`bp-map bp-${l.key}`} style={{ aspectRatio: `${l.W} / ${l.H}` }}>
      <svg viewBox={`0 0 ${l.W} ${l.H}`} aria-hidden="true" focusable="false">
        <defs dangerouslySetInnerHTML={defs} />
        <Art art={a.paper} />
        <Art art={a.doodles} data-depth={4} />
        {l.key === 'w' && ORDER.map((id, i) => <rect key={id} className="bp-tally" x={54 + i * 30} y={134} width={22} height={22} stroke={i < done ? SUN : LINE} fill={i < done ? SUN : 'none'} />)}
        <Art art={a.guides} />
        {[4, 3, 2, 1, 0].map(r => (
          <g key={r} data-row={r}>
            <g transform={`translate(${l.cx} ${l.rows[r]}) scale(${l.s})`}>
              {ROWS[r]!.map(id => v[id] && <Plate key={id} id={id} v={v[id]} here={id === at} wave={surge ? 0.05 + (far(mid(l, surge), mid(l, id)) / reach) * 0.5 : null} />)}
            </g>
            {r > 0 && <Art art={a.riser[r - 1]![on(r) ? 1 : 0]} />}
          </g>
        ))}
        {ORDER.map(id => v[id] && <Art key={id} art={a.leader[id][v[id].state === 'repaired' || v[id].state === 'open' ? 1 : 0]} />)}
        <g data-row={0}><g transform={`translate(${l.cx - 104 * l.s} ${l.rows[0]! - 26 * l.s}) scale(${l.s * 1.1})`}><Art art={WREN} /></g></g>
        <Art art={a.plane} />
        {party && <Art key={surge} art={party} className="bp-surge" />}
        <g data-row={rowOf(at)}><g ref={who} className="bp-who" style={{ transform: `translate(${hx}px, ${hy}px)` }}><g transform={`scale(${l.key === 'w' ? 1.05 : 0.86})`}><Art art={FITTER} /></g></g></g>
      </svg>
      <Spots p="bp-" size={a.size} regions={regions} spots={a.spots} at={at} onPick={onPick} extra={id => (id === 'root' ? 'bp-b' : side(id) < 0 ? 'bp-a' : 'bp-b')}
        label={x => <span className="bp-tag"><b><Mark state={x.state} />{x.path}</b><i>{x.title}</i><i className="bp-state">{x.id === at ? 'You are here' : stateWord[x.state][0]!.toUpperCase() + stateWord[x.state].slice(1)}{x.rusty ? ', due for practice' : ''}</i></span>} />
    </div>
  )
}
