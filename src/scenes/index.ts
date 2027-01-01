import type { Scene } from './api.ts'
import { blueprint } from './blueprint/index.ts'
import { night } from './night/index.ts'
import { pixel } from './pixel/index.ts'

export const scenes: Record<'night' | 'pixel' | 'blueprint', Scene> = { night, pixel, blueprint }
