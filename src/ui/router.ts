import { useSyncExternalStore } from 'react'
export type Route =
  | { page: 'map' } | { page: 'stage'; id: string } | { page: 'play'; id: string } | { page: 'skills' } | { page: 'profile' } | { page: 'repair' } | { page: 'certificate'; id: string }
export function parseRoute(hash: string): Route {
  const p = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s) } catch { return s } })
  const id = p.slice(1).join('/')
  if (p[0] === 'stage' && p.length === 3) return { page: 'stage', id }
  if (p[0] === 'play' && p.length === 4) return { page: 'play', id }
  if (p[0] === 'certificate' && p[1]) return { page: 'certificate', id }
  if (p[0] === 'skills' || p[0] === 'profile' || p[0] === 'repair') return { page: p[0] }
  return { page: 'map' }
}
export const go = (path: string) => { location.hash = '#/' + path }
export const useHash = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, () => location.hash)
