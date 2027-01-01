import type { Pos } from './buffer.ts'
import type { Buf } from './buffer.ts'

/** A view on a buffer. There is one for now; splits would add more. */
export class Win {
  buf: Buf
  cur: Pos = { row: 0, col: 0 }
  /** Screen column j and k try to keep; Infinity after $. */
  want = 0
  top = 0
  /** First visible column. */
  left = 0
  /** Last visible line. */
  bot = 13
  height = 14
  width = 76
  /** Whole screen width, and the part taken by line numbers. */
  cols = 80
  gutter = 4
  alt: Buf | null = null
  jumps: { buf: Buf; pos: Pos }[] = []
  jumpAt = 0
  /** Position before the latest jump, for '' and ``. */
  pc: Pos | null = null
  prevPc: Pos | null = null
  constructor(buf: Buf) { this.buf = buf }
}
