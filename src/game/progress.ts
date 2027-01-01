/** Everything the game remembers. One versioned key in localStorage, validated on load. */
import type { Content, Lesson, RegionId, Stage } from './types.ts'
import type { Pressed } from './session.ts'

export const THEMES = ['night', 'pixel', 'blueprint'] as const
export type Theme = (typeof THEMES)[number]
export interface Record_ { bulbs: 1 | 2 | 3; moves: number; ms: number; plays: number; last: number; /** days until it goes rusty */ gap: number; replay?: [string, number][] }
export interface Practice { seen: number; ok: number; last: number }
export interface Save {
  v: 1
  name: string
  lessons: Record<string, Record_>
  skills: Record<string, Practice>
  days: string[] // local dates, oldest first
  badges: Record<string, number>
  repairs: number
  stats: { keys: number; ms: number; commands: number; slips: number }
  settings: { theme: Theme; sound: boolean; volume: number; motion: 'auto' | 'off'; help: 'guided' | 'tips' | 'solo' }
}
export const KEY = 'commandline-gym'
export const DAY = 86_400_000
export const fresh = (): Save => ({ v: 1, name: '', lessons: {}, skills: {}, days: [], badges: {}, repairs: 0, stats: { keys: 0, ms: 0, commands: 0, slips: 0 }, settings: { theme: 'night', sound: true, volume: 0.6, motion: 'auto', help: 'guided' } })

const num = (x: unknown, d: number, lo = 0, hi = Number.MAX_SAFE_INTEGER) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d)
const obj = (x: unknown): Record<string, any> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, any>) : {})
/** Accepts anything (old saves, edited files, garbage) and returns a valid save, keeping what it can. */
export function sanitise(raw: unknown): Save {
  const r = obj(raw), s = fresh(), set = obj(r.settings)
  s.name = cleanName(typeof r.name === 'string' ? r.name : '')
  for (const [id, l] of Object.entries(obj(r.lessons))) {
    const o = obj(l)
    if (!/^[\w-]+(\/[\w-]+){2}$/.test(id)) continue
    const replay = Array.isArray(o.replay) ? o.replay.filter((k: unknown): k is [string, number] => Array.isArray(k) && typeof k[0] === 'string' && typeof k[1] === 'number').slice(0, 2000) : undefined
    s.lessons[id] = { bulbs: num(o.bulbs, 1, 1, 3) as 1 | 2 | 3, moves: num(o.moves, 0), ms: num(o.ms, 0), plays: num(o.plays, 1), last: num(o.last, 0), gap: num(o.gap, 1, 1, 365), ...(replay && { replay }) }
  }
  for (const [id, p] of Object.entries(obj(r.skills))) { const o = obj(p); s.skills[id] = { seen: num(o.seen, 0), ok: num(o.ok, 0), last: num(o.last, 0) } }
  s.days = Array.isArray(r.days) ? [...new Set(r.days.filter((d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)))].sort().slice(-400) : []
  for (const [id, at] of Object.entries(obj(r.badges))) s.badges[id] = num(at, 0)
  s.repairs = num(r.repairs, 0)
  const st = obj(r.stats)
  s.stats = { keys: num(st.keys, 0), ms: num(st.ms, 0), commands: num(st.commands, 0), slips: num(st.slips, 0) }
  s.settings = {
    theme: THEMES.includes(set.theme) ? set.theme : 'night', sound: set.sound !== false, volume: num(set.volume, 0.6, 0, 1),
    motion: set.motion === 'off' ? 'off' : 'auto', help: ['guided', 'tips', 'solo'].includes(set.help) ? set.help : 'guided',
  }
  return s
}

/** Linux user name rules, so the name also works as a home folder. */
export const cleanName = (s: string) => s.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').replace(/^[^a-z_]+/, '').slice(0, 16)
const A = ['null', 'dark', 'ghost', 'neon', 'quiet', 'turbo', 'lunar', 'rogue', 'velvet', 'static', 'cosmic', 'iron', 'hyper', 'silent', 'midnight']
const B = ['pointer', 'kernel', 'cursor', 'daemon', 'byte', 'socket', 'falcon', 'packet', 'vector', 'otter', 'signal', 'raven', 'lambda', 'badger', 'pixel']
export const coolName = (rnd = Math.random) => cleanName(`${A[(rnd() * A.length) | 0]}-${B[(rnd() * B.length) | 0]}`)

