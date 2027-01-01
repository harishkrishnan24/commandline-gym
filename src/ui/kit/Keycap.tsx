import type { CSSProperties } from 'react'
import { keyLabel } from '../../sim/keys.ts'
import type { TokKind } from '../../sim/screen.ts'
import './kit.css'

export type KeyState = 'idle' | 'next' | 'pressed' | 'done' | 'wrong'
export type KeySize = 'sm' | 'md' | 'lg'

const ROLE: Partial<Record<TokKind, string>> = { register: 'char', tmux: 'shell' }
/** The theme colour for a part of a command. Two kinds share a neighbour's colour. */
export const roleColor = (kind: TokKind) => `var(--k-${ROLE[kind] ?? kind})`

export interface KeycapProps {
  /** Key name in Vim notation: "w", "<C-r>", "<Esc>". */
  k: string
  kind?: TokKind
  state?: KeyState
  size?: KeySize
  /** Replaces the label, for keys that stand for a whole phrase. */
  label?: string
  className?: string
}
/** One physical key. Without `kind` it is a plain, uncoloured key. */
export function Keycap({ k, kind, state = 'idle', size = 'md', label, className = '' }: KeycapProps) {
  const text = label ?? keyLabel(k)
  const [, mod, rest] = /^(Ctrl|M-|S-)\s?(.+)$/.exec(text) ?? [null, '', text]
  return (
    <kbd className={`k-cap k-cap-${size} ${className}`} data-state={state} data-plain={kind ? undefined : ''} data-wide={text.length > 1 ? '' : undefined}
      style={kind ? ({ '--kc': roleColor(kind) } as CSSProperties) : undefined}>
      <span className="k-cap-top">{mod && <small>{mod.replace('M-', 'Alt').replace('S-', 'Shift')}</small>}{mod && ' '}{rest}</span>
    </kbd>
  )
}
