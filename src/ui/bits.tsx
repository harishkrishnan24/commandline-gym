/** Small themed pieces shared by pages. */
import type { CSSProperties } from 'react'
import { useCount } from './hooks.ts'
export function Bulbs({ n, size = 18, label = true }: { n: number; size?: number; label?: boolean }) {
  return (
    <span className="a-bulbs" role={label ? 'img' : undefined} aria-label={label ? `${n} of 3 bulbs` : undefined} aria-hidden={label ? undefined : true}>
      {[1, 2, 3].map(i => (
        <svg key={i} viewBox="0 0 24 28" width={size} height={size * 1.17} data-on={i <= n || undefined} style={{ '--i': i } as CSSProperties}>
          <path className="glass" d="M12 2a8.500 8.500 0 0 0-5 15.400c1 .8 1.500 1.700 1.500 2.800h7c0-1.100.500-2 1.500-2.800A8.500 8.500 0 0 0 12 2z" />
          <path className="wire" d="M9.500 20V13.500l2.500 2 2.500-2V20" /><path className="cap" d="M8.500 22h7M9.500 25h5" />
        </svg>
      ))}
    </span>
  )
}
const MEDALS = ['', 'bronze', 'silver', 'gold'] as const
export const medalName = (n: number) => MEDALS[n] ?? ''
export function Medal({ n, size = 56, title }: { n: number; size?: number; title?: string }) {
  return (
    <svg className={`a-medal a-medal-${medalName(n) || 'none'}`} viewBox="0 0 60 72" width={size} height={size * 1.2} role="img" aria-label={title ?? (n ? `${medalName(n)} medal` : 'No medal yet')}>
      <path className="rib" d="M16 2h11l6 22-12 5zM44 2H33l-6 22 12 5z" /><circle className="rim" cx="30" cy="46" r="23" /><circle className="face" cx="30" cy="46" r="17.500" />
      <path className="mark" d="M22 39l8 7-8 7M33 53h8" />
    </svg>
  )
}
export function Count({ n, unit }: { n: number; unit?: string }) { const v = useCount(n); return <><span aria-hidden="true">{v.toLocaleString()}</span><span className="a-sr">{n}</span>{unit}</> }
export const mins = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'under a minute' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
