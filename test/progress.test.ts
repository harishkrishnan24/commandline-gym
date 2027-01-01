import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/game/load.ts'
import { allStages, cleanName, coolName, DAY, finish, finishRepair, fresh, isRusty, mastery, nextLesson, quest, rank, rustyLessons, sanitise, stageView, totalWatts, uptime } from '../src/game/progress.ts'

const c = loadContent(join(import.meta.dirname, '..')), stages = allStages(c), first = stages[0].lessons[0], now = new Date(2027, 0, 15, 12).getTime()
const win = (save = fresh(), lesson = first, bulbs: 1 | 2 | 3 = 2, at = now) => finish(c, save, lesson, { bulbs, moves: 10, ms: 1000, log: [] }, at)

describe('names', () => {
  it('turns anything into a valid Linux user name', () => {
    expect(cleanName('  Dark Pointer! ')).toBe('dark-pointer'); expect(cleanName('42neo')).toBe('neo'); expect(cleanName('../root')).toBe('root'); expect(cleanName('日本')).toBe(''); expect(cleanName('a'.repeat(40))).toHaveLength(16)
    for (let i = 0; i < 200; i++) expect(coolName()).toMatch(/^[a-z_][a-z0-9_-]{2,15}$/)
  })
})
describe('saved progress', () => {
  it('survives garbage and keeps what is valid', () => {
    for (const x of [null, 1, 'x', [], { lessons: [] }, { v: 1, settings: { theme: 'evil' }, days: [1, '2027-01-01', '2027-01-01'] }]) { const s = sanitise(x); expect(s.settings.theme).toBe('night'); expect(s.days.length).toBeLessThan(2) }
    const s = sanitise({ name: '<b>Neo', lessons: { 'linux/01-home/01-x': { bulbs: 9, moves: -4 }, '__proto__': {}, bad: {} }, settings: { volume: 7 } })
    expect(s.name).toBe('bneo'); expect(s.lessons['linux/01-home/01-x'].bulbs).toBe(3); expect(Object.keys(s.lessons)).toHaveLength(1); expect(s.settings.volume).toBe(1)
  })
  it('round-trips', () => { const s = win().save; expect(sanitise(JSON.parse(JSON.stringify(s)))).toEqual(s) })
})
describe('progression', () => {
  it('opens stages in order, and lets a quest skip ahead', () => {
    const s = stages.find(x => x.needs.length)!, need = stages.find(x => x.id === s.needs[0])!
    expect(stageView(c, fresh(), s).state).toBe('locked')
    let save = fresh(); for (const n of s.needs) save = win(save, quest(stages.find(x => x.id === n)!)).save
    expect(stageView(c, save, need).state).toBe('repaired'); expect(stageView(c, save, s).state).toBe('open')
  })
  it('gives watts only for new bulbs, and never takes any away', () => {
    const a = win(); expect(a.watts).toBe(20); const b = win(a.save, first, 1); expect(b.watts).toBe(0); expect(b.save.lessons[first.id].bulbs).toBe(2); expect(win(b.save, first, 3).watts).toBe(10)
  })
  it('raises rank per quest and can reach full power', () => {
    expect(rank(c, fresh())).toBe('guest'); expect(win(fresh(), quest(stages[0])).rankUp).toBe('user')
    let save = fresh(); for (const s of stages) for (const l of s.lessons) save = win(save, l, 3).save
    const w = totalWatts(c, save); expect(w.now).toBe(w.max); expect(nextLesson(c, save)).toBeNull(); expect(save.badges.bright).toBeDefined()
  })
  it('suggests the next lesson on the track being played', () => { expect(nextLesson(c, win().save)?.lesson.id).toBe(stages[0].lessons[1].id) })
})
describe('memory', () => {
  it('goes rusty after its gap, and waits longer after a good repair', () => {
    const { save } = win(); expect(isRusty(save.lessons[first.id], now + DAY)).toBe(false); const later = now + 3 * DAY
    expect(rustyLessons(c, save, later).map(l => l.id)).toEqual([first.id])
    const good = finishRepair(c, save, [first], { [first.id]: true }, later).save.lessons[first.id].gap, bad = finishRepair(c, save, [first], { [first.id]: false }, later).save.lessons[first.id].gap
    expect(good).toBeGreaterThan(save.lessons[first.id].gap); expect(bad).toBe(1)
  })
  it('measures mastery between 0 and 1, growing with practice and fading with time', () => {
    expect(mastery(undefined)).toBe(0); const p = { seen: 6, ok: 6, last: now }; expect(mastery(p, now)).toBeCloseTo(0.75); expect(mastery(p, now + 60 * DAY)).toBeLessThan(mastery(p, now)); expect(mastery(p, now + 9999 * DAY)).toBeGreaterThan(0)
  })
  it('counts uptime across today, yesterday and month ends', () => {
    expect(uptime(['2027-01-13', '2027-01-14'], now)).toBe(2); expect(uptime(['2027-01-12', '2027-01-13'], now)).toBe(0); expect(uptime(['2026-12-31', '2027-01-01'], new Date(2027, 0, 1, 1).getTime())).toBe(2)
  })
})
