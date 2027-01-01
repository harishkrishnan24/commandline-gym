import type { RegionId } from '../game/types.ts'
import type { FC } from 'react'
export interface RegionView {
  id: RegionId; path: string; title: string
  /** 0 dark, 1 fully repaired. Lights come up in proportion. */
  power: number
  state: 'locked' | 'open' | 'repaired' | 'soon'
  /** Commands here are due for practice: lights flicker. */
  rusty: boolean
}
export interface MapProps { regions: RegionView[]; /** where the character stands */ at: RegionId; onPick: (id: RegionId) => void; /** region that was just powered up, for the celebration */ surge?: RegionId | null }
export type Mood = 'idle' | 'typing' | 'oops' | 'step' | 'win'
export interface StripProps { region: RegionId; mood: Mood; /** changes on every event so animations can restart */ beat: number; /** 0..1 through the lesson */ progress: number }
export interface Scene { Map: FC<MapProps>; Strip: FC<StripProps> }
