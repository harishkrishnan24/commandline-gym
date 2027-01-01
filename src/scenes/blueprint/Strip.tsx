import { useRef } from 'react'
import type { CSSProperties } from 'react'
import type { RegionId } from '../../game/types.ts'
import type { StripProps } from '../api.ts'
import { Art, html, usePause, useStrip } from '../night/kit.tsx'
import type { Html } from '../night/kit.tsx'
import { stripArt } from './strip-art.ts'

const cache: Partial<Record<RegionId, Html>> = {}
const up = (x: number, y: number, r = 0, s = 1) => `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`

const PLAYS: Parameters<typeof useStrip>[5] = {
  idle: [],
  typing: [
    ['arm', [{ transform: 'rotate(0)' }, { transform: 'rotate(11deg)' }, { transform: 'rotate(0)' }], 130],
    ['screen', [{ opacity: 0.45 }, { opacity: 1 }], 160],
    ['tap', [{ opacity: 0, transform: up(0, 6, 0, 0.5) }, { opacity: 1, transform: up(0, -5, 10), offset: 0.3 }, { opacity: 0, transform: up(4, -30, 60) }], 420],
  ],
  oops: [
    ['device', [0, -7, 5, -3, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), 440],
    ['spark', [{ opacity: 0, transform: up(0, 14, 0, 0.5) }, { opacity: 1, transform: up(0, 0), offset: 0.25 }, { opacity: 0, transform: up(0, -16, 0, 0.8) }], 480],
    ['hmm', [{ opacity: 0, transform: up(0, 6, 0, 0.5) }, { opacity: 1, transform: up(0, 0), offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: up(0, -4) }], 1300],
  ],
  step: [
    ['device', [0, -10, 0].map(y => ({ transform: `translateY(${y}px)` })), 420, 'cubic-bezier(.3,.6,.5,1)'],
    ['hero', [0, -4, 0].map(y => ({ transform: `translateY(${y}px)` })), 420],
    ['burst', [{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0 }], 800],
  ],
  win: [
    ['burst', [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: 0.2 }, { opacity: 0, transform: 'scale(1.7)' }], 1500],
    ['device', [0, -18, 0, -6, 0].map(y => ({ transform: `translateY(${y}px)` })), 850],
    ['hero', [0, -7, 0, -5, 0].map(y => ({ transform: `translateY(${y}px)` })), 1000],
    ['party', [{ opacity: 0, transform: up(0, 0, 0, 0.4) }, { opacity: 1, transform: up(0, -90, 90), offset: 0.25 }, { opacity: 1, offset: 0.65 }, { opacity: 0, transform: up(0, -210, 300, 0.7) }], 1500, 'cubic-bezier(.15,.7,.4,1)'],
  ],
}

export function Strip({ region, mood, beat, progress }: StripProps) {
  const ref = useRef<HTMLDivElement>(null)
  const art = (cache[region] ??= html(stripArt(region)))
  usePause(ref)
  useStrip(ref, art, mood, beat, progress, PLAYS)
  return (
    <div ref={ref} className={`bp-strip m-${mood}`} style={{ '--pr': mood === 'win' ? 1 : progress } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 1280 250" focusable="false"><Art art={art} /></svg>
    </div>
  )
}
