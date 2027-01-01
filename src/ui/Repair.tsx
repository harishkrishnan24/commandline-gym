/** Daily repair: one step from each of up to five rusty lessons, from memory. */
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import content from 'virtual:content'
import { finishRepair, rustyLessons, uptime } from '../game/progress.ts'
import { Session } from '../game/session.ts'
import { ROWS } from '../game/types.ts'
import { parseKeys } from '../sim/keys.ts'
import { Button } from './kit/controls.tsx'
import { Md } from './markdown.tsx'
import { Script } from './Play.tsx'
import { Top } from './Top.tsx'
import { createFxBus, Terminal, useFitCols } from './terminal/index.ts'
import { sound } from './sound.ts'
import { getSave, setSave, useSave } from './store.ts'
import { go } from './router.ts'
import { useTitle } from './hooks.ts'

export default function Repair() {
  const save = useSave(), [lessons] = useState(() => rustyLessons(content, getSave()).slice(0, 5)), [i, setI] = useState(0), ok = useRef<Record<string, boolean>>({}), [done, setDone] = useState(false)
  useTitle('Daily repair')
  if (!lessons.length) return <main className="a-page"><Top title="Daily repair" /><p className="a-lede">Nothing is rusty today. Skills need attention again a few days after you learn them, just before you would forget, and the lights in their room start to flicker when they do.</p><Button onClick={() => go('')}>Back to the map</Button></main>
  if (done) { const good = lessons.filter(l => ok.current[l.id]).length; return (
    <main className="a-page"><Top title="Repairs done" /><p className="a-lede">{good} of {lessons.length} came straight from memory{good === lessons.length ? '. They will stay bright for much longer now.' : '. The others will come back tomorrow, which is how they will stick.'}</p><p>Uptime: {uptime(save.days)} {uptime(save.days) === 1 ? 'day' : 'days'}.</p><Button size="lg" onClick={() => go('')}>Back to the map</Button></main>) }
  const next = (unaided: boolean) => {
    ok.current[lessons[i].id] = unaided
    if (i + 1 < lessons.length) setI(i + 1)
    else { setSave(finishRepair(content, getSave(), lessons, ok.current).save); sound.play('win'); setDone(true) }
  }
  return <main className="a-page"><Top title="Daily repair"><p>{i + 1} of {lessons.length}</p></Top><One key={lessons[i].id} lesson={lessons[i]} onDone={next} /></main>
}
function One({ lesson, onDone }: { lesson: (typeof content.tracks)[number]['stages'][number]['lessons'][number]; onDone: (unaided: boolean) => void }) {
  const user = useSave().name, fx = useMemo(createFxBus, []), box = useRef<HTMLDivElement>(null), cols = useFitCols(box, { max: 76, min: 40 }), [, bump] = useReducer((n: number) => n + 1, 0), v = useRef(0)
  const [s] = useState(() => { const s = new Session(lesson, user, 'tips'), own = lesson.steps.map((x, i) => (x.recall?.length ? -1 : i)).filter(i => i >= 0); s.only(own[(Math.random() * own.length) | 0] ?? 0); return s })
  const at = useRef(s.step), step = s.lesson.steps[at.current], [tip, setTip] = useState(0), [won, setWon] = useState(false)
  useEffect(() => { s.onEvent = e => { fx.emit(e); sound.fromEvent(e) }; return () => { s.onEvent = null } }, [s, fx])
  const key = (k: string) => { if (won) { if (k === '<CR>') onDone(tip < 2); return } const r = s.feed(k); v.current++; bump(); if (r.t === 'step') { setWon(true); sound.play('step') } }
  return (
    <div className="a-stagearea">
      <div className="a-term" ref={box} data-terminal=""><Terminal app={s.machine} version={v.current} cols={cols} rows={ROWS} onKey={key} fx={fx} label={s.machine.title} autoFocus /></div>
      <div className="a-side"><h2>{lesson.title}</h2><Md text={step.say} vars={{ user }} />
        {won ? <><div className="a-why"><strong>Still got it.</strong> {step.why && <Md text={step.why} vars={{ user }} />}</div><Button size="lg" onClick={() => onDone(tip < 2)}>Next</Button></> : (
          <div className="a-tips">{tip >= 1 && <div className="a-tip"><Md text={step.hint} vars={{ user }} /></div>}{tip >= 2 && <Script keys={parseKeys(step.keys)} at={-1} />}
            {tip < 2 && <Button size="sm" variant="quiet" onClick={() => setTip(tip + 1)}>{tip ? 'Show the answer' : 'Give me a tip'}</Button>}</div>)}
      </div>
    </div>
  )
}
