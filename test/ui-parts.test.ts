import { describe, expect, it } from 'vitest'
import { Screen, type App } from '../src/sim/screen.ts'
import { announce, diffInput, pasteKeys, termKey, withCtrl, type KeyLike } from '../src/ui/terminal/input.ts'
import { bufferOf, changed, locate, rowSig, toRuns } from '../src/ui/terminal/rows.ts'
import { createFxBus } from '../src/ui/terminal/fx.ts'
import { readParts } from '../src/ui/terminal/KeyReader.tsx'
import { hitsFor } from '../src/ui/kit/Keyboard.tsx'
import { codeParts, parseInline, parseMd } from '../src/ui/markdown.tsx'

describe('markdown', () => {
  it('splits paragraphs, lists and code blocks', () => {
    const b = parseMd('One\ntwo\n\n- a\n- b\n  more\n\n3. x\n4. y\n\n```sh\nls *.md\n\n**not bold**\n```\nend')
    expect(b.map(x => x.t)).toEqual(['p', 'ul', 'ol', 'pre', 'p'])
    expect(b[0]).toEqual({ t: 'p', c: [{ t: 'text', s: 'One two' }] })
    expect(b[1]).toMatchObject({ items: [[{ s: 'a' }], [{ s: 'b more' }]] })
    expect(b[2]).toMatchObject({ start: 3 })
    expect(b[3]).toEqual({ t: 'pre', s: 'ls *.md\n\n**not bold**' })
  })
  it('reads inline marks and leaves plain symbols alone', () => {
    expect(parseInline('a **b *c*** `d*e*` f')).toEqual([
      { t: 'text', s: 'a ' }, { t: 'bold', c: [{ t: 'text', s: 'b ' }, { t: 'italic', c: [{ t: 'text', s: 'c' }] }] },
      { t: 'text', s: ' ' }, { t: 'code', s: 'd*e*' }, { t: 'text', s: ' f' },
    ])
    expect(parseInline('2 * 3 * 4, snake_case_name, \\*star\\*')).toEqual([{ t: 'text', s: '2 * 3 * 4, snake_case_name, *star*' }])
    expect(parseInline('`` `x` ``')).toEqual([{ t: 'code', s: '`x`' }])
  })
  it('only links to web pages and anchors', () => {
    expect(parseInline('[a](https://x.dev) [b](#top) [c](javascript:alert) [d](data:text/html,x)')).toEqual([
      { t: 'link', href: 'https://x.dev', c: [{ t: 'text', s: 'a' }] }, { t: 'text', s: ' ' },
      { t: 'link', href: '#top', c: [{ t: 'text', s: 'b' }] }, { t: 'text', s: ' c d' },
    ])
  })
  it('keeps markup as text', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([{ t: 'text', s: '<img src=x onerror=alert(1)>' }])
  })
  it('fills placeholders only when given values, and never as markup', () => {
    expect(parseInline('hi {user}')).toEqual([{ t: 'text', s: 'hi {user}' }])
    expect(parseInline('hi {user} {other} `~{user}`', { user: '**eve**' })).toEqual([{ t: 'text', s: 'hi **eve** {other} ' }, { t: 'code', s: '~**eve**' }])
  })
  it('finds keys inside code', () => {
    expect(codeParts('ciw<Esc>')).toEqual([{ text: 'ciw' }, { key: '<Esc>' }])
    expect(codeParts('<C-r>')).toEqual([{ key: '<C-r>' }])
    expect(codeParts('sort < in > out')).toEqual([{ text: 'sort < in > out' }])
    expect(codeParts('<title>')).toEqual([{ text: '<title>' }])
  })
})

describe('rows', () => {
  const row = (t: string, style?: [number, number, string]) => { const s = new Screen(t.length, 1); s.put(0, 0, t); if (style) s.style(...[style[0], 0, style[1], style[2]] as const); return s.cells[0] }
  it('signature changes exactly when the look does', () => {
    expect(rowSig(row('abc'))).toBe(rowSig(row('abc')))
    expect(rowSig(row('abc'))).not.toBe(rowSig(row('abd')))
    expect(rowSig(row('abc', [0, 1, 'sel']))).not.toBe(rowSig(row('abc', [1, 1, 'sel'])))
    expect(rowSig(row('abc', [0, 2, 'sel']))).not.toBe(rowSig(row('abc', [0, 3, 'sel'])))
  })
  it('merges equal styles and isolates odd glyphs', () => {
    expect(toRuns(row('foo bar  ', [4, 3, 'string']))).toEqual([{ text: 'foo ', s: '' }, { text: 'bar', s: 'string' }, { text: '', s: '' }])
    expect(toRuns(row('a│é'))).toEqual([{ text: 'a', s: '' }, { text: '│', s: '', arms: 'ud' }, { text: 'é', s: '', solo: true }])
  })
  it('finds what changed and where text was', () => {
    expect(changed('the cat sat', 'the big cat sat')).toEqual([4, 8])
    expect(changed('same', 'same')).toBeNull()
    const s = new Screen(20, 3)
    s.put(0, 0, 'foo foo'); s.put(0, 2, 'foo')
    expect(locate(s, 'foo\nbar', { x: 5, y: 0 })).toEqual({ x: 4, y: 0 })
    expect(locate(s, 'foo', { x: 9, y: 2 })).toEqual({ x: 0, y: 2 })
    expect(locate(s, 'nope', { x: 0, y: 0 })).toBeNull()
  })
  it('finds the editor inside a shell', () => {
    const vim = { lines: ['x'], cursor: { row: 0, col: 0 }, mode: 'n' }
    expect(bufferOf({ fg: vim } as unknown as App)).toBe(vim)
    expect(bufferOf({ vim: null, fg: null } as unknown as App)).toBeNull()
  })
})

