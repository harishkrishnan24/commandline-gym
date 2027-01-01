import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/game/load.ts'
import { allLessons } from '../src/game/progress.ts'
import { Session } from '../src/game/session.ts'
import { check } from '../src/game/goals.ts'
import { ROWS } from '../src/game/types.ts'
import { parseKeys } from '../src/sim/keys.ts'

const content = loadContent(join(import.meta.dirname, '..'))
// A short and a long name, because names appear in prompts, paths and files. A wide and a narrow screen, because lines wrap on phones.
const PLAYERS = [['neo', 76], ['midnight-pointer', 40]] as const

describe.each(allLessons(content).map(l => [l.id, l] as const))('%s', (_id, lesson) => {
  it.each(PLAYERS)('can be finished with its own solution, as %s on %i columns', (name, cols) => {
    const s = new Session(lesson, name, 'solo')
    s.machine.render(cols, ROWS)
    s.lesson.steps.forEach((step, i) => {
      const where = `step ${i + 1} (${step.keys})`
      expect(s.step, `${where} should be next`).toBe(i)
      expect(check(s.current!.goal, s.machine, false), `${where} is already solved before any key`).toBe(false)
      const keys = parseKeys(step.keys)
      keys.forEach((k, j) => {
        s.feed(k)
        s.machine.render(cols, ROWS)
        if (j < keys.length - 1) expect(s.step, `${where} finished early, after "${keys.slice(0, j + 1).join('')}"`).toBe(i)
      })
      expect(s.step, `${where} did not reach its goal.\nScreen:\n${s.machine.render(cols, ROWS).text()}`).toBe(i + 1)
    })
    expect(s.done).toBe(true)
    expect(s.bulbs).toBe(3)
  })
  it('works key by key in Guided mode', () => {
    const s = new Session(lesson, 'neo', 'guided')
    for (const step of s.lesson.steps) for (const k of parseKeys(step.keys)) expect(s.feed(k).t).not.toBe('refused')
    expect(s.done).toBe(true)
    expect(s.bulbs).toBe(1)
  })
  it('can restart at any step', () => {
    const s = new Session(lesson, 'neo', 'tips')
    for (let i = 0; i < lesson.steps.length; i++) { s.only(i); parseKeys(s.lesson.steps[i].keys).forEach(k => s.feed(k)); expect(s.done, `step ${i + 1} on its own`).toBe(true) }
  })
  if (lesson.steps.some(s => s.recall)) it('does not name the command it asks you to remember', () => {
    for (const s of lesson.steps) for (const id of s.recall ?? []) {
      const k = content.skills.find(x => x.id === id)!.keys
      expect(s.say.includes('`' + k + '`'), `"${s.say}" gives away ${k}`).toBe(false)
    }
  })
})
describe('text', () => {
  it('has no leftover placeholders or emoji', () => {
    for (const l of allLessons(content)) {
      const t = JSON.stringify(l)
      expect(t, l.id).not.toMatch(/TODO|FIXME|lorem ipsum|\{(?!user\})[a-z]+\}(?=[^"]*"say")/i)
      expect(t, l.id).not.toMatch(/\p{Extended_Pictographic}/u)
    }
  })
})
