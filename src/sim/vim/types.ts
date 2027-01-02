import type { Pos } from './buffer.ts'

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
  /** Remembered column before the command. */
  old: number
  /** Treat the text as if it had been selected. */
  sel?: boolean
  /** Character for r on a selection. */
  arg: string
  /** The command, or the motion of an operator, for deciding whether j and k remember a new column. */
  what: string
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
export interface Put { end?: boolean; line?: boolean; split?: boolean; fwd?: Pos; /** Height of the block that is being replaced. */ rows?: number }
/** A command that goes on and on. Neovim would wait for Ctrl-C, which a busy browser page cannot receive. */
export class TooLong extends Error {}
const MAXTEXT = 1e6
/** Refuse an edit that would add so much text that the page stops responding. */
export const checkSize = (chars: number) => { if (chars > MAXTEXT) throw new Fail('That would add far too much text', 'gym: that is too much text for this simulated machine') }
/** How many keys one typed key may play, through macros and counts. */
export const MAXKEYS = 50000
export const MAX = Infinity