export const localDay = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Days in a row, counting today or yesterday as still running. */
export function uptime(days: string[], now = Date.now()): number {
  const has = new Set(days), d = new Date(now)
  d.setHours(12, 0, 0, 0)
  if (!has.has(localDay(+d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (has.has(localDay(+d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export const WATTS = { lesson: 10, quest: 40 }
export const wattsFor = (l: Lesson, bulbs: number) => (l.kind === 'quest' ? WATTS.quest : WATTS.lesson) * bulbs
export const isRusty = (r: Record_ | undefined, now = Date.now()) => !!r && now - r.last > r.gap * DAY

export interface StageView { stage: Stage; state: 'locked' | 'open' | 'repaired'; power: number; rusty: boolean; done: number; bulbs: number }
export const medalName = (n: number) => ['', 'bronze', 'silver', 'gold'][n] ?? ''
export const quest = (s: Stage) => s.lessons[s.lessons.length - 1]
export function stageView(c: Content, save: Save, stage: Stage, now = Date.now()): StageView {
  const beaten = (id: string) => { const s = allStages(c).find(x => x.id === id); return !!s && !!save.lessons[quest(s).id] }
  const recs = stage.lessons.map(l => save.lessons[l.id])
  const done = recs.filter(Boolean).length, repaired = !!recs.at(-1)
  return {
    stage, done, bulbs: recs.reduce((n, r) => n + (r?.bulbs ?? 0), 0),
    state: repaired ? 'repaired' : stage.needs.every(beaten) ? 'open' : 'locked',
    power: repaired ? 1 : (done / stage.lessons.length) * 0.85,
    rusty: recs.some(r => isRusty(r, now)),
  }
}
export const allStages = (c: Content) => c.tracks.flatMap(t => t.stages)
export const allLessons = (c: Content) => allStages(c).flatMap(s => s.lessons)
export const stageFor = (c: Content, region: RegionId) => allStages(c).find(s => s.region === region) ?? null
export function totalWatts(c: Content, save: Save) {
  const all = allLessons(c)
  return { now: all.reduce((n, l) => n + (save.lessons[l.id] ? wattsFor(l, save.lessons[l.id].bulbs) : 0), 0), max: all.reduce((n, l) => n + wattsFor(l, 3), 0) }
}
const RANKS = ['guest', 'user', 'operator', 'engineer', 'admin', 'root']
/** One rank per quest beaten. */
export const rank = (c: Content, save: Save) => RANKS[Math.min(RANKS.length - 1, allStages(c).filter(s => save.lessons[quest(s).id]).length)]

/** What to do next: the first unfinished lesson in an open stage, staying on the track last played. */
export function nextLesson(c: Content, save: Save): { stage: Stage; lesson: Lesson } | null {
  const last = Object.entries(save.lessons).sort((a, b) => b[1].last - a[1].last)[0]?.[0].split('/')[0]
  const open = allStages(c).filter(s => stageView(c, save, s).state === 'open').sort((a, b) => Number(b.track === last) - Number(a.track === last))
  for (const stage of open) { const lesson = stage.lessons.find(l => !save.lessons[l.id]); if (lesson) return { stage, lesson } }
  return null
}
/** Lessons whose commands are due for practice, rustiest first. */
export const rustyLessons = (c: Content, save: Save, now = Date.now()) =>
  allLessons(c).filter(l => l.kind === 'lesson' && isRusty(save.lessons[l.id], now))
    .sort((a, b) => (now - save.lessons[b.id].last) / save.lessons[b.id].gap - (now - save.lessons[a.id].last) / save.lessons[a.id].gap)
/** 0..1: grows with correct practice, fades when left alone. */
export function mastery(p: Practice | undefined, now = Date.now()): number {
  if (!p?.seen) return 0
  const days = Math.max(0, (now - p.last) / DAY)
  return Math.min(1, p.ok / 8) * (p.ok / p.seen) * Math.max(0.35, Math.exp(-days / (4 + p.ok * 3)))
}

export interface Badge { id: string; name: string; about: string; test: (x: { c: Content; save: Save; now: number }) => boolean }
const beat = (region: RegionId) => ({ c, save }: { c: Content; save: Save }) => { const s = stageFor(c, region); return !!s && !!save.lessons[quest(s).id] }
export const BADGES: Badge[] = [
  { id: 'first-light', name: 'First light', about: 'Finish your first lesson.', test: ({ save }) => Object.keys(save.lessons).length > 0 },
  { id: 'found-home', name: 'Home again', about: 'Repair /home.', test: beat('home') },
  { id: 'sorted', name: 'Everything in its place', about: 'Repair /tmp.', test: beat('tmp') },
  { id: 'exit-vim', name: 'Can exit Vim', about: 'Repair ~/.config/nvim. You got out, which is more than most.', test: beat('nvim') },
  { id: 'wings', name: 'No more arrow keys', about: 'Repair ~/motions.', test: beat('motions') },
  { id: 'backup', name: 'It runs every night', about: 'Get the silent backup running.', test: beat('log') },
  { id: 'solo', name: 'Solo', about: 'Beat a quest without any help.', test: ({ c, save }) => allLessons(c).some(l => l.kind === 'quest' && (save.lessons[l.id]?.bulbs ?? 0) >= 2) },
  { id: 'bright', name: 'Full brightness', about: 'Earn all three bulbs on every lesson in a room.', test: ({ c, save }) => allStages(c).some(s => s.lessons.every(l => save.lessons[l.id]?.bulbs === 3)) },
  { id: 'uptime-3', name: 'Three days up', about: 'Practise three days in a row.', test: ({ save, now }) => uptime(save.days, now) >= 3 },
  { id: 'uptime-7', name: 'A week without a reboot', about: 'Practise seven days in a row.', test: ({ save, now }) => uptime(save.days, now) >= 7 },
  { id: 'rust-5', name: 'Rust remover', about: 'Finish five daily repairs.', test: ({ save }) => save.repairs >= 5 },
  { id: 'improved', name: 'Shorter', about: 'Raise a finished lesson to three bulbs by playing it again.', test: ({ save }) => Object.values(save.lessons).some(r => r.plays > 1 && r.bulbs === 3) },
]

export interface Outcome { save: Save; watts: number; newBulbs: number; badges: Badge[]; repaired: boolean; rankUp: string | null }
/** Record a finished lesson or quest. Pure, so it is easy to test. */
export function finish(c: Content, save: Save, lesson: Lesson, r: { bulbs: 1 | 2 | 3; moves: number; ms: number; log: Pressed[] }, now = Date.now()): Outcome {
  const old = save.lessons[lesson.id], before = rank(c, save)
  const bulbs = Math.max(old?.bulbs ?? 0, r.bulbs) as 1 | 2 | 3
  const better = !old || r.bulbs > old.bulbs || (r.bulbs === old.bulbs && r.moves < old.moves)
  const next: Save = { ...save, lessons: { ...save.lessons }, days: save.days.includes(localDay(now)) ? save.days : [...save.days, localDay(now)].sort() }
  next.lessons[lesson.id] = {
    bulbs, moves: better ? r.moves : old.moves, ms: better ? r.ms : old.ms, plays: (old?.plays ?? 0) + 1, last: now,
    // Waiting longer after each successful review is what makes it stick.
    gap: !old ? (r.bulbs > 1 ? 2 : 1) : isRusty(old, now) ? Math.min(120, Math.ceil(old.gap * 2.2)) : old.gap,
    replay: better ? r.log.map(k => [k.key, k.step]) : old.replay,
  }
  next.skills = practise(save.skills, lesson.skills, r.bulbs > 1, now)
  return wrap(c, save, next, before, now, { watts: wattsFor(lesson, bulbs) - (old ? wattsFor(lesson, old.bulbs) : 0), newBulbs: bulbs - (old?.bulbs ?? 0), repaired: lesson.kind === 'quest' && !old })
}
export function practise(skills: Save['skills'], ids: string[], ok: boolean, now = Date.now()) {
  const out = { ...skills }
  for (const id of ids) { const p = out[id] ?? { seen: 0, ok: 0, last: 0 }; out[id] = { seen: p.seen + 1, ok: p.ok + (ok ? 1 : 0.5), last: now } }
  return out
}
/** A daily repair: one step from each rusty lesson. */
export function finishRepair(c: Content, save: Save, lessons: Lesson[], ok: Record<string, boolean>, now = Date.now()): Outcome {
  const next: Save = { ...save, lessons: { ...save.lessons }, repairs: save.repairs + 1, days: save.days.includes(localDay(now)) ? save.days : [...save.days, localDay(now)].sort() }
  for (const l of lessons) {
    const r = save.lessons[l.id]
    if (r) next.lessons[l.id] = { ...r, last: now, gap: ok[l.id] ? Math.min(120, Math.ceil(r.gap * 2.2)) : 1 }
    next.skills = practise(next.skills, l.skills, !!ok[l.id], now)
  }
  return wrap(c, save, next, rank(c, save), now, { watts: 0, newBulbs: 0, repaired: false })
}
function wrap(c: Content, _old: Save, next: Save, before: string, now: number, o: { watts: number; newBulbs: number; repaired: boolean }): Outcome {
  const badges = BADGES.filter(b => !next.badges[b.id] && b.test({ c, save: next, now }))
  if (badges.length) next.badges = { ...next.badges, ...Object.fromEntries(badges.map(b => [b.id, now])) }
  const after = rank(c, next)
  return { save: next, ...o, badges, rankUp: after !== before ? after : null }
}
