/** Helpers every scene shares: SVG strings, colour maths, routes, and the hooks that keep the art cheap. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { REGIONS } from '../../game/types.ts'
import type { RegionId } from '../../game/types.ts'
import type { Mood, RegionView } from '../api.ts'

export type Pt = [number, number]
export type Html = { __html: string }
/** Wrap art once at module level or in useMemo: React only rewrites innerHTML when this object changes. */
export const html = (s: string): Html => ({ __html: s })

// ---- SVG strings -------------------------------------------------------------------------------
const n = (v: number) => String(Math.round(v * 100) / 100)
export const rect = (x: number, y: number, w: number, h: number, f: string, rx = 0, more = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"${rx ? ` rx="${rx}"` : ''} ${more}/>`
export const path = (d: string, f: string, more = '') => `<path d="${d}" fill="${f}" ${more}/>`
export const line = (d: string, s: string, w = 3, more = '') =>
  `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
export const circ = (x: number, y: number, q: number, f: string, more = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(q)}" fill="${f}" ${more}/>`
export const oval = (x: number, y: number, a: number, b: number, f: string, more = '') =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(a)}" ry="${n(b)}" fill="${f}" ${more}/>`
export const group = (inner: string, more = '') => `<g ${more}>${inner}</g>`
export const cls = (name: string, inner: string, style = '') => `<g class="${name}"${style ? ` style="${style}"` : ''}>${inner}</g>`
export const move = (x: number, y: number, inner: string, s = 1) => `<g transform="translate(${n(x)} ${n(y)})${s === 1 ? '' : ` scale(${s})`}">${inner}</g>`
export const times = (count: number, f: (i: number) => string) => Array.from({ length: count }, (_, i) => f(i)).join('')

// ---- colour ------------------------------------------------------------------------------------
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const mix = (a: string, b: string, t: number) => {
  const A = rgb(a), B = rgb(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i]! - v) * t).toString(16).padStart(2, '0')).join('')
}
export const lum = (h: string) => { const [r, g, b] = rgb(h) as [number, number, number]; return (r * 0.3 + g * 0.59 + b * 0.11) / 255 }
export const recolor = (art: string, f: (hex: string) => string) => art.replace(/#[0-9a-f]{6}\b/gi, f)
/** The same drawing with nothing that moves. */
export const unanimated = (art: string) => art.replace(/ class="[^"]*"/g, '')

/** Small seeded generator, so every visit draws the same sky. */
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ---- routes ------------------------------------------------------------------------------------
export const far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** Offsets (0..1) of each point along a polyline. */
export const offsets = (pts: Pt[]) => {
  const d = pts.map((p, i) => (i ? far(pts[i - 1]!, p) : 0))
  const total = d.reduce((a, b) => a + b, 0) || 1
  let sum = 0
  return d.map(v => (sum += v) / total)
}
/** CSS keyframes that carry something along a polyline using transform only. */
export const travel = (name: string, pts: Pt[]) => {
  const at = offsets(pts)
  return `@keyframes ${name}{${pts.map(([x, y], i) => `${n(at[i]! * 100)}%{transform:translate(${n(x)}px,${n(y)}px)}`).join('')}}`
}

// ---- state -------------------------------------------------------------------------------------
export const lit = (v: RegionView) =>
  v.state === 'repaired' ? 1 : v.state === 'open' ? 0.12 + 0.7 * Math.min(1, Math.max(0, v.power)) : 0
export const stateWord = { locked: 'locked', soon: 'coming soon', open: 'open', repaired: 'repaired' } as const
export const spoken = (v: RegionView) =>
  `${v.path}, ${v.title}, ${v.state === 'open' && v.power > 0 ? `${Math.round(v.power * 100)}% repaired` : stateWord[v.state]}${v.rusty ? ', due for practice' : ''}`
export const byId = (regions: RegionView[]) => Object.fromEntries(regions.map(v => [v.id, v])) as Partial<Record<RegionId, RegionView>>
export const ORDER = REGIONS.map(v => v.id)

export const isStill = () =>
  typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off'

/** True while the element is at least `min` px wide. Each map has a wide and a tall composition. */
export function useWide(ref: RefObject<HTMLElement | null>, min = 620) {
  const [wide, set] = useState(() => typeof innerWidth !== 'number' || innerWidth >= min)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver !== 'function') return
    const check = () => { if (el.clientWidth) set(el.clientWidth >= min) }
    check()
    const o = new ResizeObserver(check)
    o.observe(el)
    return () => o.disconnect()
  }, [ref, min])
  return wide
}

