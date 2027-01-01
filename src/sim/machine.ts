import type { App, Emit, Screen } from './screen.ts'
import type { Program, VimApi } from './api.ts'
import { Fs } from './fs.ts'
import { Shell } from './shell/shell.ts'
import { Vim } from './vim/vim.ts'
import { parseKeys } from './keys.ts'

export interface MachineOptions {
  user?: string
  files?: Record<string, string | null>
  programs?: Record<string, Program>
  start?: { app: 'shell' | 'nvim'; cwd?: string; open?: string; cursor?: [number, number] }
  emit?: Emit
}
/** One simulated computer: a filesystem and a shell, which can open Neovim. */
export class Machine implements App {
  readonly fs: Fs
  readonly shell: Shell
  done = false
  constructor(o: MachineOptions = {}) {
    this.fs = new Fs(o.user, o.files)
    const cwd = this.fs.resolve(this.fs.home, o.start?.cwd ?? '~')
    this.fs.mkdirp(cwd)
    this.shell = new Shell({ fs: this.fs, cwd, emit: o.emit, programs: o.programs, openVim: v => new Vim(v) })
    if (o.start?.app === 'nvim') {
      this.shell.launch(`nvim ${o.start.open ?? ''}`.trim())
      if (o.start.cursor) this.vim?.place(o.start.cursor[0] - 1, o.start.cursor[1] - 1)
    }
  }
  get title() { return this.shell.fg?.title ?? this.shell.title }
  get vim(): (VimApi & Vim) | null { return this.shell.fg instanceof Vim ? this.shell.fg : null }
  get front(): 'shell' | 'nvim' | 'pager' { return !this.shell.fg ? 'shell' : this.vim ? 'nvim' : 'pager' }
  feed(key: string) { this.shell.feed(key) }
  type(keys: string) { for (const k of parseKeys(keys)) this.feed(k) }
  render(cols: number, rows: number): Screen { return this.shell.render(cols, rows) }
}
