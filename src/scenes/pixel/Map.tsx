import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import type { RegionId } from '../../game/types.ts'
import type { MapProps, RegionView } from '../api.ts'
import { Art, Mark, ORDER, Spots, byId, far, html, isStill, lit, lum, mix, recolor, seeded, times, travel, unanimated, usePause, useTrip, useWide } from '../night/kit.tsx'
import type { Html, Pt, Spot } from '../night/kit.tsx'
import { CASTLE, CHIPS, GATE } from './buildings.ts'
import { BIRD, C, HERO, frames, px } from './px.ts'
import { TALL, WIDE, foam, island, road, sea, shade, waves, way } from './world.ts'
import type { World } from './world.ts'

const put = (x: number, y: number, inner: string) => `<g transform="translate(${x} ${y})">${inner}</g>`
const art = (id: RegionId) => (id === 'root' ? CASTLE : CHIPS[id])
const both = <T,>(f: (id: RegionId) => T) => Object.fromEntries(ORDER.map(id => [id, f(id)])) as Record<RegionId, T>
/** Asleep: slate. At dusk: the same colours, later in the day, with the windows still glowing. */
const slate = (s: string) => unanimated(recolor(s, h => mix('#171a2c', '#5b6480', Math.pow(lum(h), 1.2) * 0.92)))
const dusk = (s: string) => unanimated(recolor(s, h => (h === C.win ? h : mix(h, '#1a2050', 0.46))))
const LIT = both(id => html(art(id))), DUSK = both(id => html(dusk(art(id)))), DARK = both(id => html(slate(art(id)) + (id === 'root' ? GATE : '')))

const fogPuff = px(26, 9, m => m.disc(6, 5, 3, '#aebfe0').disc(13, 4, 4, '#aebfe0').disc(20, 5, 3, '#aebfe0').r(3, 7, 21, 2, '#8c9dc6').disc(12, 3, 2, '#d3def2'))
const FOG = html(`<g class="px-fog">${put(-24, -18, fogPuff)}${put(2, -9, fogPuff)}</g><g class="px-fog px-late1">${put(-20, -7, fogPuff)}${put(-4, -26, fogPuff)}</g>`)
const FENCE = html(px(40, 10, m => { for (const x of [2, 19, 36]) m.r(x, 0, 2, 10, C.k); m.r(0, 2, 40, 5, C.k); for (let i = 1; i < 39; i++) m.r(i, 3, 1, 3, ((i + 2) >> 2) % 2 ? C.gold : C.k2) }, -20, -9))
const LOCK = html(px(11, 12, m => m.r(2, 0, 7, 6, C.k).r(4, 2, 3, 4, null).r(3, 1, 5, 1, C.s).r(3, 1, 1, 4, C.s).r(7, 1, 1, 4, C.s2).r(0, 5, 11, 7, C.k).r(1, 6, 9, 5, C.gold2).r(1, 6, 9, 2, C.gold).r(5, 7, 1, 3, C.k), -5, -12))
const MARKER = html(`<g class="px-marker">${px(9, 13, m => m.sp(0, 0, ['.kkkkkkk.', 'kgggggggk', 'kgggkgggk', 'kgggkgggk', 'kgggkgggk', 'kgggggggk', 'kgggkgggk', 'kgggggggk', '.kkgggkk.', '...kgk...', '....k....'], { k: C.k, g: C.gold }), -4, -12)}</g>`)
const ringOf = (q: number, f: string) => px(2 * q + 3, 2 * q + 3, m => { for (let y = 0; y < 2 * q + 3; y++) for (let x = 0; x < 2 * q + 3; x++) { const d = Math.hypot(x - q - 1, y - q - 1); if (d <= q + 0.5 && (d > q - 1.5 || (d > q - 5 && ((x + y) & 1)))) m.s(x, y, f) } }, -q - 1, -q - 1)
const cloud = (s: number) => { const draw = (a: string, b: string) => px(54, 18, m => { m.disc(12, 11, 5, a).disc(23, 8, 7, a).disc(35, 10, 6, a).disc(44, 12, 4, a).r(8, 12, 40, 5, a).r(10, 15, 36, 2, b) }); return `${s ? `<g opacity=".2" transform="translate(6 ${s})">${recolor(draw('#ffffff', '#ffffff'), () => '#14183a')}</g>` : ''}${draw('#ffffff', '#cfe4f5')}` }
const boat = `<g class="px-bobble">${px(22, 18, m => m.r(10, 0, 1, 12, C.wood2).sp(11, 1, ['rr......', 'rrrr....', 'wwwwww..', 'rrrrrrr.', 'wwwwwwww', 'rrrrrrrr'], { r: C.r, w: C.w }).r(2, 11, 18, 2, C.k).r(3, 12, 16, 3, C.wood).r(3, 12, 16, 1, C.tan).r(4, 15, 14, 1, C.k).r(0, 16, 22, 1, C.sea3))}</g>`
const fish = `<g class="px-leap">${px(9, 6, m => m.sp(0, 0, ['..ooo....', 'o.oooook.', 'ooooooooo', 'o.wwwww..'], { o: C.o, w: C.w, k: C.k }))}</g>`
const gull = frames([['w.....w', '.w...w.', '..www..'], ['.......', 'wwwwwww', '..www..']].map(r => px(7, 3, m => m.sp(0, 0, r, { w: '#ffffff' }))))

