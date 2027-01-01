import { useEffect, useMemo, useRef, useState } from 'react'
import content from 'virtual:content'
import { allStages, isRusty, medalName, nextLesson, quest, rank, rustyLessons, stageFor, stageView, totalWatts, uptime } from '../game/progress.ts'
import { REGIONS, type RegionId } from '../game/types.ts'
import { scenes } from '../scenes/index.ts'
import type { RegionView } from '../scenes/api.ts'
import { Button, IconButton } from './kit/controls.tsx'
import { Drawer } from './kit/overlays.tsx'
import { Icon } from './kit/Icon.tsx'
import { Keycap } from './kit/Keycap.tsx'
import { Bulbs, Medal } from './bits.tsx'
import { DIRS, moveFocus, useKeys, useTitle } from './hooks.ts'
import { go } from './router.ts'
import { useSave } from './store.ts'
import { nextSurge, surgeShown } from './surge.ts'
import { sound } from './sound.ts'

const SOON: Partial<Record<RegionId, string>> = { etc: 'Permissions and configuration', proc: 'Processes and signals', bin: 'Shell scripting', root: 'The final repair' }
export function MapPage({ stageId, openPalette, openSettings, openKeys }: { stageId: string | null; openPalette: () => void; openSettings: () => void; openKeys: () => void }) {
  const save = useSave(), { Map } = scenes[save.settings.theme], box = useRef<HTMLDivElement>(null), g = useRef(false)
  const [surge, setSurge] = useState<RegionId | null>(null)
  useTitle('')
  useEffect(() => { const r = nextSurge(); if (!r) return; const a = setTimeout(() => { surgeShown(); setSurge(r); sound.play('power') }, 500), b = setTimeout(() => setSurge(null), 2800); return () => { clearTimeout(a); if (nextSurge()) clearTimeout(b) } }, [])
  const next = nextLesson(content, save), rusty = rustyLessons(content, save), watts = totalWatts(content, save), up = uptime(save.days)
  const at = next?.stage.region ?? allStages(content).filter(s => save.lessons[quest(s).id]).at(-1)?.region ?? 'home'
  const regions = useMemo<RegionView[]>(() => REGIONS.map(r => {
    const s = stageFor(content, r.id)
    if (!s) return { ...r, title: SOON[r.id] ?? '', power: 0, state: 'soon', rusty: false }
    const v = stageView(content, save, s)
    return { ...r, title: s.title, power: v.power, state: v.state, rusty: v.rusty }
  }), [save])
  const pick = (id: RegionId) => { const s = stageFor(content, id); if (s) go('stage/' + s.id); else sound.play('fail') }
  const cont = () => next && go('play/' + next.lesson.id)
  useKeys(e => {
    const d = DIRS[e.key], els = () => [...(box.current?.querySelectorAll<HTMLElement>('[data-region]') ?? [])]
    if (g.current) { g.current = false; const to = ({ s: 'skills', p: 'profile', r: 'repair', m: '' } as Record<string, string>)[e.key]; if (to !== undefined) { go(to); return } }
    if (d) { e.preventDefault(); moveFocus(d, els()); sound.play('move') }
    else if (e.key === 'g') g.current = true
    else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button,a')) cont()
  }, !stageId)
  const stage = stageId ? allStages(content).find(s => s.id === stageId) : null

  return (
    <main className="a-map">
      <section className="a-intro">
        <h1>Commandline gym</h1>
        <p>Wren kept this machine running, then vanished. Bring it back, one room at a time.</p>
      </section>
      <nav className="a-hud" aria-label="Game">
        <a href="#/profile" className="a-who"><strong>{save.name}@gym</strong><span>{rank(content, save)}</span></a>
        <a href="#/profile" className="a-stat" title="Watts restored"><Icon name="bolt" /><strong>{watts.now}</strong><span> / {watts.max} W</span></a>
        <a href="#/profile" className="a-stat" title="Days practised in a row"><Icon name="clock" /><strong>{up}</strong><span> {up === 1 ? 'day' : 'days'} up</span></a>
        <span className="a-tools">
          <IconButton label="Skills and keyboard" onClick={() => go('skills')}><Icon name="keyboard" /></IconButton>
          <IconButton label="Search (press / or :)" onClick={openPalette}><Icon name="search" /></IconButton>
          <IconButton label="Keyboard shortcuts (press ?)" onClick={openKeys}><Icon name="help" /></IconButton>
          <IconButton label="Settings" onClick={openSettings}><Icon name="settings" /></IconButton>
        </span>
      </nav>
      <div className="a-world" ref={box}><Map regions={regions} at={at} onPick={pick} surge={surge} /></div>
      <section className="a-next" aria-label="What to do next">
        {rusty.length > 0 && <a className="a-rusty" href="#/repair"><strong>{rusty.length} {rusty.length === 1 ? 'skill is' : 'skills are'} getting rusty.</strong> Do today's repair</a>}
        {next ? (
          <>
            <p className="a-where">{next.stage.title}, {next.lesson.kind === 'quest' ? 'the quest' : `lesson ${next.stage.lessons.indexOf(next.lesson) + 1} of ${next.stage.lessons.length - 1}`}</p>
            <h2>Next: {next.lesson.title}</h2><p>{next.lesson.summary}</p>
            <div className="a-row"><Button size="lg" onClick={cont}>{Object.keys(save.lessons).length ? 'Continue' : 'Start'}</Button><span className="a-hint">or press <Keycap k="<CR>" size="sm" /></span></div>
          </>
        ) : (
          <><h2>Every room we have built is lit</h2><p>More of the machine opens as new stages are written. Until then, go for three bulbs everywhere, or help write what comes next.</p>
            <div className="a-row"><Button size="lg" onClick={() => go('profile')}>See your medals</Button><a href="https://github.com/harishkrishnan24/commandline-gym" target="_blank" rel="noreferrer">Contribute</a></div></>
        )}
      </section>
      <Drawer open={!!stage} onOpenChange={o => { if (!o) go('') }} title={stage?.title ?? ''} description={stage?.summary}>
        {stage && <StageList id={stage.id} />}
      </Drawer>
    </main>
  )
}
function StageList({ id }: { id: string }) {
  const save = useSave(), stage = allStages(content).find(s => s.id === id)!, v = stageView(content, save, stage), box = useRef<HTMLDivElement>(null), q = quest(stage), rq = save.lessons[q.id]
  const locked = v.state === 'locked', missing = allStages(content).filter(s => stage.needs.includes(s.id) && !save.lessons[quest(s).id])
  return (
    <div className="a-stage" ref={box} onKeyDown={e => { const d = DIRS[e.key]; if (d === 'up' || d === 'down') { e.preventDefault(); moveFocus(d, [...box.current!.querySelectorAll<HTMLElement>('a.a-lesson')]) } }}>
      <p className="a-story">{stage.story.replaceAll('{user}', save.name)}</p>
      {locked && <p className="a-locked"><Icon name="lock" /> Opens after the quest in {missing.map(s => s.title).join(' and ')}.</p>}
      <ol>
        {stage.lessons.slice(0, -1).map((l, i) => {
          const r = save.lessons[l.id]
          const body = <><span className="a-n">{i + 1}</span><span className="a-l"><strong>{l.title}</strong><span>{l.summary}</span></span><span className="a-r">{isRusty(r) && <em>rusty</em>}<Bulbs n={r?.bulbs ?? 0} /></span></>
          return <li key={l.id}>{locked ? <div className="a-lesson" data-locked="">{body}</div> : <a className="a-lesson" href={'#/play/' + l.id}>{body}</a>}</li>
        })}
      </ol>
      <div className="a-quest" data-locked={locked || undefined}>
        <Medal n={rq?.bulbs ?? 0} size={58} />
        <div><h3>Quest: {q.title}</h3><p>{q.summary}</p>{rq && <p>Your best: {medalName(rq.bulbs)}, {rq.moves} keys</p>}
          {!locked && <a className="a-lesson a-go" href={'#/play/' + q.id}>{rq ? 'Play again' : v.done >= stage.lessons.length - 1 ? 'Start the quest' : 'Skip ahead: take the quest now'}</a>}</div>
      </div>
    </div>
  )
}
