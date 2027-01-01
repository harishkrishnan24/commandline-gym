import { useEffect, useLayoutEffect, useRef, useState } from 'react'
/** Page-level shortcuts. Ignored while typing in a field, a terminal or a dialog. */
export function useKeys(handler: (e: KeyboardEvent) => void, on = true) {
  const ref = useRef(handler)
  useLayoutEffect(() => { ref.current = handler })
  useEffect(() => {
    if (!on) return
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || t?.closest('input,textarea,select,[contenteditable],[role="dialog"],[data-terminal]')) return
      if (document.querySelector('[role="dialog"]:not([hidden])')) return
      ref.current(e)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [on])
}
export const reducedMotion = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches
/** Counts up to n, or jumps there without motion. */
export function useCount(n: number, ms = 900) {
  const [v, set] = useState(() => (reducedMotion() ? n : 0))
  useEffect(() => {
    if (reducedMotion()) { set(n); return }
    let raf = 0
    const t0 = performance.now(), step = (t: number) => { const p = Math.min(1, (t - t0) / ms); set(Math.round(n * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [n, ms])
  return v
}
export function useTitle(t: string) { useEffect(() => { document.title = t ? `${t} · Commandline gym` : 'Commandline gym' }, [t]) }
/** Move focus through elements with h j k l and arrows by where they are on screen. */
export function moveFocus(dir: 'left' | 'right' | 'up' | 'down', els: HTMLElement[]) {
  const cur = document.activeElement as HTMLElement
  const c = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }
  if (!els.includes(cur)) { (els.find(e => e.dataset.here !== undefined) ?? els[0])?.focus(); return }
  const a = c(cur), horizontal = dir === 'left' || dir === 'right', sign = dir === 'left' || dir === 'up' ? -1 : 1
  let best: HTMLElement | null = null, score = Infinity
  for (const e of els) {
    if (e === cur) continue
    const b = c(e), main = (horizontal ? b.x - a.x : b.y - a.y) * sign, off = Math.abs(horizontal ? b.y - a.y : b.x - a.x)
    if (main < 6) continue
    const s = main + off * 2.2
    if (s < score) { score = s; best = e }
  }
  best?.focus(); best?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
}
export const DIRS: Record<string, 'left' | 'right' | 'up' | 'down'> = { h: 'left', j: 'down', k: 'up', l: 'right', ArrowLeft: 'left', ArrowDown: 'down', ArrowUp: 'up', ArrowRight: 'right' }
