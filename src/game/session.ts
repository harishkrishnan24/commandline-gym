/** One play-through of a lesson or quest: feeds keys, checks goals, guides, and records for replay. */
import { Machine } from '../sim/machine.ts'
import { keyLabel, parseKeys } from '../sim/keys.ts'
import type { Ev } from '../sim/screen.ts'
import { almost, check, type Unmet } from './goals.ts'
import type { Lesson, Step } from './types.ts'

export type Help = 'guided' | 'tips' | 'solo'
export interface Pressed { key: string; step: number; at: number }
export type Feedback = { t: 'ok' } | { t: 'refused'; want: string } | { t: 'step'; index: number; done: boolean } | { t: 'almost'; what: Exclude<Unmet, null> }

/** Put the learner's name into every string of a lesson. */
export function personalise<T>(v: T, user: string): T {
  if (typeof v === 'string') return v.replaceAll('{user}', user) as T
  if (Array.isArray(v)) return v.map(x => personalise(x, user)) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replaceAll('{user}', user), personalise(x, user)])) as T
  return v
}

export class Session {
  readonly lesson: Lesson
  readonly user: string
  machine!: Machine
  step = 0
  help: Help
  done = false
  /** Keys the learner pressed in the attempt that counts. */
  log: Pressed[] = []
  /** Steps solved with Guided mode or after seeing the answer. */
  aided = new Set<number>()
  onEvent: ((e: Ev) => void) | null = null
  #guide: string[] = []
  #gi = 0
  #ran = false
  #stepStart = 0
  #quiet = false
  #shown = false
  #single = false

  constructor(lesson: Lesson, user: string, help: Help = 'guided') {
    this.lesson = personalise(lesson, user); this.user = user; this.help = help
    this.#build(0)
  }
  get current(): Step | null { return this.lesson.steps[this.step] ?? null }
  get par() { return this.lesson.steps.reduce((n, s) => n + parseKeys(s.keys).length, 0) }
  get moves() { return this.log.length }
  /** Next key in Guided mode. */
  get next(): string | null { return this.help === 'guided' && !this.done && !this.recalling ? this.#guide[this.#gi] ?? null : null }
  /** A recall step in Guided mode: the key stays hidden until the learner slips or asks, so memory gets the first try. */
  get recalling() { return this.help === 'guided' && !this.#shown && !!this.current?.recall?.length }
  show() { this.#shown = true }
  get solution(): string[] { return this.#guide }
  /** How many of the solution's keys are in, in Guided mode. */
  get progress() { return this.#gi }

  /** Rebuild the machine as it stands at the start of a step, by playing the model solution up to there. */
  #build(step: number) {
    const l = this.lesson
    this.#quiet = true
    this.machine = new Machine({
      user: this.user, files: l.files, programs: l.programs, start: l.start,
      emit: e => { if (e.t === 'run') this.#ran = true; if (!this.#quiet) this.onEvent?.(e) },
    })
    for (let i = 0; i < step; i++) this.machine.type(l.steps[i].keys)
    this.#quiet = false
    this.step = step; this.done = false
    this.#begin()
  }
  #begin() { this.#guide = parseKeys(this.current?.keys ?? ''); this.#gi = 0; this.#ran = false; this.#shown = false; this.#stepStart = this.log.length }
  /** Start this step again from a clean state. */
  resetStep() { this.log.length = this.#stepStart; this.#build(this.step) }
  /** Go back to the start of a step after showing its answer. */
  rewind(step: number) { this.log = this.log.filter(k => k.step < step); this.#build(step) }
  restart() { this.log = []; this.aided.clear(); this.#stepStart = 0; this.#build(0) }
  setHelp(h: Help) {
    if (h === this.help) return
    this.help = h
    // Guided follows the model solution key by key, so it has to start from a known place.
    if (h === 'guided' && !this.done) this.resetStep()
  }
  /** Play only this step, as daily repairs do. */
  only(step: number) {
    this.#single = true; this.log = []; this.#build(step)
    // Earlier commands left on screen would give the answer away.
    if (this.machine.front === 'shell') this.machine.feed('<C-l>')
  }
  /** The learner looked at the answer. */
  reveal() { this.aided.add(this.step) }

  feed(key: string, now = Date.now()): Feedback {
    if (this.done) return { t: 'ok' }
    if (this.help === 'guided') {
      const want = this.#guide[this.#gi]
      if (want !== undefined && key !== want) { this.#shown = true; return { t: 'refused', want } }
      this.#gi++
      this.aided.add(this.step)
    }
    this.log.push({ key, step: this.step, at: now })
    this.machine.feed(key)
    return this.#judge()
  }
  #judge(): Feedback {
    const s = this.current!
    if (check(s.goal, this.machine, this.#ran)) {
      const index = this.step++
      this.done = this.#single || this.step >= this.lesson.steps.length
      this.#begin()
      return { t: 'step', index, done: this.done }
    }
    const a = almost(s.goal, this.machine)
    return a ? { t: 'almost', what: a } : { t: 'ok' }
  }
  /** Bulbs earned: finished, finished unaided, and within the model solution's key count. */
  get bulbs(): 1 | 2 | 3 { return this.aided.size ? 1 : this.moves <= this.par ? 3 : 2 }
}

/** Keys grouped per step, for comparing your solution with the short one. */
export function compare(lesson: Lesson, log: Pressed[]) {
  return lesson.steps.map((s, i) => ({ say: s.say, yours: log.filter(k => k.step === i).map(k => k.key), short: parseKeys(s.keys) }))
}
export const keysText = (keys: string[]) => keys.map(keyLabel).join(' ')