const packet = px(3, 3, m => m.r(0, 0, 3, 3, '#ffffff').r(0, 2, 3, 1, '#fff0b8'), -1, -1)
const build = (w: World) => {
  const dark = shade(w), wide = w.key === 'w'
  return {
    w, way: way(w), size: [w.W, w.H] as Pt,
    spots: both((id): Spot => { const [x, y] = w.at[id]; return id === 'root' ? { x: x - 32, y: y - 52, w: 64, h: 66 } : { x: x - 23, y: y - 38, w: 46, h: 54 } }),
    sea: html(sea(w)), waves: [0, 1, 2].map(i => html(waves(w, i))), foam: [html(foam(w, 0)), html(foam(w, 2))],
    island: html(island(w) + w.roads.map(r => road(w, r[2], false)).join('')), shade: both(id => html(dark[id])),
    roads: w.roads.map(r => html(road(w, r[2], true))),
    moving: html(`<style>${w.roads.map((r, i) => travel(`px-go${w.key}${i}`, r[2])).join('')}</style>`),
    packets: w.roads.map((r, i) => html([0, 1].map(k => `<g style="animation:px-go${w.key}${i} ${(r[2].reduce((s, p, j) => s + (j ? far(r[2][j - 1]!, p) : 0), 0) / 17).toFixed(1)}s linear infinite;animation-delay:${-k * 2.3 - i}s" class="px-packet">${packet}</g>`).join(''))),
    life: html((wide ? [[8, 190], [288, 22]] : [[4, 22]]).map(([x, y], i) => put(x!, y!, `<g class="px-sail${i ? ' px-late1' : ''}">${boat}</g>`)).join('') + (wide ? put(18, 40, fish) + put(296, 178, fish) : put(128, 20, fish))),
    sky: html((wide ? [[-10, 8, 20], [210, 168, 18], [120, -4, 22]] : [[-30, 4, 16], [70, 196, 16]]).map(([x, y, s], i) => put(x!, y!, `<g class="px-cloud px-late${i}">${cloud(s!)}</g>`)).join('') + times(3, i => put(0, wide ? 30 + i * 9 : 40 + i * 7, `<g class="px-gull" style="animation-delay:${-4 - i * 0.9}s;--run:${w.W + 60}px">${gull}</g>`))),
  }
}
const cache: Record<string, ReturnType<typeof build>> = {}
const BIRDS = html(`<g class="px-hopper">${frames(BIRD, ' px-slow')}</g>`)
const HEROES = html(`<g data-p="face"><g class="px-hero">${HERO.map((h, i) => `<g class="px-h${i}"${i ? ' opacity="0"' : ''}>${h}</g>`).join('')}</g></g>`)
const SHADOW = html(px(12, 3, m => m.r(1, 0, 10, 3, '#14183a').r(0, 1, 12, 1, '#14183a'), -6, -2))

