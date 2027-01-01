import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createTooltipController, Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip'
import type { TokKind } from '../../sim/screen.ts'
import { Keycap, roleColor } from './Keycap.tsx'
import './kit.css'

export interface Mastery { /** 0 never used, 1 mastered */ value: number; role: TokKind; skills: string[] }
/** One physical key: what it types alone, with Shift, and how wide it is. `mod` keys are drawn but do nothing. */
interface KeyDef { lo: string; hi?: string; w?: number; mod?: boolean; name?: string }

const pair = (lo: string, hi: string): KeyDef[] => [...lo].map((c, i) => ({ lo: c, hi: hi[i] }))
const az = (s: string) => pair(s, s.toUpperCase())
const key = (lo: string, name: string, w = 1): KeyDef => ({ lo, name, w })
const mod = (name: string, w = 1): KeyDef => ({ lo: name, name, w, mod: true })
const ESC = '<Esc>', BS = '<BS>', CR = '<CR>', TAB = '<Tab>'

const WIDE: KeyDef[][] = [
  [key(ESC, 'Esc'), ...pair('`1234567890-=', '~!@#$%^&*()_+'), key(BS, 'Backspace', 2)],
  [key(TAB, 'Tab', 1.5), ...az('qwertyuiop'), ...pair('[]', '{}'), { lo: '\\', hi: '|', w: 1.5 }, key('<Del>', 'Del')],
  [mod('Caps', 1.75), ...az('asdfghjkl'), ...pair(";'", ':"'), key(CR, 'Enter', 2.25), key('<PageUp>', 'PgUp')],
  [mod('Shift', 2.25), ...az('zxcvbnm'), ...pair(',./', '<>?'), mod('Shift', 1.75), key('<Up>', '↑'), key('<PageDown>', 'PgDn')],
  [mod('Ctrl', 1.5), mod('Alt', 1.25), mod('Cmd', 1.25), key(' ', 'Space', 6), mod('Alt', 1.25), mod('Ctrl', 1.75), key('<Left>', '←'), key('<Down>', '↓'), key('<Right>', '→')],
]
/** Ten keys across, so each stays big enough for a thumb. */
const NARROW: KeyDef[][] = [
  pair('1234567890', '!@#$%^&*()'), az('qwertyuiop'), [...az('asdfghjkl'), ...pair(';', ':')], [...az('zxcvbnm'), ...pair(',./', '<>?')],
  [...pair("`-=[]\\'", '~_+{}|"'), key(ESC, 'Esc', 1.5), key(BS, '⌫', 1.5)],
  [key(TAB, 'Tab', 1.5), mod('Ctrl', 1.5), key(' ', 'Space', 4.5), key(CR, 'Enter', 2.5)],
  [key('<Left>', '←', 1.5), key('<Down>', '↓', 1.5), key('<Up>', '↑', 1.5), key('<Right>', '→', 1.5), key('<PageUp>', 'PgUp', 2), key('<PageDown>', 'PgDn', 2)],
]
const ROLES: Record<TokKind, string> = {
  motion: 'Moves', operator: 'Verbs', object: 'Objects', action: 'Actions', mode: 'Modes', count: 'Counts', register: 'Registers', char: 'Characters', ex: 'Commands', search: 'Search', shell: 'Shell', tmux: 'tmux',
}
type Hit = { k: string; m: Mastery }
const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`

/** Every key this physical key can send that the map knows about, Ctrl included. */
export function hitsFor(d: { lo: string; hi?: string }, map: Record<string, Mastery>): Hit[] {
  const ctrl = d.lo.length === 1 ? [`<C-${d.lo}>`, ...(d.hi ? [`<C-${d.hi}>`] : [])] : []
  return [d.lo, ...(d.hi ? [d.hi] : []), ...ctrl].flatMap(k => (map[k] ? [{ k, m: map[k] }] : []))
}

export interface KeyboardProps {
  mastery: Record<string, Mastery>
  /** Called with every key name on the pressed key that has a skill, or its plain character when none has. */
  onSelect?: (keys: string[]) => void
  /** Key name to outline. */
  selected?: string
  label?: string
  legend?: boolean
}
export function Keyboard({ mastery, onSelect, selected, label = 'Keyboard mastery', legend = true }: KeyboardProps) {
  const root = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  const [stop, setStop] = useState('h')
  const [tip] = useState(() => createTooltipController<Hit[]>())
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 620))
    ro.observe(root.current!)
    return () => ro.disconnect()
  }, [])

  // One tab stop; arrow keys walk to the nearest key in that direction.
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    const from = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!dir || !from) return
    e.preventDefault()
    const mid = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
    const [x, y] = mid(from)
    let best: HTMLElement | null = null, score = Infinity
    for (const el of root.current!.querySelectorAll<HTMLElement>('.k-kb-rows button')) {
      const [a, b] = mid(el), along = (a - x) * dir[0] + (b - y) * dir[1], across = Math.abs((a - x) * dir[1]) + Math.abs((b - y) * dir[0])
      const d = along + across * 3
      if (el !== from && along > 4 && d < score) { best = el; score = d }
    }
    best?.focus()
  }
  const roles = [...new Set(Object.values(mastery).map(m => m.role))]

  return (
    <div className="k-kb" ref={root} role="group" aria-label={label} data-narrow={narrow ? '' : undefined}>
      <div className="k-kb-rows" onKeyDown={walk}>
        {(narrow ? NARROW : WIDE).map((row, r) => (
          <div className="k-kb-row" key={r}>
            {row.map((d, i) => {
              const style = { '--w': d.w ?? 1 } as CSSProperties
              if (d.mod) return <span key={i} className="k-kb-key k-kb-mod" style={style} aria-hidden="true">{d.name}</span>
              const hits = hitsFor(d, mastery)
              const face = (k?: string): CSSProperties => {
                const m = k ? mastery[k] : undefined
                return m ? ({ '--kc': roleColor(m.role), '--v': pct(0.12 + m.value * 0.88) } as CSSProperties) : {}
              }
              const top = hits.reduce<Hit | null>((a, h) => (!a || h.m.value > a.m.value ? h : a), null)
              const ctrl = hits.find(h => h.k.startsWith('<C-'))
              const name = d.name && d.name.length > 1 ? d.name : d.lo === ' ' ? 'Space' : d.hi && d.hi !== d.lo.toUpperCase() ? `${d.lo} and ${d.hi}` : d.lo.replace(/^<|>$/g, '')
              const says = hits.map(h => `${h.k.length === 1 ? h.k : h.k.replace(/[<>]/g, '').replace('C-', 'Ctrl ')}: ${h.m.skills.join(', ')}, ${pct(h.m.value)}`).join('. ')
              return (
                <TooltipTrigger key={i} controller={tip} payload={hits} type="button" className="k-kb-key" aria-label={`${name}. ${says || 'Nothing learned here yet'}`}
                  tabIndex={stop === d.lo ? 0 : -1} onFocus={() => setStop(d.lo)}
                  data-selected={selected !== undefined && [d.lo, d.hi, ctrl?.k].includes(selected) ? '' : undefined} data-lit={top && top.m.value > 0 ? '' : undefined}
                  style={{ ...style, ...(top ? { '--glow': roleColor(top.m.role), '--gv': top.m.value } : {}) } as CSSProperties}
                  onClick={onSelect && (() => onSelect(hits.length ? hits.map(h => h.k) : [d.lo]))}>
                  {d.hi && <span className="k-kb-half k-kb-hi" style={face(d.hi)} data-off={mastery[d.hi] ? undefined : ''}>{d.hi}</span>}
                  <span className="k-kb-half k-kb-lo" style={face(d.lo)} data-off={mastery[d.lo] ? undefined : ''} data-name={d.name ? '' : undefined}>{d.name ?? d.lo}</span>
                  {ctrl && <span className="k-kb-ctrl" style={face(ctrl.k)}>^</span>}
                </TooltipTrigger>
              )
            })}
          </div>
        ))}
      </div>
      {legend && roles.length > 0 && (
        <ul className="k-kb-legend" aria-label="Key colours">
          {roles.map(r => <li key={r}><i style={{ background: roleColor(r) }} />{ROLES[r]}</li>)}
          <li className="k-kb-scale"><span>New</span><i /><span>Mastered</span></li>
        </ul>
      )}
      <Tooltip controller={tip} delay={120} toggleable={!onSelect}>
        <TooltipContent<Hit[]> className="k-tip k-kb-tip" sideOffset={8} collisionPadding={8}>
          {s => s.payload?.length
            ? s.payload.map(h => (
              <span className="k-kb-tiprow" key={h.k}><Keycap k={h.k} kind={h.m.role} size="sm" /><span>{h.m.skills.join(', ')}</span><b>{pct(h.m.value)}</b></span>
            ))
            : 'Nothing learned here yet'}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
