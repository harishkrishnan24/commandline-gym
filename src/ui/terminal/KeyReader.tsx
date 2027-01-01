import type { ReactNode } from 'react'
import { parseKeys } from '../../sim/keys.ts'
import type { Tok, TokKind } from '../../sim/screen.ts'
import { Keycap, type KeyState } from '../kit/Keycap.tsx'
import './terminal.css'

/** The meaning of one part of a command: "delete" / "the verb". */
export interface Explain { k: string; kind: TokKind; label: string; sub?: string }
export interface KeyReaderProps {
  /** The command being typed, or the last one finished. */
  toks: Tok[]
  status: 'building' | 'done' | 'failed'
  /** One entry per part. Entries beyond `toks` are shown as still to come. */
  explain: Explain[]
  /** Guided mode: the key to press now. Typing tips and the key's pulse follow it. */
  next?: string
  message?: { title: ReactNode; body?: ReactNode }
}
const KIND: Record<TokKind, string> = {
  count: 'how many times', register: 'where to keep it', operator: 'the verb', motion: 'how far', object: 'on what', action: 'a command', mode: 'switch mode', char: 'the character', ex: 'typed command', search: 'look for', shell: 'command', tmux: 'tmux command',
}
export interface Part extends Explain { state: KeyState; keys: string[] }

/** Lines up what was typed, what it means, and what comes next. */
export function readParts({ toks, status, explain, next }: Omit<KeyReaderProps, 'message'>): Part[] {
  const typed = status === 'failed' ? 'wrong' : status === 'done' ? 'done' : 'idle'
  const parts: Part[] = toks.map((t, i) => {
    const e = explain[i]
    return { k: t.k, kind: t.kind, label: e?.label ?? '', sub: e?.sub ?? KIND[t.kind], state: typed, keys: parseKeys(t.k) }
  })
  if (status !== 'building' && !next) return parts
  const ahead = explain.slice(toks.length).map((e): Part => ({ ...e, state: 'idle', keys: parseKeys(e.k) }))
  if (next !== undefined) {
    // The next key starts the next part, continues the one being typed, or has no explanation of its own.
    const i = ahead.findIndex(p => p.keys[0] === next || p.keys.includes(next))
    if (i === 0) ahead[0].state = 'next'
    else ahead.unshift({ k: next, kind: 'char', label: '', sub: '', state: 'next', keys: [next] })
  }
  return [...parts, ...ahead]
}

export function KeyReader({ toks, status, explain, next, message }: KeyReaderProps) {
  const parts = readParts({ toks, status, explain, next })
  return (
    <section className="t-reader" data-status={status} aria-label="What your keys mean">
      {parts.length > 0 && (
        <ol className="t-parts">
          {parts.map((p, i) => {
            const later = i >= toks.length && p.state === 'idle'
            // Short parts show each key; a whole typed line is one wide key.
            const caps = p.keys.length <= 3 ? p.keys : [p.k]
            const at = p.state === 'next' ? Math.max(0, caps.indexOf(next!)) : 0
            return (
              // Typed parts keep their element from "next" to "pressed", so the key moves instead of blinking in again.
              <li key={i} className="t-part" data-later={later ? '' : undefined} data-state={p.state}>
                <span className="t-caps">
                  {caps.map((k, j) => <Keycap key={j} k={k} label={p.keys.length > 3 ? p.k : undefined} kind={p.state === 'next' || later ? undefined : p.kind} state={p.state === 'next' ? (j === at ? 'next' : j < at ? 'done' : 'idle') : p.state} size="lg" />)}
                </span>
                {(p.label || p.sub) && <span className="t-mean">{p.label && <strong>{p.label}</strong>}{p.sub && <span>{p.sub}</span>}</span>}
              </li>
            )
          })}
        </ol>
      )}
      {message && <div className="t-say" role="status"><strong>{message.title}</strong>{message.body && <span>{message.body}</span>}</div>}
    </section>
  )
}
