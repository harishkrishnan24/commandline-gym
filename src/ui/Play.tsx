import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import content from 'virtual:content'
import { explain } from '../game/explain.ts'
import { allLessons, allStages, finish, medalName, quest, stageView, type Outcome } from '../game/progress.ts'
import { Session, type Help } from '../game/session.ts'
import { ROWS, type Lesson, type More } from '../game/types.ts'
import { keyLabel, parseKeys } from '../sim/keys.ts'
import type { Ev, Tok } from '../sim/screen.ts'
import type { Mood } from '../scenes/api.ts'
import { scenes } from '../scenes/index.ts'
import { Bulbs, Count, Medal } from './bits.tsx'
import { reducedMotion, useKeys, useTitle } from './hooks.ts'
import { Button, IconButton, Segmented } from './kit/controls.tsx'
import { Icon } from './kit/Icon.tsx'
import { Keycap } from './kit/Keycap.tsx'
import { Accordion, Drawer, toast } from './kit/overlays.tsx'
import { Md } from './markdown.tsx'
import { Replay } from './Replay.tsx'
import { go } from './router.ts'
import { sound } from './sound.ts'
import { getSave, setSave, setSetting, useSave } from './store.ts'
import { queueSurge } from './surge.ts'
import { createFxBus, KeyReader, Terminal, useFitCols, type TerminalHandle } from './terminal/index.ts'

export const moreBody = (m: More, user: string) => {
  const p = content.photos.find(x => x.id === m.photo)
  return (
    <>
      {p && <figure className="a-photo"><img src={'./photos/' + p.file} alt={p.alt} width={p.width} height={p.height} loading="lazy" /><figcaption>{p.caption}. Photo: <a href={p.source} target="_blank" rel="noreferrer">{p.credit}</a>, {p.license}, resized</figcaption></figure>}
      <Md text={m.body} vars={{ user }} />
      {!!m.sources?.length && <p className="a-sources">Check it yourself: {m.sources.map((s, i) => <span key={s.url}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></span>)}</p>}
    </>
  )
}

export default function Play({ id }: { id: string }) {
  const lesson = allLessons(content).find(l => l.id === id), stage = allStages(content).find(s => s.lessons.some(l => l.id === id)), save = useSave()
  if (!lesson || !stage) return <main className="a-page"><h1>That lesson does not exist</h1><p>It may have been renamed.</p><a href="#/">Back to the map</a></main>
  if (stageView(content, save, stage).state === 'locked') return <main className="a-page"><h1>{stage.title} is still locked</h1><p>Beat the quests before it first. You can take a quest straight away if you already know the material.</p><a href={'#/stage/' + stage.id}>See what it needs</a></main>
  return <Player lesson={lesson} stage={stage} />
}