/** Pauses every animation inside while the scene is scrolled away or the tab is hidden (see [data-paused] in the css). */
export function usePause(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let seen = true
    const apply = () => el.toggleAttribute('data-paused', document.hidden || !seen)
    const o = typeof IntersectionObserver === 'function' ? new IntersectionObserver(e => { seen = e.at(-1)!.isIntersecting; apply() }) : null
    o?.observe(el)
    document.addEventListener('visibilitychange', apply)
    return () => { o?.disconnect(); document.removeEventListener('visibilitychange', apply) }
  }, [ref])
}

/** Layers with data-depth drift a few units with the pointer. */
export function useParallax(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof matchMedia !== 'function' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let frame = 0, x = 0, y = 0
    const draw = () => {
      frame = 0
      const off = isStill()
      for (const l of el.querySelectorAll<SVGElement>('[data-depth]')) {
        const d = off ? 0 : Number(l.dataset.depth)
        l.style.transform = `translate(${n(-x * d)}px, ${n(-y * d * 0.6)}px)`
      }
    }
    const on = (e: PointerEvent) => {
      const b = el.getBoundingClientRect()
      x = ((e.clientX - b.left) / b.width) * 2 - 1
      y = ((e.clientY - b.top) / b.height) * 2 - 1
      frame ||= requestAnimationFrame(draw)
    }
    el.addEventListener('pointermove', on, { passive: true })
    return () => { el.removeEventListener('pointermove', on); cancelAnimationFrame(frame) }
  }, [ref])
}

/**
 * Carries the character to a new region. The resting place is set by React, this only plays the trip on top,
 * so without motion the character is simply there. `data-going` on the element is "walk" or "climb" on the way.
 */
export function useTrip(ref: RefObject<SVGGElement | null>, at: RegionId, way: (a: RegionId, b: RegionId) => Pt[], speed: number, stepped = false) {
  const was = useRef({ at, way })
  useLayoutEffect(() => {
    const el = ref.current, old = was.current
    was.current = { at, way }
    if (!el || old.at === at || old.way !== way || isStill() || typeof el.animate !== 'function') return
    const pts = way(old.at, at)
    const running = el.getAnimations().filter(a => a.id === 'trip')
    if (running.length) { const m = new DOMMatrix(getComputedStyle(el).transform); pts[0] = [m.e, m.f]; for (const a of running) a.cancel() }
    const at01 = offsets(pts)
    const length = pts.reduce((s, p, i) => s + (i ? far(pts[i - 1]!, p) : 0), 0)
    const duration = Math.min(3200, Math.max(500, (length / speed) * 1000))
    const trip = el.animate(pts.map(([x, y], i) => ({ transform: `translate(${x}px, ${y}px)`, offset: at01[i]!, easing: stepped ? `steps(${Math.max(1, Math.round(i + 1 < pts.length ? far(p0(pts, i), p0(pts, i + 1)) : 1))})` : 'linear' })), { duration, id: 'trip' })
    const face = el.querySelector('[data-p=face]')
    let way1 = 1
    const turns = pts.slice(0, -1).map((p, i) => { const dx = pts[i + 1]![0] - p[0]; if (Math.abs(dx) > 1) way1 = Math.sign(dx); return { transform: `scaleX(${way1})`, offset: at01[i]!, easing: 'steps(1)' } })
    const turn = face?.animate([...turns, { transform: `scaleX(${way1})`, offset: 1 }], { duration, id: 'trip' })
    const upright = pts.slice(1).some((p, i) => Math.abs(p[1] - pts[i]![1]) > Math.abs(p[0] - pts[i]![0]) * 3)
    el.dataset.going = upright ? 'climb' : 'walk'
    trip.onfinish = () => { delete el.dataset.going }
    trip.oncancel = () => turn?.cancel()
  }, [ref, at, way, speed, stepped])
}
const p0 = (pts: Pt[], i: number) => pts[i]!

/** Breadth-first walk over an undirected graph of named points. */
export const walk = (links: [string, string][], from: string, to: string) => {
  const back = new Map<string, string>([[from, '']])
  for (const at of back.keys()) {
    if (at === to) break
    for (const [a, b] of links) for (const [s, t] of [[a, b], [b, a]] as const) if (s === at && !back.has(t)) back.set(t, at)
  }
  const out: string[] = []
  for (let at: string | undefined = to; at; at = back.get(at)) out.unshift(at)
  return out
}

// ---- shared pieces -----------------------------------------------------------------------------
export const Art = memo(function Art({ art, ...rest }: { art: Html; className?: string; style?: CSSProperties; 'data-depth'?: number; 'data-r'?: string }) {
  return <g {...rest} dangerouslySetInnerHTML={art} />
})

