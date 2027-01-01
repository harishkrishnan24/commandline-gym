/** Turns tracks/**.yaml into validated Content. Runs at build time (vite plugin) and in tests, never in the browser. */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import type { Content, Goal, Lesson, Photo, Skill, Stage, Track } from './types.ts'
import { REGIONS } from './types.ts'

const GOALS = new Set(['cursor', 'text', 'buffer', 'mode', 'app', 'open', 'cwd', 'ran', 'code', 'out', 'files'])
const LESSON = new Set(['kind', 'title', 'summary', 'skills', 'start', 'files', 'programs', 'teach', 'steps', 'more'])
const STEP = new Set(['say', 'keys', 'hint', 'why', 'recall', 'goal'])
export const TRACK_ORDER = ['linux', 'neovim', 'joint']

export function loadContent(root: string): Content {
  const errors: string[] = []
  const dir = join(root, 'tracks')
  const yaml = (p: string): any => {
    try { return parse(readFileSync(p, 'utf8')) ?? {} } catch (e) { errors.push(`${p}: ${(e as Error).message}`); return {} }
  }
  const need = (o: any, keys: string[], where: string) => { for (const k of keys) if (o[k] === undefined || o[k] === '') errors.push(`${where}: missing "${k}"`) }
  const extra = (o: any, ok: Set<string>, where: string) => { for (const k of Object.keys(o ?? {})) if (!ok.has(k)) errors.push(`${where}: unknown field "${k}"`) }
  const regex = (s: unknown, where: string) => { if (typeof s === 'string') try { new RegExp(s, 'm') } catch { errors.push(`${where}: invalid pattern ${s}`) } }

  const photoFile = join(root, 'public/photos/photos.yaml')
  const photos: Photo[] = existsSync(photoFile) ? yaml(photoFile) : []
  const tracks: Track[] = [], skills: Skill[] = []
  const names = readdirSync(dir).filter(d => existsSync(join(dir, d, 'track.yaml')))
    .sort((a, b) => (TRACK_ORDER.indexOf(a) + 99) % 99 - (TRACK_ORDER.indexOf(b) + 99) % 99)
  for (const id of names) {
    const t = yaml(join(dir, id, 'track.yaml'))
    need(t, ['title', 'summary'], id)
    const sk = existsSync(join(dir, id, 'skills.yaml')) ? yaml(join(dir, id, 'skills.yaml')) : []
    for (const s of Array.isArray(sk) ? sk : []) {
      need(s, ['id', 'keys', 'kind', 'name', 'about'], `${id}/skills.yaml ${s.id}`)
      if (skills.some(x => x.id === s.id)) errors.push(`skill "${s.id}" is defined twice`)
      skills.push({ ...s, keys: String(s.keys), id: String(s.id), track: id })
    }
    tracks.push({ id, title: t.title, summary: t.summary, stages: [] })
  }
  for (const t of tracks) {
    for (const sd of readdirSync(join(dir, t.id), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
      const sid = `${t.id}/${sd}`, s = yaml(join(dir, sid, 'stage.yaml'))
      need(s, ['region', 'title', 'summary', 'story'], sid)
      if (!REGIONS.some(r => r.id === s.region)) errors.push(`${sid}: unknown region "${s.region}"`)
      const stage: Stage = { id: sid, track: t.id, region: s.region, title: s.title, summary: s.summary, story: s.story, needs: s.needs ?? [], lessons: [] }
      for (const f of readdirSync(join(dir, sid)).filter(f => /^\d+.*\.yaml$/.test(f)).sort()) {
        const lid = `${sid}/${f.replace(/\.yaml$/, '')}`, l = yaml(join(dir, sid, f))
        need(l, ['kind', 'title', 'summary', 'skills', 'start', 'teach', 'steps'], lid); extra(l, LESSON, lid)
        for (const k of l.skills ?? []) if (!skills.some(x => x.id === k)) errors.push(`${lid}: unknown skill "${k}"`)
        ;(l.steps ?? []).forEach((st: any, i: number) => {
          const w = `${lid} step ${i + 1}`
          need(st, ['say', 'keys', 'hint', 'goal'], w); extra(st, STEP, w); extra(st.goal, GOALS, w + ' goal')
          const g = (st.goal ?? {}) as Goal
          if (!Object.keys(g).length) errors.push(`${w}: empty goal`)
          for (const r of ['ran', 'out', 'buffer'] as const) regex(g[r], w)
          st.keys = String(st.keys)
          for (const k of st.recall ?? []) if (!skills.some(x => x.id === k)) errors.push(`${w}: unknown recall skill "${k}"`)
        })
        for (const m of l.more ?? []) {
          need(m, ['kind', 'title', 'body'], `${lid} more`)
          if (!['theory', 'history', 'expert', 'pitfall'].includes(m.kind)) errors.push(`${lid}: unknown note kind "${m.kind}"`)
          if (m.kind === 'history' && !m.sources?.length) errors.push(`${lid}: history note "${m.title}" needs sources`)
          for (const x of m.sources ?? []) if (!x.title || !/^https:\/\//.test(x.url ?? '')) errors.push(`${lid}: source in "${m.title}" needs a title and an https url`)
          if (m.photo && !photos.some(p => p.id === m.photo)) errors.push(`${lid}: unknown photo "${m.photo}"`)
        }
        stage.lessons.push({ id: lid, kind: l.kind, title: l.title, summary: l.summary, skills: (l.skills ?? []).map(String), start: l.start, files: l.files ?? {}, programs: l.programs, teach: l.teach, steps: l.steps ?? [], more: l.more ?? [] } satisfies Lesson)
      }
      if (stage.lessons.filter(l => l.kind === 'quest').length !== 1 || stage.lessons.at(-1)?.kind !== 'quest') errors.push(`${sid}: needs exactly one quest, as its last file`)
      t.stages.push(stage)
    }
  }
  // Learning by recall: later material must bring back earlier commands.
  for (const t of tracks) for (const s of t.stages) s.lessons.forEach((l, i) => {
    if (l.kind === 'lesson' && i >= 2 && !l.steps.some(x => x.recall?.length)) errors.push(`${l.id}: needs a recall step that brings back an earlier skill`)
    if (l.kind === 'quest' && s.needs.length) {
      const before = new Set(tracks.flatMap(x => x.stages).filter(x => s.needs.includes(x.id)).flatMap(x => x.lessons.flatMap(y => y.skills)))
      if (l.skills.filter(k => before.has(k)).length < 3) errors.push(`${l.id}: must practise at least three skills from earlier stages`)
    }
  })
  const all = new Set(tracks.flatMap(t => t.stages.map(s => s.id)))
  for (const t of tracks) for (const s of t.stages) for (const n of s.needs) if (!all.has(n)) errors.push(`${s.id}: needs unknown stage "${n}"`)
  for (const s of skills) if (!tracks.some(t => t.stages.some(g => g.lessons.some(l => l.skills.includes(s.id))))) errors.push(`skill "${s.id}" is never used in a lesson`)
  if (errors.length) throw new Error(`Lesson content has ${errors.length} problem(s):\n  ` + errors.join('\n  '))
  return { tracks, skills, photos }
}