describe('keys', () => {
  const ev = (key: string, o: Partial<KeyLike> = {}): KeyLike => ({ key, ctrlKey: false, altKey: false, metaKey: false, ...o })
  it('takes typing keys and leaves browser keys', () => {
    expect(termKey(ev('d'), true)).toBe('d')
    expect(termKey(ev('Escape'), true)).toBe('<Esc>')
    expect(termKey(ev('Tab'), true)).toBe('<Tab>')
    expect(termKey(ev('r', { ctrlKey: true }), true)).toBe('<C-r>')
    expect(termKey(ev('Tab', { shiftKey: true }), true)).toBeNull()
    expect(termKey(ev('c', { metaKey: true }), true)).toBeNull()
    expect(termKey(ev('V', { ctrlKey: true, shiftKey: true }), false)).toBeNull()
    expect(termKey(ev('+', { ctrlKey: true }), false)).toBeNull()
    expect(termKey(ev('F5'), false)).toBeNull()
  })
  it('handles Alt and AltGr off the Mac', () => {
    expect(termKey(ev('w', { altKey: true, code: 'KeyW' }), false)).toBe('<C-w>')
    expect(termKey(ev('{', { ctrlKey: true, altKey: true }), false)).toBe('{')
    expect(termKey(ev('@', { ctrlKey: true, altKey: true, getModifierState: k => k === 'AltGraph' }), false)).toBe('@')
  })
  it('applies the sticky Ctrl key to characters only', () => {
    expect(withCtrl('W')).toBe('<C-w>')
    expect(withCtrl('[')).toBe('<Esc>')
    expect(withCtrl('<Up>')).toBe('<Up>')
  })
  it('turns field edits and pastes into keys', () => {
    const z = '\u200b'
    expect(diffInput(z, z + 'é')).toEqual(['é'])
    expect(diffInput(z, 'é' + z).filter(k => k !== '<BS>')).toEqual(['é'])
    expect(diffInput(z, '')).toEqual(['<BS>'])
    expect(diffInput(z + 'hel', z + 'hero')).toEqual(['<BS>', 'r', 'o'])
    expect(pasteKeys('a<b\r\nc')).toEqual(['a', '<', 'b', '<CR>', 'c'])
  })
})

describe('announcements', () => {
  const at = (line: string, x: number, y = 0, text = false) => ({ line, x, y, text })
  it('says only what changed', () => {
    expect(announce(at('foo bar', 0), at('foo bar', 1), [])).toBe('o')
    expect(announce(at('foo bar', 0), at('foo bar', 4), [])).toBe('bar')
    expect(announce(at('foo', 0), at('baz', 0, 1), [])).toBe('baz')
    expect(announce(at('foo', 3, 0, true), at('foox', 4, 0, true), [])).toBe('x')
    expect(announce(at('foo', 0), at('foo', 0), [{ t: 'mode', mode: 'i' }])).toBe('Insert mode')
    expect(announce(at('foo bar', 0), at('bar', 0), [{ t: 'delete', text: 'foo ', row: 0, col: 0 }])).toBe('Deleted foo. bar')
  })
  it('reads output and failures of a command', () => {
    expect(announce(at('$ ls', 4), at('$', 2, 3, true), [{ t: 'run', cmd: 'ls', code: 0, out: 'a b\n' }])).toBe('a b')
    expect(announce(at('$ x', 3), at('$', 2, 3, true), [{ t: 'run', cmd: 'x', code: 127, out: 'x: not found' }])).toBe('x: not found. Exit code 127')
  })
})

describe('parts', () => {
  const explain = [{ k: 'd', kind: 'operator' as const, label: 'delete' }, { k: 'iw', kind: 'object' as const, label: 'inside a word' }]
  const d = { k: 'd', kind: 'operator' as const }
  it('shows what was typed and what comes next', () => {
    expect(readParts({ toks: [d], status: 'building', explain, next: 'i' }).map(p => [p.k, p.state, p.label])).toEqual([['d', 'idle', 'delete'], ['iw', 'next', 'inside a word']])
    expect(readParts({ toks: [], status: 'building', explain: [], next: '<Esc>' })).toMatchObject([{ k: '<Esc>', state: 'next' }])
    expect(readParts({ toks: [d], status: 'failed', explain })).toMatchObject([{ state: 'wrong' }])
    expect(readParts({ toks: [d], status: 'done', explain })).toHaveLength(1)
  })
  it('collects skills for a physical key', () => {
    const m = { value: 1, role: 'motion' as const, skills: ['x'] }
    expect(hitsFor({ lo: 'd', hi: 'D' }, { D: m, '<C-d>': m, e: m }).map(h => h.k)).toEqual(['D', '<C-d>'])
  })
  it('stops sending effects after unsubscribing', () => {
    const bus = createFxBus(), got: string[] = []
    const off = bus.on(e => got.push(e.t))
    bus.emit({ t: 'put' }); off(); bus.emit({ t: 'undo' })
    expect(got).toEqual(['put'])
  })
})
