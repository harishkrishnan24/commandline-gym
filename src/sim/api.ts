/** What the game needs from each simulated program. Implementations may expose more. */
import type { App, Emit, Tok } from './screen.ts'
import type { Fs } from './fs.ts'

export type VimMode = 'n' | 'i' | 'v' | 'V' | '^V' | 'R' | 'c'
export interface VimApi extends App {
  readonly mode: VimMode
  readonly lines: string[]
  readonly cursor: { row: number; col: number } // 0-based
  readonly path: string // absolute path of the open file, '' if none
  readonly modified: boolean
  /** Keys of the command being typed, e.g. 2, d; empty when idle. */
  readonly pending: Tok[]
  /** True when a command, search or insert is half done (so a step cannot finish yet). */
  readonly busy: boolean
}
export interface VimOptions { fs: Fs; cwd: string; path?: string; emit?: Emit; indent?: number }

export interface ShellApi extends App {
  readonly cwd: string
  /** The line being edited. */
  readonly input: string
  readonly inputCursor: number
  /** Last finished command line, its exit code and its stdout+stderr as plain text. */
  readonly last: { line: string; code: number; out: string } | null
  /** Program running in the foreground, if any. */
  readonly fg: App | null
}
/** A small scripted command used by quests. First matching case wins. */
export interface Program { about?: string; cases: { args?: string; file?: string; matches?: string; out: string; code?: number; writes?: Record<string, string> }[] }
export interface ShellOptions {
  fs: Fs; cwd?: string; emit?: Emit; programs?: Record<string, Program>
  openVim: (o: VimOptions) => VimApi
}
