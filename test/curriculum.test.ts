import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { checkCurriculum } from '../src/game/curriculum.ts'

const root = join(import.meta.dirname, '..'), read = (t: string) => parse(readFileSync(join(root, `tracks/${t}/curriculum.yaml`), 'utf8'))
const small = (): any => ({
  references: [{ id: 'm', title: 'Manual', url: 'https://example.org', sections: { '1.1': 'Start', '1.10': 'End' }, terms: ['ls'] }],
  stages: [{ id: 'x/01', level: 'zero', title: 'A', quest: 'Q', topics: [{ name: 'one', refs: ['m:1.1'], terms: ['ls'], skills: ['a'] }] }, { id: 'x/02', level: 'hero', title: 'B', quest: 'Q', topics: [{ name: 'two', refs: ['m:1.10'] }] }],
  left_out: [] as any[],
})
const errors = (c: any, built = new Map<string, Set<string>>()) => checkCurriculum('x', c, built).errors.join('\n')

describe.each(['linux', 'neovim'])('%s', t => {
  it('covers its references from zero to hero', () => expect(checkCurriculum(t, read(t), new Map()).errors).toEqual([]))
  it('matches the roadmap', () => { const md = readFileSync(join(root, 'ROADMAP.md'), 'utf8'); for (const s of read(t).stages) expect(md).toContain(`${s.title} (quest: ${s.quest})`) })
})
describe('the coverage check', () => {
  it('accepts a complete curriculum', () => expect(errors(small())).toBe(''))
  it('notices a forgotten section, even when a longer number is covered', () => { const c = small(); c.stages[0].topics[0].refs = []; expect(errors(c)).toContain('nothing covers m:1.1 "Start"') })
  it('notices a forgotten command', () => { const c = small(); c.stages[0].topics[0].terms = []; expect(errors(c)).toContain('nothing covers "ls"') })
  it('needs a reason to leave something out', () => { const c = small(); c.stages[1].topics[0].refs = []; c.left_out = [{ refs: ['m:1.10'] }]; expect(errors(c)).toContain('needs a reason') })
  it('only lets levels go up', () => { const c = small(); c.stages.reverse(); expect(errors(c)).toContain('levels must go up') })
  it('checks that lessons teach what the plan promises', () => { expect(errors(small(), new Map([['x/01', new Set(['a'])]]))).toBe(''); expect(errors(small(), new Map([['x/01', new Set(['b'])]]))).toContain('needs skill "a"') })
})
