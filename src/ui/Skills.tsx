import { useMemo, useState } from 'react'
import content from 'virtual:content'
import { allLessons, mastery } from '../game/progress.ts'
import { parseKeys } from '../sim/keys.ts'
import type { TokKind } from '../sim/screen.ts'
import { Keyboard } from './kit/Keyboard.tsx'
import { Keycap } from './kit/Keycap.tsx'
import { Top } from './Top.tsx'
import { useSave } from './store.ts'
import { useTitle } from './hooks.ts'

export default function Skills() {
  const save = useSave(), [keys, setKeys] = useState<string[]>([])
  useTitle('Skills')
  const skills = content.skills.map(s => ({ ...s, m: mastery(save.skills[s.id]), met: !!save.skills[s.id] }))
  const map = useMemo(() => {
    const out: Record<string, { value: number; role: TokKind; skills: string[]; n: number }> = {}
    for (const s of skills) {
      if (s.track !== 'neovim' && s.kind === 'shell') continue // commands are words; the keyboard shows keys
      for (const k of new Set(parseKeys(s.keys).slice(0, 2))) { const o = (out[k] ??= { value: 0, role: s.kind, skills: [], n: 0 }); o.value = (o.value * o.n + s.m) / ++o.n; o.skills.push(s.name) }
    }
    return out
  }, [save.skills])
  const shown = skills.filter(s => (s.track === 'neovim' || s.kind !== 'shell') && parseKeys(s.keys).slice(0, 2).some(k => keys.includes(k)))
  const strong = skills.filter(s => s.m >= 0.6).length
  return (
    <main className="a-page">
      <Top title="Your keyboard"><p>{strong} of {skills.length} skills strong</p></Top>
      <p className="a-lede">Keys glow as you use them well, and dim when you leave them alone. Choose a key to see what it does.</p>
      <Keyboard mastery={map} selected={keys[0]} onSelect={k => setKeys(k[0] === keys[0] ? [] : k)} />
      <div className="a-keyinfo" aria-live="polite">{keys.length > 0 && (shown.length ? <ul>{shown.map(s => <Card key={s.id} s={s} />)}</ul> : <p>No lesson has used this key yet.</p>)}</div>
      {content.tracks.filter(t => skills.some(s => s.track === t.id)).map(t => (
        <section key={t.id}><h2>{t.title}</h2><ul className="a-cards">{skills.filter(s => s.track === t.id).map(s => <Card key={s.id} s={s} />)}</ul></section>
      ))}
    </main>
  )
}
function Card({ s }: { s: (typeof content.skills)[number] & { m: number; met: boolean } }) {
  const l = allLessons(content).find(l => l.kind === 'lesson' && l.skills.includes(s.id)), word = s.kind === 'shell' || s.kind === 'ex'
  return (
    <li className="a-card" data-met={s.met || undefined}>
      <span className="a-card-keys">{word ? <code>{s.keys}</code> : parseKeys(s.keys).map((k, i) => <Keycap key={i} k={k} kind={s.met ? s.kind : undefined} size="sm" />)}</span>
      <strong>{s.name}</strong><p>{s.about}</p>
      <span className="a-meter" role="img" aria-label={s.met ? `Strength ${Math.round(s.m * 100)} percent` : 'Not met yet'}><i style={{ transform: `scaleX(${s.m})` }} /></span>
      {l && !s.met && <small>Taught in {l.title}</small>}
    </li>
  )
}
