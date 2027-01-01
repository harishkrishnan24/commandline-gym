import type { Pos } from './buffer.ts'
import type { Reg } from './registers.ts'

/** Commands are generators: every `yield` asks the caller for the next key. */
export type Gen<T = void> = Generator<undefined, T, string>
export type VisMode = 'v' | 'V' | '^V'

/** A command that cannot be done. `why` is a plain sentence; `msg` is what Neovim prints, if anything. */
export class Fail extends Error {
  why: string
  msg: string
  constructor(why: string, msg = '') { super(why); this.why = why; this.msg = msg }
}
/** Anything real Neovim would not print starts with "gym: ", as in the shell. */
export const notYet = (what: string) => { const s = `${what} is not part of this simulated machine yet`; return new Fail(s, 'gym: ' + s) }

/** One Normal or Visual command while it is being typed and run. */
export interface Cmd {
  reg: string
  /** Count as typed, 0 when absent. `n` is the same with a minimum of 1. */
  count: number
  n: number
  /** Pending operator, '' when there is none. */
  op: string
  /** What the motion decided. */
  incl: boolean
  line: boolean
  /** Motion that always fills register 1, such as % or a search. */
  one: boolean
  noAdj: boolean
  /** Text objects also choose where the region starts. */
  start: Pos | null
  force: string
  vis: VisMode | ''
  /** False when the command has looked after the remembered column itself. */
  want: boolean
  /** Name of the motion that ran, for the 'move' event. */
  moved: string
  /** Character for r on a selection. */
  arg: string
}
/** What `.` repeats: keys without count and register, plus the size of the Visual area if there was one. */
export interface Dot { reg: string; count: number; keys: string[]; vis: { mode: VisMode; lines: number; cols: number } | null }

/** Text an operator works on, after Vim's adjustment rules. */
export interface Region {
  start: Pos
  end: Pos
  incl: boolean
  line: boolean
  /** Screen columns for blockwise; `eol` when $ was used. */
  block: { l: number; r: number; eol: boolean } | null
  vis: boolean
  force: boolean
  empty: boolean
  endAdj: boolean
  one: boolean
}
export interface Put { end?: boolean; line?: boolean; split?: boolean; fwd?: Pos; saved?: Reg }
export const MAX = Infinity
