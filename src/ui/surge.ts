import type { RegionId } from '../game/types.ts'
/** A room powered up by a quest is celebrated when the map next opens. */
let pending: RegionId | null = null
export const queueSurge = (r: RegionId) => { pending = r }
export const takeSurge = () => { const r = pending; pending = null; return r }
