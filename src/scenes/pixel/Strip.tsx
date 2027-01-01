import { useRef } from 'react'
import type { CSSProperties } from 'react'
import type { RegionId } from '../../game/types.ts'
import type { StripProps } from '../api.ts'
import { Art, html, usePause, useStrip } from '../night/kit.tsx'
import type { Html } from '../night/kit.tsx'
import { stripArt } from './strip-art.ts'

const cache: Partial<Record<RegionId, Html>> = {}
const to = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` })

const PLAYS: Parameters<typeof useStrip>[5] = {
  idle: [],
  typing: [
    ['arm', [to(0, 0), to(0, 2), to(0, 0)], 130, 'steps(2)'],
    ['screen', [{ opacity: 0.5 }, { opacity: 1 }], 150, 'steps(2)'],
    ['tap', [{ opacity: 1, ...to(0, 0) }, { opacity: 1, ...to(1, -8), offset: 0.8 }, { opacity: 0, ...to(1, -10) }], 380, 'steps(8)'],
  ],
  oops: [
    ['device', [0, -2, 2, -1, 1, 0].map(x => to(x, 0)), 420, 'steps(1)'],
    ['spark', [{ opacity: 1, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.2)' }, { opacity: 0, transform: 'scale(1.2)' }], 480, 'steps(5)'],
    ['hmm', [{ opacity: 0, ...to(0, 3) }, { opacity: 1, ...to(0, 0), offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], 1300, 'steps(12)'],
  ],
  step: [
    ['device', [to(0, 0), to(0, -2), to(0, 0)], 300, 'steps(4)'],
    ['hero', [to(0, 0), to(0, -5), to(0, 0)], 380, 'steps(8)'],
    ['burst', [{ opacity: 0.2 }, { opacity: 0 }], 300, 'steps(3)'],
  ],
  win: [
    ['burst', [{ opacity: 0.8 }, { opacity: 0 }], 600, 'steps(5)'],
    ['device', [0, -5, 0, -2, 0].map(y => to(0, y)), 700, 'steps(3)'],
    ['hero', [0, -9, 0, -6, 0, -3, 0].map(y => to(0, y)), 1300, 'steps(4)'],
    ['party', [{ opacity: 1, ...to(0, 0) }, { opacity: 1, transform: 'translate(var(--x), var(--y))', offset: 0.45 }, { opacity: 0, transform: 'translate(var(--x), 18px)' }], 1300, 'steps(14)'],
  ],
}

export function Strip({ region, mood, beat, progress }: StripProps) {
  const ref = useRef<HTMLDivElement>(null)
  const art = (cache[region] ??= html(stripArt(region)))
  usePause(ref)
  useStrip(ref, art, mood, beat, progress, PLAYS)
  return (
    <div ref={ref} className={`px-strip m-${mood}`} style={{ '--pr': mood === 'win' ? 1 : progress } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 320 62" focusable="false" shapeRendering="crispEdges"><Art art={art} /></svg>
    </div>
  )
}