/** A ring of gold over the board, every chip flashing awake in turn, fireworks above the sea. One-shot, rests invisible. */
const surgeArt = (w: World, from: RegionId) => {
  const c = w.at[from], reach = Math.hypot(w.W, w.H), rnd = seeded(c[0]), late = (d: number) => `animation-delay:${d.toFixed(2)}s`
  const wait = (p: Pt) => (far(c, p) / reach) * 1.15
  const burst = (x: number, y: number, d: number, big: number, f: string[]) => put(x, y, times(16, i => { const a = (i / 16) * 6.283, q = big * (i % 2 ? 1 : 0.62); return `<g class="px-s-bit" style="--x:${Math.round(Math.cos(a) * q)}px;--y:${Math.round(Math.sin(a) * q)}px;${late(d)}">${px(3, 3, m => m.r(0, 0, i % 2 ? 3 : 2, i % 2 ? 3 : 2, f[i % f.length]!), -1, -1)}</g>` }) + `<g class="px-s-pop" style="${late(d)}">${px(9, 9, m => m.disc(4, 4, 3, '#ffffff'), -4, -4)}</g>`)
  return w.roads.map(r => `<g class="px-s-road" style="${late(wait(r[2][r[2].length >> 1]!) * 0.9)}">${recolor(road(w, r[2], true), h => (h === C.gold2 ? C.gold : '#fff8d8'))}</g>`).join('')
    + put(c[0], c[1] - 14, times(13, i => `<g class="px-s-ring" style="${late(i * 0.085)}">${ringOf(12 + i * 15 + i * i, i % 3 === 1 ? '#ffffff' : C.gold)}</g>`))
    + [...ORDER].sort((a, b) => w.at[a][1] - w.at[b][1]).map(id => put(...w.at[id], `<g class="px-s-wake" style="${late(wait(w.at[id]))}">${unanimated(art(id))}</g><g class="px-s-white" style="${late(wait(w.at[id]))}">${recolor(unanimated(art(id)), () => '#fffbe6')}</g>`)).join('')
    + put(c[0], c[1] - 20, times(9, i => `<g class="px-s-coin" style="--x:${Math.round((i - 4) * 9 + rnd() * 5)}px;--y:${-Math.round(34 + rnd() * 30)}px;${late(0.1 + rnd() * 0.25)}">${i % 2 ? px(7, 6, m => m.sp(0, 0, ['.rr.rr.', 'rprrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: C.r, p: C.pink }), -3, -3) : px(6, 7, m => m.disc(3, 3, 2, C.gold2).r(2, 2, 2, 3, C.gold).s(2, 2, '#ffffff'), -3, -3)}</g>`))
    + burst(w.W * 0.14, w.H * 0.14, 0.7, 26, [C.gold, C.r, '#ffffff']) + burst(w.W * 0.88, w.H * 0.2, 0.95, 30, [C.mint, '#ffffff', C.gold]) + burst(w.W * 0.5, w.H * 0.1, 1.1, 24, [C.pink, C.gold, '#ffffff']) + burst(w.W * 0.92, w.H * 0.82, 1.25, 24, [C.r, C.gold, '#ffffff']) + burst(w.W * 0.08, w.H * 0.78, 1.15, 22, [C.b3, '#ffffff', C.mint])
}

const Chip = memo(function Chip({ id, v, at, here }: { id: RegionId; v: RegionView; at: Pt; here: boolean }) {
  const top = id === 'root' ? -62 : id === 'motions' || id === 'bin' ? -42 : -40
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <g className={`px-chip is-${v.state}${v.rusty ? ' is-rusty' : ''}${here ? ' is-here' : ''}`} data-r={id} style={{ '--lit': lit(v) } as CSSProperties}>
        <Art art={v.state === 'locked' || v.state === 'soon' ? DARK[id] : DUSK[id]} />
        {(v.state === 'open' || v.state === 'repaired') && <Art art={LIT[id]} className="px-lit" />}
        {v.state === 'soon' && <Art art={FENCE} />}
        {v.state === 'locked' && id !== 'root' && <g transform="translate(0 -10)"><Art art={LOCK} /></g>}
      </g>
      {v.state === 'soon' && <Art art={FOG} />}
      {v.state === 'open' && !here && <g transform={`translate(0 ${top})`}><Art art={MARKER} /></g>}
    </g>
  )
})
const SHADE = { locked: 0.66, soon: 0.56, open: 0.34, repaired: 0 }

