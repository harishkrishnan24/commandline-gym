/** Key names follow Vim notation: "a", "<Esc>", "<C-w>", "<CR>". */
const NAMED: Record<string, string> = {
  esc: '<Esc>', cr: '<CR>', enter: '<CR>', return: '<CR>', space: ' ', tab: '<Tab>', bs: '<BS>',
  del: '<Del>', lt: '<', bar: '|', bslash: '\\', left: '<Left>', right: '<Right>', up: '<Up>',
  down: '<Down>', home: '<Home>', end: '<End>', pageup: '<PageUp>', pagedown: '<PageDown>',
  's-tab': '<S-Tab>', nop: '<Nop>',
}

export function normKey(name: string): string {
  const low = name.toLowerCase()
  if (NAMED[low]) return NAMED[low]
  const m = /^([cma])-(.+)$/i.exec(name)
  if (m) {
    const mod = m[1].toUpperCase() === 'A' ? 'M' : m[1].toUpperCase()
    let k = m[2]
    if (NAMED[k.toLowerCase()]) k = NAMED[k.toLowerCase()].replace(/^<|>$/g, '') || k
    if (k === ' ') k = 'Space'
    if (k.length === 1) k = mod === 'C' ? k.toLowerCase() : k
    if (mod === 'C') {
      if (k === '[') return '<Esc>'
      if (k === 'i') return '<Tab>'
      if (k === 'm') return '<CR>'
      if (k === '6') return '<C-^>'
    }
    return `<${mod}-${k}>`
  }
  return ''
}

/** "ci(x<Esc>" -> ["c","i","(","x","<Esc>"] */
export function parseKeys(s: string): string[] {
  const out: string[] = []
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '<') {
      const m = /^<([^<>\s]+|[CMA]-[<>])>/i.exec(s.slice(i))
      if (m) {
        const k = normKey(m[1])
        if (k) { out.push(k); i += m[0].length - 1; continue }
      }
    }
    out.push(s[i] === '\n' ? '<CR>' : s[i] === '\t' ? '<Tab>' : s[i])
  }
  return out
}

/** Typed text -> keys, with no <...> interpretation. */
export const textKeys = (s: string) => [...s].map(c => (c === '\n' ? '<CR>' : c === '\t' ? '<Tab>' : c))

const PRIV = ['<BS>', '<Del>', '<Left>', '<Right>', '<Up>', '<Down>', '<Home>', '<End>', '<PageUp>', '<PageDown>', '<S-Tab>', '<C-^>', '<C-Space>']
/** Registers hold text, so recorded macros need keys stored as characters. */
export function keysToText(keys: string[]): string {
  return keys.map(k => {
    if (k.length === 1) return k
    if (k === '<Esc>') return '\x1b'
    if (k === '<CR>') return '\r'
    if (k === '<Tab>') return '\t'
    const p = PRIV.indexOf(k)
    if (p >= 0) return String.fromCharCode(0xe000 + p)
    const m = /^<C-(.)>$/.exec(k)
    return m ? String.fromCharCode(m[1].toUpperCase().charCodeAt(0) & 0x1f) : ''
  }).join('')
}
export function textToKeys(s: string): string[] {
  return [...s].map(c => {
    const n = c.charCodeAt(0)
    if (c === '\x1b') return '<Esc>'
    if (c === '\r' || c === '\n') return '<CR>'
    if (c === '\t') return '<Tab>'
    if (n >= 0xe000 && n < 0xe000 + PRIV.length) return PRIV[n - 0xe000]
    if (n < 32) return `<C-${String.fromCharCode(n + 64).toLowerCase()}>`
    return c
  })
}
/** How control characters look on screen: ^[ ^M */
export const showCtl = (s: string) =>
  s.replace(/[\x00-\x08\x0b-\x1f]/g, c => '^' + String.fromCharCode(c.charCodeAt(0) + 64))
   .replace(/[\ue000-\ue0ff]/g, c => PRIV[c.charCodeAt(0) - 0xe000] ?? '?')

/** Human label for a keycap. */
export function keyLabel(k: string): string {
  const map: Record<string, string> = { '<CR>': 'Enter', '<Esc>': 'Esc', '<BS>': '⌫', '<Tab>': 'Tab', ' ': 'Space', '<Left>': '←', '<Right>': '→', '<Up>': '↑', '<Down>': '↓' }
  if (map[k]) return map[k]
  const m = /^<C-(.+)>$/.exec(k)
  if (m) return 'Ctrl ' + (m[1].length === 1 ? m[1].toUpperCase() : m[1])
  return k.replace(/^<|>$/g, c => (k.length > 1 ? '' : c))
}

/** Translate a DOM keydown into a key name, or null to ignore it. */
export function domKey(e: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean; code?: string }, mac: boolean): string | null {
  const k = e.key
  if (k === 'Shift' || k === 'Control' || k === 'Alt' || k === 'Meta' || k === 'CapsLock' || k === 'Dead' || k === 'Process') return null
  if (e.metaKey) return null
  const special: Record<string, string> = {
    Escape: '<Esc>', Enter: '<CR>', Tab: '<Tab>', Backspace: '<BS>', Delete: '<Del>', ArrowLeft: '<Left>',
    ArrowRight: '<Right>', ArrowUp: '<Up>', ArrowDown: '<Down>', Home: '<Home>', End: '<End>', PageUp: '<PageUp>', PageDown: '<PageDown>',
  }
  const arrow = k.startsWith('Arrow')
  // Browsers on Windows/Linux keep Ctrl-W/N/T for themselves, so Alt stands in for Ctrl there.
  const letter = /^Key([A-Z])$/.exec(e.code ?? '')?.[1].toLowerCase()
  const altAsCtrl = e.altKey && !e.ctrlKey && !mac
  if (e.ctrlKey || altAsCtrl) {
    if (arrow) return `<C-${k.slice(5)}>`
    const base = k.length === 1 ? k : letter
    return base ? normKey('C-' + base) || null : null
  }
  if (special[k]) return special[k]
  return k.length === 1 ? k : null
}