export interface Spot { x: number; y: number; w: number; h: number }
interface SpotsProps {
  p: string
  size: Pt
  regions: RegionView[]
  spots: Record<RegionId, Spot>
  at: RegionId
  onPick: (id: RegionId) => void
  label: (v: RegionView) => ReactNode
  extra?: (id: RegionId) => string
}
/** The real buttons, laid over the drawing in percentages. Hover and focus light the matching [data-r] group too. */
export function Spots({ p, size: [W, H], regions, spots, at, onPick, label, extra }: SpotsProps) {
  const sorted = [...regions].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
  const hot = (el: HTMLElement, id: string, on: boolean) => {
    for (const g of el.closest(`.${p}map`)?.querySelectorAll(`[data-r="${id}"]`) ?? []) g.toggleAttribute('data-hot', on)
  }
  return sorted.map(v => {
    const s = spots[v.id]
    return (
      <button
        key={v.id} type="button" data-region={v.id} className={`${p}spot is-${v.state} ${v.rusty ? 'is-rusty' : ''} ${v.id === at ? 'is-at' : ''} ${extra?.(v.id) ?? ''}`}
        style={{ left: `${(s.x / W) * 100}%`, top: `${(s.y / H) * 100}%`, width: `${(s.w / W) * 100}%`, height: `${(s.h / H) * 100}%` }}
        aria-label={spoken(v)} aria-current={v.id === at ? 'location' : undefined} onClick={() => onPick(v.id)}
        onPointerEnter={e => hot(e.currentTarget, v.id, true)} onPointerLeave={e => hot(e.currentTarget, v.id, false)}
        onFocus={e => hot(e.currentTarget, v.id, true)} onBlur={e => hot(e.currentTarget, v.id, false)}
      >
        {label(v)}
      </button>
    )
  })
}

/** 8x8 state marks, drawn on a grid so they suit all three looks. */
const MARKS = {
  locked: 'M2 3V2a2 2 0 0 1 4 0v1h1v5H1V3zM3.1 3h1.8V2a.9.9 0 0 0-1.8 0z',
  soon: 'M1 0h6v1.2L5 4l2 2.8V8H1V6.8L3 4 1 1.2z',
  open: 'M4 0 5 3 8 4 5 5 4 8 3 5 0 4 3 3z',
  repaired: 'M0 4.3 1.3 3 3 4.7 6.7 1 8 2.3 3 7.3z',
}
export const Mark = ({ state }: { state: RegionView['state'] }) => <svg viewBox="0 0 8 8" width="1em" height="1em" aria-hidden="true"><path d={MARKS[state]} fill="currentColor" /></svg>

export const LAMPS = 6
export const lampsLit = (progress: number, mood: Mood) => (mood === 'win' ? LAMPS : Math.min(LAMPS, Math.floor(progress * LAMPS + 0.001)))

type Play = [part: string, frames: Keyframe[], ms: number, easing?: string, delay?: number]
/**
 * Runs a lesson strip. The drawing is static; each beat plays a few short Web Animations on parts marked data-p,
 * and lamps are switched by toggling a class, so typing never re-renders art.
 */
export function useStrip(ref: RefObject<HTMLElement | null>, art: Html, mood: Mood, beat: number, progress: number, plays: Record<Mood, Play[]>) {
  const on = lampsLit(progress, mood)
  useLayoutEffect(() => {
    ref.current?.querySelectorAll('[data-lamp]').forEach((l, i) => l.classList.toggle('on', i < on))
  }, [ref, art, on])
  const first = useRef(beat)
  useEffect(() => {
    const el = ref.current
    if (!el || (beat === first.current && mood === 'idle') || isStill()) return
    first.current = NaN
    for (const [part, frames, duration, easing = 'ease-out', delay = 0] of plays[mood])
      el.querySelectorAll<SVGElement>(`[data-p~="${part}"]`).forEach((t, i) => {
        for (const a of t.getAnimations()) if (a.id === part) a.cancel()
        t.animate(frames, { duration, easing, delay: delay + i * (mood === 'win' ? 45 : 0), id: part, fill: 'backwards' })
      })
    if (mood === 'step') {
      const lamp = el.querySelectorAll('[data-lamp]')[Math.max(0, on - 1)]
      lamp?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.9)' }, { transform: 'scale(1)' }], { duration: 620, easing: 'cubic-bezier(.3,1.6,.5,1)' })
    }
  }, [beat])
}
export const useArt = (build: () => string, deps: unknown[]) => useMemo(() => html(build()), deps)
