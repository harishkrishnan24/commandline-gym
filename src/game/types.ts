/** The lesson format. docs/LESSONS.md explains it for contributors; game/load.ts validates it. */
import type { Program, VimMode } from '../sim/api.ts'
import type { TokKind } from '../sim/screen.ts'

export type RegionId = 'home' | 'tmp' | 'nvim' | 'motions' | 'log' | 'etc' | 'proc' | 'bin' | 'root'
export const REGIONS: { id: RegionId; path: string }[] = [
  { id: 'home', path: '/home' }, { id: 'tmp', path: '/tmp' }, { id: 'nvim', path: '~/.config/nvim' }, { id: 'motions', path: '~/motions' },
  { id: 'log', path: '/var/log' }, { id: 'etc', path: '/etc' }, { id: 'proc', path: '/proc' }, { id: 'bin', path: '/usr/bin' }, { id: 'root', path: '/root' },
]

/** Every condition listed must hold at once. */
/** Every screen is this tall. Scrolling commands such as Ctrl-D depend on it, so lessons rely on it: 14 lines of text, a status line and a command line. */
export const ROWS = 16

export interface Goal {
  /** Neovim: cursor position in Normal mode. "sche|dule" = on the d of the only "schedule"; or [line, column], 1-based. */
  cursor?: string | [number, number]
  /** Neovim: whole buffer equals this, in Normal mode. */
  text?: string
  /** Neovim: regex the buffer must match (multiline), in Normal mode. */
  buffer?: string
  mode?: VimMode
  app?: 'shell' | 'nvim' | 'pager'
  /** Neovim: regex for what it says on the bottom line, such as E37. */
  message?: string
  /** Neovim: path of the open file. */
  open?: string
  cwd?: string
  /** Shell: regex the last command line must match. It must also have exited 0, unless `code` says otherwise. */
  ran?: string
  code?: number
  /** Shell: regex the last command's output must match. */
  out?: string
  /** Files: exact text, true = exists, false = gone, { matches } = regex. Folder paths end in "/". */
  files?: Record<string, string | boolean | { matches: string }>
}
export interface Step {
  /** The task. Markdown. For quests: describe the outcome, never the command. */
  say: string
  /** One good solution in Vim key notation: "pwd<CR>", "3w", "ihello<Esc>". */
  keys: string
  /** First tip. Nudges without giving the answer. */
  hint: string
  /** Shown once solved: the insight worth keeping. Markdown. */
  why?: string
  /** Earlier skills this step brings back from memory. `say` must not name the command; Guided mode hides the key at first. */
  recall?: string[]
  goal: Goal
}
export interface More { kind: 'theory' | 'history' | 'expert' | 'pitfall'; title: string; body: string; photo?: string; /** where the claims can be checked; required for history */ sources?: { title: string; url: string }[] }
export interface Lesson {
  id: string // "linux/01-home/02-look-around", from the file path
  kind: 'lesson' | 'quest'
  title: string
  summary: string
  /** Skill ids from the track's skills.yaml. Lessons teach them, quests practise them. */
  skills: string[]
  start: { app: 'shell' | 'nvim'; cwd?: string; open?: string; cursor?: [number, number] }
  files: Record<string, string | null>
  programs?: Record<string, Program>
  /** Short lesson shown beside the terminal. Markdown, about 60 to 140 words. */
  teach: string
  steps: Step[]
  more: More[]
}
export interface Stage { id: string; track: string; region: RegionId; title: string; summary: string; story: string; needs: string[]; lessons: Lesson[] }
export interface Skill { id: string; track: string; keys: string; kind: TokKind; name: string; about: string }
export interface Track { id: string; title: string; summary: string; stages: Stage[] }
export interface Photo { id: string; file: string; alt: string; caption: string; credit: string; license: string; source: string; width: number; height: number }
export interface Content { tracks: Track[]; skills: Skill[]; photos: Photo[] }
