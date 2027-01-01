import { useSyncExternalStore } from 'react'
import { KEY, fresh, sanitise, type Save } from '../game/progress.ts'

let save = read(), persistent = true
const subs = new Set<() => void>()
function read(): Save {
  try { const t = localStorage.getItem(KEY); return t ? sanitise(JSON.parse(t)) : fresh() } catch { return fresh() }
}
function emit() { for (const f of subs) f() }
export const getSave = () => save
/** False when the browser refuses storage, for example in some private windows. */
export const isPersistent = () => persistent
export function setSave(next: Save | ((s: Save) => Save)) {
  save = typeof next === 'function' ? next(save) : next
  try { localStorage.setItem(KEY, JSON.stringify(save)); persistent = true } catch {
    // Most likely full: replays are the only large part, and the only part nobody would miss.
    try { localStorage.setItem(KEY, JSON.stringify({ ...save, lessons: Object.fromEntries(Object.entries(save.lessons).map(([k, { replay: _, ...v }]) => [k, v])) })) } catch { persistent = false }
  }
  emit()
}
export const setSetting = <K extends keyof Save['settings']>(k: K, v: Save['settings'][K]) => setSave(s => ({ ...s, settings: { ...s.settings, [k]: v } }))
const sub = (f: () => void) => { subs.add(f); return () => subs.delete(f) }
export const useSave = () => useSyncExternalStore(sub, getSave)
// Keep two open tabs in step.
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === KEY) { save = read(); emit() } })
