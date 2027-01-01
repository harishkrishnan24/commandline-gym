import type { VisMode } from './types.ts'

export interface Reg { type: 'v' | 'V' | '^V'; text: string[]; width: number }
export const regText = (r: Reg) => r.text.join('\n') + (r.type === 'V' ? '\n' : '')
export const charReg = (s: string): Reg => (s.endsWith('\n') && s.length > 1 ? { type: 'V', text: s.slice(0, -1).split('\n'), width: 0 } : { type: 'v', text: s.split('\n'), width: 0 })
export const isReg = (k: string) => /^[a-zA-Z0-9"\-_+*./:%#]$/.test(k)
export const canWrite = (k: string) => k === '' || /^[a-zA-Z0-9"\-_+*]$/.test(k)

export class Registers {
  #m = new Map<string, Reg>()
  /** Register that "" points to. */
  last = '0'
  /** Read-only registers such as % and / are looked up here. */
  special: (k: string) => string | undefined
  constructor(special: (k: string) => string | undefined) { this.special = special }
  get(name: string): Reg | undefined {
    if (name === '' || name === '"') return this.#m.get(this.last)
    const s = this.special(name)
    if (s !== undefined) return s === '' ? undefined : { type: 'v', text: s.split('\n'), width: 0 }
    return this.#m.get(name.toLowerCase())
  }
  set(name: string, r: Reg, point = true) {
    if (name === '_') return
    const k = name === '*' ? '+' : name.toLowerCase(), old = this.#m.get(k)
    if (/[A-Z]/.test(name) && old) {
      const type: VisMode = r.type === 'V' ? 'V' : old.type
      const text = type === 'v' ? [...old.text.slice(0, -1), old.text.at(-1)! + r.text[0], ...r.text.slice(1)] : [...old.text, ...r.text]
      this.#m.set(k, { type, text, width: old.width })
    } else this.#m.set(k, r)
    if (point) this.last = k
  }
  /** A delete of a line or more pushes 1 to 2, 2 to 3 and so on. */
  shift(r: Reg, point: boolean) {
    for (let i = 9; i > 1; i--) { const p = this.#m.get(String(i - 1)); if (p) this.#m.set(String(i), p) }
    this.#m.set('1', r)
    if (point) this.last = '1'
  }
  names() { return [...this.#m.keys()] }
}
