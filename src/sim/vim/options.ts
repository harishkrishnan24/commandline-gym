/** :set */
import { Fail, notYet } from './types.ts'

export interface Options {
  number: boolean; relativenumber: boolean; ignorecase: boolean; smartcase: boolean; hlsearch: boolean; incsearch: boolean
  expandtab: boolean; autoindent: boolean; wrap: boolean; list: boolean; cursorline: boolean
  shiftwidth: number; tabstop: number; softtabstop: number; scrolloff: number; scroll: number
}
/** Neovim's defaults, plus the gym's own setup: numbers, no wrapping and spaces for indents. */
export const defaults = (sw = 2): Options => ({
  number: true, relativenumber: false, ignorecase: false, smartcase: false, hlsearch: true, incsearch: true,
  expandtab: true, autoindent: true, wrap: false, list: false, cursorline: false, shiftwidth: sw, tabstop: 8, softtabstop: 0, scrolloff: 0, scroll: 0,
})
const SHORT: Record<string, keyof Options> = {
  nu: 'number', rnu: 'relativenumber', ic: 'ignorecase', scs: 'smartcase', hls: 'hlsearch', is: 'incsearch', et: 'expandtab', ai: 'autoindent',
  cul: 'cursorline', sw: 'shiftwidth', ts: 'tabstop', sts: 'softtabstop', so: 'scrolloff', scr: 'scroll',
}
const LATER = new Set(('filetype ft syntax syn mouse clipboard cb spell termguicolors tgc background bg undofile udf splitright spr splitbelow sb sidescroll ss sidescrolloff siso signcolumn scl '
  + 'colorcolumn cc foldmethod fdm foldlevel fdl linebreak lbr showmode smd showcmd sc laststatus ls ruler ru completeopt cot wildmode wim hidden hid backup bk swapfile swf readonly ro modifiable ma '
  + 'textwidth tw formatoptions fo encoding enc fileencoding fenc fileformat ff timeoutlen tm updatetime ut smartindent si cindent cin listchars lcs commentstring cms virtualedit ve selection sel').split(' '))

/** One argument of :set. Returns text to show, or '' when it only changed something. */
export function setOption(o: Options, arg: string): string {
  const m = /^(no|inv)?([a-z]+)([!?&]|(?:[+\-^]?=|:)(.*))?$/.exec(arg)
  if (!m) throw new Fail(`${arg} is not a valid option`, `E518: Unknown option: ${arg}`)
  let [, pre, name, post = '', value = ''] = m
  if (pre && !((SHORT[name] ?? name) in o)) { if (((SHORT[pre + name] ?? pre + name) in o) || LATER.has(pre + name)) { name = pre + name; pre = '' } }
  const k = (SHORT[name] ?? name) as keyof Options
  if (!(k in o)) {
    if (LATER.has(name)) throw notYet(`The option '${name}'`)
    throw new Fail(`There is no option called ${name}`, `E518: Unknown option: ${arg}`)
  }
  const cur = o[k]
  const show = () => (typeof cur === 'boolean' ? (cur ? '  ' : 'no') + k : `  ${k}=${cur}`)
  if (post === '?') return show()
  const set = (x: boolean | number) => { (o as unknown as Record<string, boolean | number>)[k] = x; return '' }
  if (post === '&') return set(defaults()[k])
  if (typeof cur === 'boolean') {
    if (post && post !== '!') throw new Fail(`${k} is either on or off, it takes no value`, `E474: Invalid argument: ${arg}`)
    return set(post === '!' || pre === 'inv' ? !cur : pre !== 'no')
  }
  if (pre) throw new Fail(`${k} needs a number`, `E474: Invalid argument: ${arg}`)
  if (!post) return show()
  if (!/^-?\d+$/.test(value)) throw new Fail(`${k} needs a number`, `E521: Number required after =: ${arg}`)
  const n = Number(value), to = post[0] === '+' ? cur + n : post[0] === '-' ? cur - n : post[0] === '^' ? cur * n : n
  if (to < 0 && k !== 'softtabstop') throw new Fail(`${k} cannot be negative`, `E487: Argument must be positive: ${arg}`)
  if (k === 'tabstop' && to === 0) throw new Fail('tabstop must be at least 1', `E487: Argument must be positive: ${arg}`)
  return set(to)
}
export const optionNames = (o: Options) => Object.keys(o)
