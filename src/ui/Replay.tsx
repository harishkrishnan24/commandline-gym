/** Your solution and the short one, side by side, key by key. */
import { useEffect, useMemo, useReducer, useState } from 'react'
import { compare, Session } from '../game/session.ts'
import type { Lesson } from '../game/types.ts'
import { Button } from './kit/controls.tsx'
import { Dialog } from './kit/overlays.tsx'
import { Keycap } from './kit/Keycap.tsx'
import { Markdown } from './markdown.tsx'
import { Terminal } from './terminal/index.ts'
import { useSave } from './store.ts'

export function Replay({ open, onOpenChange, lesson, yours }: { open: boolean; onOpenChange: (o: boolean) => void; lesson: Lesson; yours: [string, number][] }) {
  return <Dialog open={open} onOpenChange={onOpenChange} size="lg" title="Two ways to do it" description="Look for where the short one saves keys. Yours is not wrong, and some steps have several good answers.">{open && <Body lesson={lesson} yours={yours} />}</Dialog>
}
function Body({ lesson, yours }: { lesson: Lesson; yours: [string, number][] }) {
  const user = useSave().name, steps = useMemo(() => compare(lesson, yours.map(([key, step]) => ({ key, step, at: 0 }))), [lesson, yours])
  const worst = Math.max(0, steps.reduce((b, s, i) => (s.yours.length - s.short.length > steps[b].yours.length - steps[b].short.length ? i : b), 0))
  const [step, setStep] = useState(worst), [pos, setPos] = useState(0), [playing, setPlaying] = useState(true), [, bump] = useReducer((n: number) => n + 1, 0)
  const cur = steps[step], len = Math.max(cur.yours.length, cur.short.length)
  const runs = useMemo(() => [cur.yours, cur.short].map(keys => { const s = new Session(lesson, user, 'tips'); s.only(step); keys.slice(0, pos).forEach(k => s.machine.feed(k)); return s.machine }), [lesson, user, step, pos, cur])
  useEffect(() => { if (!playing) return; if (pos >= len) { setPlaying(false); return } const t = setTimeout(() => { setPos(p => p + 1); bump() }, 320); return () => clearTimeout(t) }, [playing, pos, len])
  const pick = (i: number) => { setStep(i); setPos(0); setPlaying(true) }
  return (
    <div className="a-replay">
      <ol className="a-steps" aria-label="Steps">{steps.map((s, i) => { const d = s.yours.length - s.short.length; return <li key={i}><button aria-pressed={i === step} onClick={() => pick(i)}>Step {i + 1}<small>{d > 0 ? `${d} more` : d < 0 ? `${-d} fewer` : 'same'}</small></button></li> })}</ol>
      <Markdown vars={{ user }}>{cur.say}</Markdown>
      <div className="a-two">
        {(['You', 'Short solution'] as const).map((name, i) => { const keys = i ? cur.short : cur.yours; return (
          <section key={name} aria-label={name}><h3>{name} <small>{Math.min(pos, keys.length)} of {keys.length} keys</small></h3>
            <Terminal app={runs[i]} version={pos + step * 1e4} cols={60} rows={14} onKey={() => {}} readOnly minFont={9} touchBar="never" label={`${name}, screen`} />
            <p className="a-strip-keys">{keys.slice(0, pos).slice(-12).map((k, j) => <Keycap key={j} k={k} size="sm" state="done" />)}</p></section>) })}
      </div>
      <div className="a-row"><Button onClick={() => { if (pos >= len) setPos(0); setPlaying(p => !p || pos >= len) }}>{playing ? 'Pause' : pos >= len ? 'Play again' : 'Play'}</Button>
        <Button variant="quiet" disabled={!pos} onClick={() => { setPlaying(false); setPos(p => p - 1) }}>Back one key</Button><Button variant="quiet" disabled={pos >= len} onClick={() => { setPlaying(false); setPos(p => p + 1) }}>Forward one key</Button></div>
    </div>
  )
}
