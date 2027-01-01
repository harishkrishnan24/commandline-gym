import { useState } from 'react'
import content from 'virtual:content'
import { allLessons, allStages, BADGES, localDay, mastery, medalName, quest, rank, totalWatts, uptime } from '../game/progress.ts'
import type { Lesson } from '../game/types.ts'
import { Medal, mins } from './bits.tsx'
import { Icon } from './kit/Icon.tsx'
import { Replay } from './Replay.tsx'
import { Top } from './Top.tsx'
import { useSave } from './store.ts'
import { useTitle } from './hooks.ts'

const WEEKS = 20
export default function Profile() {
  const save = useSave(), w = totalWatts(content, save), lit = Object.values(save.lessons).reduce((n, r) => n + r.bulbs, 0), all = allLessons(content), [replay, setReplay] = useState<Lesson | null>(null)
  useTitle('Profile')
  const { stats } = save, clean = stats.keys ? Math.round((1 - Math.min(stats.slips, stats.keys) / stats.keys) * 100) : null
  const info: [string, string][] = [
    ['rank', rank(content, save)], ['uptime', `${uptime(save.days)} ${uptime(save.days) === 1 ? 'day' : 'days'}`], ['power', `${w.now} of ${w.max} W`], ['bulbs', `${lit} of ${all.length * 3}`],
    ['lessons', `${Object.keys(save.lessons).filter(id => all.some(l => l.id === id)).length} of ${all.length}`], ['skills', `${content.skills.filter(s => mastery(save.skills[s.id]) >= 0.6).length} strong of ${content.skills.length}`],
    ['keys pressed', stats.keys.toLocaleString()], ['commands run', stats.commands.toLocaleString()], ['clean keys', clean === null ? 'none yet' : `${clean}%`], ['time practised', mins(stats.ms)], ['daily repairs', String(save.repairs)],
  ]
  const days = new Set(save.days), today = new Date(); today.setHours(12, 0, 0, 0)
  const start = new Date(today); start.setDate(start.getDate() - ((today.getDay() + 6) % 7) - (WEEKS - 1) * 7)
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return { day: localDay(+d), future: d > today } })
  return (
    <main className="a-page">
      <Top title="Profile" />
      <section className="a-fetch" aria-label="Your stats">
        <svg viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="6" width="52" height="38" rx="8" className="case" /><rect x="11" y="11" width="42" height="28" rx="4" className="glass" /><path d="M18 19l8 6-8 6" className="p" /><rect x="30" y="29" width="13" height="4" rx="1" className="cur" /><path d="M25 44h14l4 12H21z" className="foot" /></svg>
        <div><h2>{save.name}<span>@gym</span></h2><dl>{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
      </section>
      <section><h2>Medals</h2><ul className="a-medals">{allStages(content).map(s => { const r = save.lessons[quest(s).id]; return (
        <li key={s.id}><Medal n={r?.bulbs ?? 0} size={74} /><strong>{quest(s).title}</strong><span>{r ? `${medalName(r.bulbs)}, ${r.moves} keys` : s.title}</span>{r?.replay && <button onClick={() => setReplay(quest(s))}>Watch replay</button>}</li>) })}</ul></section>
      <section><h2>Certificates</h2><ul className="a-certs">{content.tracks.filter(t => t.id !== 'joint').map(t => { const n = t.stages.filter(s => save.lessons[quest(s).id]).length, ok = n === t.stages.length; return (
        <li key={t.id} data-ok={ok || undefined}><strong>{t.title}</strong><span>{n} of {t.stages.length} stages repaired</span>{ok ? <a href={'#/certificate/' + t.id}>Print it</a> : <span>Beat every quest in the track to earn it</span>}</li>) })}</ul></section>
      <section><h2>Badges</h2><ul className="a-badges">{BADGES.map(b => <li key={b.id} data-on={save.badges[b.id] ? '' : undefined}><Icon name={save.badges[b.id] ? 'star' : 'lock'} size={26} /><strong>{b.name}</strong><span>{b.about}</span></li>)}</ul></section>
      <section><h2>Days practised</h2><div className="a-cal" role="img" aria-label={`${save.days.length} days practised in total, ${uptime(save.days)} in a row now`}>{cells.map(c => <i key={c.day} title={c.day} data-on={days.has(c.day) || undefined} data-future={c.future || undefined} />)}</div><p className="a-fine">The last {WEEKS} weeks, Monday at the top.</p></section>
      {replay && <Replay open onOpenChange={() => setReplay(null)} lesson={replay} yours={save.lessons[replay.id]?.replay ?? []} />}
    </main>
  )
}