function Player({ lesson, stage }: { lesson: Lesson; stage: ReturnType<typeof allStages>[number] }) {
  const save = useSave(), user = save.name, { Strip } = scenes[save.settings.theme]
  const [s] = useState(() => new Session(lesson, user, lesson.kind === 'quest' && save.settings.help === 'guided' && save.lessons[lesson.id] ? 'tips' : save.settings.help))
  const fx = useMemo(createFxBus, []), term = useRef<TerminalHandle>(null), box = useRef<HTMLDivElement>(null), cols = useFitCols(box, { max: 76, min: 40 })
  const [version, bump] = useReducer((n: number) => n + 1, 0)
  const [mood, setMood] = useState<Mood>('idle'), [beat, setBeat] = useState(0), [last, setLast] = useState<{ toks: Tok[]; ok: boolean }>({ toks: [], ok: true })
  const [note, setNote] = useState<string | null>(null), [why, setWhy] = useState<string | null>(null), [tip, setTip] = useState(0), [watching, setWatching] = useState(false)
  const [more, setMore] = useState(false), [out, setOut] = useState<(Outcome & { bulbs: 1 | 2 | 3; moves: number; ms: number }) | null>(null)
  const t0 = useRef(0), tally = useRef({ keys: 0, ms: 0, commands: 0, slips: 0, at: 0 }), stopWatch = useRef(0), side = useRef<HTMLDivElement>(null)
  useTitle(lesson.title)
  const feel = (m: Mood) => { setMood(m); setBeat(b => b + 1) }

  useEffect(() => {
    s.onEvent = (e: Ev) => {
      fx.emit(e); sound.fromEvent(e)
      if (e.t === 'command') setLast({ toks: e.toks, ok: e.ok })
      if (e.t === 'run') tally.current.commands++
      if (e.t === 'fail') { setNote(e.why); feel('oops'); tally.current.slips++ }
    }
    return () => { s.onEvent = null }
  }, [s, fx])
  // Practice time and key counts are saved when leaving, even mid-lesson.
  useEffect(() => () => {
    clearInterval(stopWatch.current)
    const { at: _, ...t } = tally.current
    if (t.keys) setSave(x => ({ ...x, stats: { keys: x.stats.keys + t.keys, ms: x.stats.ms + t.ms, commands: x.stats.commands + t.commands, slips: x.stats.slips + t.slips } }))
    tally.current = { keys: 0, ms: 0, commands: 0, slips: 0, at: 0 }
  }, [])
  // On recall steps memory gets the first try; the key appears if nothing happens for a while.
  useEffect(() => {
    if (!s.recalling || out) return
    const t = setTimeout(() => { s.show(); bump() }, 9000)
    return () => clearTimeout(t)
  }, [version, s, out])

  const press = (key: string, own = true) => {
    if (s.done || (own && watching)) return
    const now = Date.now()
    if (!t0.current) t0.current = now
    if (own) { const t = tally.current; t.keys++; t.ms += Math.min(15000, t.at ? now - t.at : 0); t.at = now }
    setNote(null); feel('typing')
    const r = s.feed(key, now)
    if (r.t === 'refused') { tally.current.slips++; feel('oops'); sound.play('fail'); fx.emit({ t: 'fail', why: '' }); setNote(key === ' ' ? null : `That was ${keyLabel(key)}. This step needs ${keyLabel(r.want)} next.`) }
    if (r.t === 'almost') setNote(r.what === 'esc' ? 'The text is right. Press Esc to go back to Normal mode.' : 'The text is right, but the file is not saved yet.')
    if (r.t === 'step') {
      if (!own) { bump(); return r }
      setWhy(s.lesson.steps[r.index].why ?? null); setTip(0); setLast({ toks: [], ok: true }); feel(r.done ? 'win' : 'step'); sound.play(r.done ? 'win' : 'step')
      side.current?.scrollTo({ top: 0 })
      if (r.done) complete(now)
    }
    bump()
    return r
  }
  const complete = (now: number) => {
    const r = { bulbs: s.bulbs, moves: s.moves, ms: now - t0.current, log: s.log }, o = finish(content, getSave(), lesson, r, now)
    setSave(o.save)
    if (o.repaired) queueSurge(stage.region)
    setTimeout(() => setOut({ ...o, ...r }), reducedMotion() ? 0 : 900)
    o.badges.forEach((b, i) => setTimeout(() => { toast({ title: `Badge: ${b.name}`, body: b.about, tone: 'success', icon: <Icon name="star" /> }); sound.play('badge') }, 1600 + i * 900))
  }
  const reset = () => { clearInterval(stopWatch.current); setWatching(false); s.resetStep(); setNote(null); setLast({ toks: [], ok: true }); bump(); term.current?.focus() }
  const help = (h: Help) => { s.setHelp(h); setSetting('help', h); setTip(0); setNote(null); bump(); term.current?.focus() }
  /** Plays the answer, then puts everything back so the learner does it themselves. */
  const watch = () => {
    s.reveal(); reset(); s.reveal(); setTip(2); setWatching(true)
    const step = s.step, keys = [...s.solution], guided = s.help
    s.help = 'tips'
    let i = 0
    stopWatch.current = window.setInterval(() => {
      const r = i < keys.length ? press(keys[i++], false) : undefined
      if (r?.t === 'step' || i >= keys.length) {
        clearInterval(stopWatch.current)
        stopWatch.current = window.setTimeout(() => { s.rewind(step); s.help = guided; s.reveal(); setWatching(false); setLast({ toks: [], ok: true }); bump(); term.current?.focus() }, 1400)
      }
    }, 260)
  }
  const restart = () => { s.restart(); t0.current = 0; setOut(null); setWhy(null); setTip(0); setLast({ toks: [], ok: true }); setMood('idle'); bump(); requestAnimationFrame(() => term.current?.focus()) }

  const step = s.current, n = s.lesson.steps.length, building = !!(s.machine.vim ? s.machine.vim.pending.length : s.machine.shell.input)
  const parts = building || last.toks.length ? explain(s.machine, last.toks, content.skills) : []
  const next = s.next, title = watching ? { title: 'Watch', body: 'Then it is your turn' }
    : note ? { title: note } : next ? { title: <>Now press {keyLabel(next)}</> } : s.recalling ? { title: 'You have met this one before', body: 'Try to remember it. The key appears if you need it.' } : parts.length ? undefined : { title: <span className="a-idle">Every key you press is explained here</span> }
  const all = allLessons(content).filter(l => l.id.startsWith(stage.id + '/')), following = all[all.indexOf(lesson) + 1]

  return (
    <main className="a-play" data-kind={lesson.kind}>
      <div className="a-strip"><Strip region={stage.region} mood={mood} beat={beat} progress={s.step / n} /></div>
      <header className="a-play-bar">
        <IconButton label="Leave for the map" side="right" onClick={() => go('stage/' + stage.id)}><Icon name="back" /></IconButton>
        <p><a href={'#/stage/' + stage.id}>{stage.title}</a><span aria-hidden="true"> / </span>{lesson.kind === 'quest' ? 'Quest' : `Lesson ${all.indexOf(lesson) + 1}`}</p>
        <ol className="a-dots" aria-label={`Step ${Math.min(s.step + 1, n)} of ${n}`}>{s.lesson.steps.map((_, i) => <li key={i} data-s={i < s.step ? 'done' : i === s.step ? 'now' : undefined} />)}</ol>
        {!out && <span title={{ guided: 'Shows you each key. Finishes with one bulb.', tips: 'Hints when you ask. Seeing the answer costs bulbs.', solo: 'Just you and the machine.' }[s.help]}><Segmented label="Help" value={s.help} onChange={help} options={[{ value: 'guided', label: 'Guided' }, { value: 'tips', label: 'Tips' }, { value: 'solo', label: 'Solo' }]} /></span>}
        {!out && <Button variant="quiet" size="sm" onClick={reset}>Restart step</Button>}
      </header>
      <div className="a-stagearea">
        <div className="a-term" ref={box} data-terminal="">
          <Terminal ref={term} app={s.machine} version={version} cols={cols} rows={ROWS} onKey={k => { press(k) }} fx={fx} label={s.machine.title} autoFocus readOnly={watching || s.done} />
        </div>
        <div className="a-side" data-won={out ? '' : undefined}>
          {out ? <Win out={out} lesson={lesson} session={s} stageId={stage.id} following={following} onAgain={restart} /> : (
            <>
              <div className="a-read" ref={side} tabIndex={-1}>
              <h1>{s.lesson.title}</h1>
              {why && <div className="a-why" key={s.step}><strong>Solved.</strong> <Md text={why} vars={{ user }} /></div>}
              {s.step === 0 ? <Md text={s.lesson.teach} vars={{ user }} /> : <details className="a-teach"><summary>Read the lesson again</summary><Md text={s.lesson.teach} vars={{ user }} /></details>}
              {lesson.more.length > 0 && <Button variant="quiet" onClick={() => setMore(true)}>Learn more: {[...new Set(lesson.more.map(m => m.kind))].join(', ')}</Button>}
              </div>
              {step && (
                <section className="a-task" aria-live="polite" key={'t' + s.step}>
                  <h2>{lesson.kind === 'quest' ? 'Task' : 'Step'} {s.step + 1} of {n}{step.recall?.length ? <em>From memory</em> : null}</h2>
                  <Md text={step.say} vars={{ user }} />
                  {s.help === 'guided' && !s.recalling && <Script keys={s.solution} at={s.progress} />}
                  {s.help === 'guided' && s.recalling && <Button size="sm" variant="quiet" onClick={() => { s.show(); bump(); term.current?.focus() }}>Show me the key</Button>}
                  {s.help === 'tips' && (
                    <div className="a-tips">
                      {tip >= 1 && <div className="a-tip"><Md text={step.hint} vars={{ user }} /></div>}
                      {tip >= 2 && <Script keys={parseKeys(step.keys)} at={-1} />}
                      <div className="a-row">
                        {tip === 0 && <Button size="sm" variant="quiet" onClick={() => { setTip(1); term.current?.focus() }}>Give me a tip</Button>}
                        {tip === 1 && <Button size="sm" variant="quiet" onClick={() => { s.reveal(); setTip(2); term.current?.focus() }}>Show the answer</Button>}
                        {tip >= 1 && <Button size="sm" variant="quiet" disabled={watching} onClick={watch}>Watch it done</Button>}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
      {!out && <div className="a-reader"><KeyReader toks={parts.map(({ k, kind }) => ({ k, kind }))} explain={parts} status={building ? 'building' : last.ok ? 'done' : 'failed'} next={next && !(building && s.machine.front === 'shell' && next.length === 1) ? next : undefined} message={title} /></div>}
      <Drawer open={more} onOpenChange={o => { setMore(o); if (!o) requestAnimationFrame(() => term.current?.focus()) }} title={lesson.title} description="Optional reading. The lesson works without it.">
        <Accordion items={lesson.more.map((m, i) => ({ id: String(i), title: m.title, kind: m.kind, body: moreBody(m, user) }))} defaultOpen={['0']} />
      </Drawer>
    </main>
  )
}

/** The keys to press, with the ones already pressed marked. Typed text stays readable as text. */
export function Script({ keys, at }: { keys: string[]; at: number }) {
  const groups: { text?: string; key?: string; from: number }[] = []
  keys.forEach((k, i) => {
    const g = groups.at(-1)
    if (k.length === 1 && keys.length > 4) { if (g?.text !== undefined) g.text += k; else groups.push({ text: k, from: i }) } else groups.push({ key: k, from: i })
  })
  return (
    <p className="a-script" aria-label={'Keys: ' + keys.map(keyLabel).join(' ')}>
      {groups.map(g => g.key ? <Keycap key={g.from} k={g.key} size="sm" state={at < 0 ? 'idle' : g.from < at ? 'done' : g.from === at ? 'next' : 'idle'} />
        : <code key={g.from} aria-hidden="true">{[...g.text!].map((c, j) => <span key={j} data-s={at < 0 ? undefined : g.from + j < at ? 'done' : g.from + j === at ? 'next' : undefined}>{c}</span>)}</code>)}
    </p>
  )
}

function Win({ out, lesson, session, stageId, following, onAgain }: { out: Outcome & { bulbs: 1 | 2 | 3; moves: number; ms: number }; lesson: Lesson; session: Session; stageId: string; following?: Lesson; onAgain: () => void }) {
  const isQuest = lesson.kind === 'quest', first = useRef<HTMLDivElement>(null), [replay, setReplay] = useState(false), save = useSave()
  const track = content.tracks.find(t => t.id === stageId.split('/')[0])!, certified = isQuest && track.stages.every(x => save.lessons[quest(x).id])
  const on = () => { if (isQuest) go(''); else if (following) go('play/' + following.id); else go('stage/' + stageId) }
  useEffect(() => { const t = setTimeout(() => first.current?.querySelector('button')?.focus(), 350); return () => clearTimeout(t) }, [])
  useKeys(e => { if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button,a')) on() })
  const advice = out.bulbs === 3 ? 'As short as our own solution, with no help. That is mastery.'
    : out.bulbs === 2 ? `No help needed. For ${isQuest ? 'gold' : 'the third bulb'}, do it in ${session.par} keys or fewer.` : `Done. For ${isQuest ? 'silver' : 'a second bulb'}, play it again in Tips or Solo without seeing the answer.`
  return (
    <section className="a-win" aria-live="polite">
      <h1>{isQuest ? (out.repaired ? 'Quest complete' : 'Done again') : 'Lesson complete'}</h1>
      {isQuest ? <Medal n={out.bulbs} size={104} title={`${medalName(out.bulbs)} medal`} /> : <Bulbs n={out.bulbs} size={52} />}
      <p className="a-advice">{advice}</p>
      <dl className="a-score">
        <div><dt>Keys</dt><dd>{out.moves} <small>ours: {session.par}</small></dd></div>
        <div><dt>Time</dt><dd>{Math.floor(out.ms / 60000)}:{String(Math.floor(out.ms / 1000) % 60).padStart(2, '0')}</dd></div>
        <div><dt>Power</dt><dd>{out.watts ? <>+<Count n={out.watts} /> W</> : <small>already earned</small>}</dd></div>
      </dl>
      {out.rankUp && <p className="a-rank">New rank: <strong>{out.rankUp}</strong></p>}
      <div className="a-row" ref={first}>
        <Button size="lg" onClick={on}>{isQuest ? (out.repaired ? 'Turn on the lights' : 'Back to the map') : following ? (following.kind === 'quest' ? 'Take the quest' : 'Next lesson') : 'Back to the map'}</Button>
        <Button size="lg" variant="quiet" onClick={onAgain}>Play again</Button>
      </div>
      {certified && <p><a href={'#/certificate/' + track.id}>Your {track.title} certificate is ready</a></p>}
      <Button variant="quiet" onClick={() => setReplay(true)}>Compare with the short solution</Button>
      <Replay open={replay} onOpenChange={setReplay} lesson={lesson} yours={session.log.map(k => [k.key, k.step])} />
    </section>
  )
}
