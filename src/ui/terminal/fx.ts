/** Short-lived effects drawn over the terminal. Transform and opacity only, each element removes itself. */
import type { Ev, Screen } from '../../sim/screen.ts'
import { changed, locate, rowText, type Buffer } from './rows.ts'

export interface FxBus { emit(ev: Ev): void; on(fn: (ev: Ev) => void): () => void }
/** Connects the simulator to the terminal: pass `bus.emit` as the machine's `emit`, and the bus as the terminal's `fx`. */
export function createFxBus(): FxBus {
  const subs = new Set<(ev: Ev) => void>()
  return {
    emit(ev) { for (const fn of [...subs]) fn(ev) },
    on(fn) { subs.add(fn); return () => { subs.delete(fn) } },
  }
}

export const calm = () =>
  typeof document === 'undefined' || document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches

/** What was on screen, and where the editor's own cursor was, so buffer positions can be turned into cells. */
export interface Frame { screen: Screen; buf: { row: number; col: number } | null }
export const frameOf = (screen: Screen, b: Buffer | null): Frame => ({ screen, buf: b && { row: b.cursor.row, col: b.cursor.col } })

const at = (layer: HTMLElement, cls: string, x: number, y: number, w: number, text = '') => {
  const el = document.createElement('span')
  el.className = cls
  el.textContent = text
  el.style.cssText = `left:${x}ch;top:${y}lh;width:${w}ch`
  layer.append(el)
  return el
}
const run = (el: HTMLElement, frames: Keyframe[], o: KeyframeAnimationOptions) => {
  const a = el.animate(frames, { fill: 'both', easing: 'cubic-bezier(.2,.7,.3,1)', ...o })
  a.onfinish = a.oncancel = () => el.remove()
}
/** Buffer position to screen cell, using the cursor as the anchor both sides agree on. */
const cell = (f: Frame, row: number, col: number) => {
  const c = f.screen.cursor
  return c && f.buf ? { x: c.x + col - f.buf.col, y: c.y + row - f.buf.row } : null
}

export function play(layer: HTMLElement, grid: HTMLElement, prev: Frame, next: Frame, evs: Ev[]) {
  const s = next.screen, was = prev.screen.cursor, now = s.cursor
  const has = (t: Ev['t']) => evs.some(e => e.t === t)
  const diff = [...Array(s.rows).keys()].filter(y => rowText(prev.screen, y) !== rowText(s, y))
  const sameView = diff.length < s.rows * 0.6

  for (const e of evs) {
    if (e.t === 'delete' && e.text) {
      // The event gives a cell in the editor's window. Searching nearby also finds it inside a tmux pane.
      const from = locate(prev.screen, e.text, { x: e.col, y: e.row })
      if (!from) continue
      const gutter = was && prev.buf ? was.x - prev.buf.col : 0
      let n = 0
      e.text.split('\n').slice(0, 12).forEach((line, j) => {
        ;[...line].forEach((ch, i) => {
          const x = (j ? gutter : from.x) + i, y = from.y + j
          if (ch === ' ' || n >= 90 || x >= s.cols || y >= s.rows) return
          const r = Math.sin((n++ + 1) * 12.9898) // steady pseudo-random spread
          run(at(layer, 't-fall', x, y, 1, ch), [
            { transform: 'none', opacity: 1 },
            { transform: `translate(${r * 10}px, -5px) rotate(${r * 8}deg)`, opacity: 1, offset: 0.18, easing: 'cubic-bezier(.5,0,.9,.6)' },
            { transform: `translate(${r * 26}px, 2.2lh) rotate(${r * 65}deg)`, opacity: 0 },
          ], { duration: 460 + Math.abs(r) * 140, delay: Math.min(i * 9, 160) })
        })
      })
    } else if (e.t === 'yank') {
      const [a, b] = e.s[0] < e.e[0] || (e.s[0] === e.e[0] && e.s[1] <= e.e[1]) ? [e.s, e.e] : [e.e, e.s]
      for (let row = a[0]; row <= Math.min(b[0], a[0] + s.rows); row++) {
        const p = cell(next, row, e.line || row > a[0] ? 0 : a[1])
        if (!p || p.y < 0 || p.y >= s.rows) continue
        const end = e.line || row < b[0] ? rowText(s, p.y).trimEnd().length : cell(next, row, b[1])!.x + 1
        run(at(layer, 't-flash', p.x, p.y, Math.max(1, Math.min(end, s.cols) - p.x)), [
          { opacity: 0, transform: 'scaleY(.7)' }, { opacity: 0.55, transform: 'none', offset: 0.2 }, { opacity: 0, transform: 'none' },
        ], { duration: 420 })
      }
    } else if (e.t === 'fail') {
      grid.animate([0, -4, 4, -2, 1, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 240, easing: 'ease-out' })
    }
  }
  if ((has('put') || has('undo')) && sameView) {
    // A linewise paste pushes lines down, so only the first few changed rows are really new.
    for (const y of (now ? [now.y] : diff).concat(diff.slice(0, 2)).filter((y, i, l) => l.indexOf(y) === i)) {
      const r = changed(rowText(prev.screen, y), rowText(s, y))
      if (!r || r[1] <= r[0]) continue
      run(at(layer, has('undo') ? 't-flash t-undo' : 't-flash t-put', r[0], y, r[1] - r[0]), [
        { opacity: 0, transform: 'scale(.94,.5)' }, { opacity: 0.5, transform: 'scale(1.02,1.12)', offset: 0.35 }, { opacity: 0, transform: 'none' },
      ], { duration: 340 })
    }
  }
  if (was && now && sameView && !has('insert') && !has('run')) {
    const cw = grid.offsetWidth / s.cols, rh = grid.offsetHeight / s.rows
    const dx = (was.x - now.x) * cw, dy = (was.y - now.y) * rh, d = Math.hypot(dx, dy)
    if (Math.abs(was.x - now.x) > 2 || Math.abs(was.y - now.y) > 1) {
      const el = at(layer, 't-trail', now.x + 0.5, now.y + 0.5, 0)
      el.style.width = `${d}px`
      const turn = `rotate(${Math.atan2(dy, dx)}rad)`
      run(el, [{ transform: `${turn} scaleX(1)`, opacity: 0.55 }, { transform: `${turn} scaleX(0)`, opacity: 0 }], { duration: 260 })
    }
  }
}