export function Map({ regions, at, onPick, surge }: MapProps) {
  const box = useRef<HTMLDivElement>(null), who = useRef<SVGGElement>(null)
  const w = useWide(box) ? WIDE : TALL
  const a = (cache[w.key] ??= build(w))
  usePause(box)
  useTrip(who, at, a.way, 62)
  const party: Html | null = useMemo(() => (surge ? html(surgeArt(w, surge)) : null), [surge, w])
  // the night lifts off the whole island while the wave passes
  useLayoutEffect(() => {
    if (!surge || isStill()) return
    const reach = Math.hypot(w.W, w.H)
    for (const el of box.current?.querySelectorAll<SVGElement>('[data-shade]') ?? []) {
      const now = getComputedStyle(el).opacity
      el.animate([{ opacity: now }, { opacity: 0, offset: 0.15 }, { opacity: 0, offset: 0.6 }, { opacity: now }], { duration: 1700, delay: (far(w.at[surge], w.at[el.dataset.shade as RegionId]) / reach) * 1150, id: 'surge' })
    }
    who.current?.querySelector('[data-p=face]')?.animate([0, -9, 0, -6, 0].map(y => ({ transform: `translateY(${y}px)` })), { duration: 900, id: 'surge' })
  }, [surge, w])
  const v = byId(regions), awake = (id: RegionId) => v[id]?.state === 'repaired' || v[id]?.state === 'open', [hx, hy] = w.at[at]
  return (
    <div ref={box} className={`px-map px-${w.key}`} style={{ aspectRatio: `${w.W} / ${w.H}` }}>
      <svg viewBox={`0 0 ${w.W} ${w.H}`} aria-hidden="true" focusable="false" shapeRendering="crispEdges">
        <Art art={a.moving} />
        <Art art={a.sea} />
        {a.waves.map((s, i) => <Art key={i} art={s} className={`px-wave px-late${i}`} />)}
        <Art art={a.foam[0]!} className="px-foam" /><Art art={a.foam[1]!} className="px-foam px-late1" />
        <Art art={a.life} />
        <Art art={a.island} />
        {w.roads.map(([p, q], i) => <Art key={i} art={a.roads[i]!} className="px-road" style={{ opacity: awake(p) && awake(q) ? 1 : 0 }} />)}
        {ORDER.map(id => v[id] && <g key={id} data-shade={id} className="px-shade" style={{ opacity: v[id].state === 'open' ? SHADE.open * (1 - v[id].power) : SHADE[v[id].state] }} dangerouslySetInnerHTML={a.shade[id]} />)}
        {w.roads.map(([p, q], i) => awake(p) && awake(q) && <Art key={i} art={a.packets[i]!} />)}
        {[...ORDER].sort((p, q) => w.at[p][1] - w.at[q][1]).map(id => v[id] && <Chip key={id} id={id} v={v[id]} at={w.at[id]} here={id === at} />)}
        <g transform={`translate(${w.at.root[0] + 1} ${w.at.root[1] - 46})`}><Art art={BIRDS} /></g>
        {party && <Art key={surge} art={party} className="px-surge" />}
        <g ref={who} className="px-who" style={{ transform: `translate(${hx}px, ${hy + 4}px)` }}><Art art={SHADOW} className="px-under" /><Art art={HEROES} /></g>
        <Art art={a.sky} />
      </svg>
      <Spots p="px-" size={a.size} regions={regions} spots={a.spots} at={at} onPick={onPick} label={x => <span className="px-tag"><Mark state={x.state} />{x.path}</span>} />
    </div>
  )
}
