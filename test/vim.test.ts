/** What scripts/conformance-vim.ts cannot compare with real Neovim: styles, events, files and quitting. Plus a few commands as a quick check without Neovim. */
import { describe, expect, it } from 'vitest'
import { Fs } from '../src/sim/fs.ts'
import { parseKeys } from '../src/sim/keys.ts'
import type { Ev } from '../src/sim/screen.ts'
import { Vim } from '../src/sim/vim/vim.ts'

type Files = Record<string, string | null>
function open(files: Files | string = '', path: string | undefined = 'a.txt') {
  const fs = new Fs('ana', typeof files === 'string' ? { 'a.txt': files } : files), evs: Ev[] = []
  const v = new Vim({ fs, cwd: fs.home, path, emit: e => evs.push(e), indent: 2 })
  const type = (keys: string) => { for (const k of parseKeys(keys)) v.feed(k); if (v.crash) throw v.crash; return v }
  const rows = (cols = 80, n = 24) => v.render(cols, n).text().split('\n')
  return {
    fs, v, evs, type, rows,
    /** Message line, without the keys shown on its right. */
    msg: () => rows().at(-1)!.slice(0, 68).trimEnd(),
    why: () => evs.findLast(e => e.t === 'fail')?.why,
    read: (p: string) => fs.read(fs.resolve(fs.home, p)),
    /** Text on a row that carries a style. */
    styled: (row: number, style: string, cols = 80, n = 24) => v.render(cols, n).cells[row].filter(c => c.s.split(' ').includes(style)).map(c => c.c).join(''),
  }
}

describe('editing', () => {
  it.each([
    ['one two three', 'dw', 'two three'], ['one two three', 'wciwX<Esc>', 'one X three'], ['f(a, b)', 'ldi(', 'f()'], ['a\nb\nc', 'ddp', 'b\na\nc'], ['a\nb\nc', 'ddu', 'a\nb\nc'],
    ['a b\na b', ':%s/a/x/g<CR>', 'x b\nx b'], ['1\n2\n3', 'qaA!<Esc>jq2@a', '1!\n2!\n3!'], ['ab\nab', '<C-v>jIx<Esc>', 'xab\nxab'], ['a 1', '5<C-a>', 'a 6'], ['if x\n  y', 'jox<Esc>', 'if x\n  y\n  x'],
    ['a\nb\na', ':g/a/d<CR>', 'b'], ['- one\n- two', 'J', '- one two'], ['one two', 'dw.', ''],
  ])('%j with %s', (text, keys, out) => expect(open(text + '\n').type(keys).lines.join('\n')).toBe(out))

  it('remembers the column when a command moves nothing', () => {
    const { v, type } = open('long line\nab\nlong line\n')
    v.place(0, 7); type('jmafzj')
    expect(v.cursor).toEqual({ row: 2, col: 7 })
  })
  it('puts the cursor where a lesson wants it', () => {
    const { v } = open('one\ntwo\n')
    v.place(9, 9); expect(v.cursor).toEqual({ row: 1, col: 2 })
    v.place(0, 1); expect(v.cursor).toEqual({ row: 0, col: 1 })
  })
})

describe('screen', () => {
  it('draws line numbers, tildes, the status line and the message line', () => {
    const r = open('one\ntwo\n').rows(40, 6)
    expect(r).toEqual(['  1 one', '  2 two', '~', '~', 'a.txt                 1,1            All', ''])
  })
  it('widens the number column and shows the place in a long file', () => {
    const { type, rows } = open('x\n'.repeat(1200))
    type('G'); expect(rows(40, 6)).toEqual(['1197 x', '1198 x', '1199 x', '1200 x', 'a.txt                 1200,1         Bot', ''])
    type('600G'); expect(rows(40, 6)[4]).toMatch(/600,1 +\d\d%$/)
  })
  it('marks the selection', () => {
    const { type, styled } = open('one two\nthree\n')
    type('wvj'); expect([styled(0, 'sel'), styled(1, 'sel')]).toEqual(['two ', 'three'])
    type('<Esc>gg0V'); expect(styled(0, 'sel')).toBe('one two')
    type('<Esc>l<C-v>jl'); expect([styled(0, 'sel'), styled(1, 'sel')]).toEqual(['ne', 'hr'])
  })
  it('marks matches and the current one', () => {
    const { type, styled } = open('foo bar foo\nfoo\n')
    type('/foo<CR>'); expect([styled(0, 'match'), styled(0, 'match-cur'), styled(1, 'match')]).toEqual(['foo', 'foo', 'foo'])
    type(':noh<CR>'); expect(styled(0, 'match')).toBe('')
  })
  it('shows the cursor for each mode', () => {
    const { type, v } = open('one\n'), shape = () => { const c = v.render(40, 6).cursor!; return [c.shape, c.x, c.y] }
    expect(shape()).toEqual(['block', 4, 0])
    type('A'); expect(shape()).toEqual(['bar', 7, 0])
    type('<Esc>R'); expect(shape()).toEqual(['under', 6, 0])
    type('<Esc>:se'); expect(shape()).toEqual(['bar', 3, 5])
  })
  it('scrolls sideways, or wraps with :set wrap', () => {
    const { type, rows, v } = open('abcdefghij'.repeat(8) + '\nend\n')
    type('$'); expect(rows(40, 6)[1]).toBe('  2')
    expect(rows(40, 6)[0].endsWith('hij')).toBe(true)
    type(':set wrap<CR>'); expect(rows(40, 6).slice(0, 4).map(r => r.length)).toEqual([40, 40, 12, 7])
    expect(v.render(40, 6).cursor).toMatchObject({ x: 11, y: 2 })
  })
  it('colours code', () => expect(open({ 'a.js': 'const a = 1 // one\n' }, 'a.js').styled(0, 'comment')).toBe('// one'))
  it('holds long output until a key is pressed', () => {
    const { type, rows } = open('one\ntwo\nthree\n')
    type(':%p<CR>'); expect(rows().slice(-4)).toEqual(['  1 one', '  2 two', '  3 three', 'Press ENTER or type command to continue'])
    type('<CR>'); expect(rows().slice(-2)[1]).toBe('')
  })
})

describe('what the game sees', () => {
  const pending = (keys: string) => { const { type } = open('one two three\n'), v = type(keys); return [v.pending.map(t => t.k + ':' + t.kind).join(' '), v.busy] }
  it.each([
    ['', '', false], ['2', '2:count', true], ['2d', '2:count d:operator', true], ['"a', '"a:register', true], ['"ad3', '"a:register d:operator 3:count', true], ['df', 'd:operator f:motion', true], ['di', 'd:operator i:object', true],
    ['g', 'g:action', true], [':se', ':se:ex', true], ['/tw', '/tw:search', true], ['d/tw', 'd:operator /tw:search', true], ['ix', '', true], ['v', '', true], ['dw', '', false], ['2<Esc>', '', false],
  ])('pending keys after %j', (keys, toks, busy) => expect(pending(keys)).toEqual([toks, busy]))

  it('reports each finished command once, with its parts', () => {
    const { type, evs } = open('one two three four five six\nx\n'), done = () => evs.flatMap(e => (e.t === 'command' ? [e.toks.map(t => t.k).join(' ') + (e.ok ? '' : ' failed')] : []))
    type('2dwjfzkciwab<Esc>.:noh<CR>')
    expect(done()).toEqual(['2 d w', 'j', 'f z failed', 'k', 'c iw', '.', ':noh'])
  })
  it('reports moves, deletes, yanks, puts, undo, typing and modes', () => {
    const { type, evs } = open('one two\n')
    type('wdiwyyPuix<Esc>')
    const seen = evs.map(e => e.t)
    for (const t of ['move', 'delete', 'yank', 'put', 'undo', 'insert', 'mode']) expect(seen).toContain(t)
    expect(evs.find(e => e.t === 'delete')).toMatchObject({ text: 'two', row: 0, col: 8 })
    expect(evs.flatMap(e => (e.t === 'mode' ? [e.mode] : []))).toEqual(['i', 'n'])
  })
  it('explains failures in plain words', () => {
    const { type, why, msg } = open('one\n')
    type('fz'); expect(why()).toMatch(/z/)
    type(':nope<CR>'); expect([msg(), why()]).toEqual(['E492: Not an editor command: nope', 'There is no command called nope'])
    type("'z"); expect(msg()).toBe('E20: Mark not set')
  })
  it('keeps modified up to date through undo and writing', () => {
    const { type, v } = open('one\n')
    type('x'); expect(v.modified).toBe(true)
    type('u'); expect(v.modified).toBe(false)
    type('x:w<CR>'); expect(v.modified).toBe(false)
    type('u'); expect(v.modified).toBe(true)
  })
})

describe('what is not simulated', () => {
  it.each(['<C-w>s', ':split<CR>', 'K', 'gf', 'zfj', '=j', 'g;', ':!ls<CR>', ':help<CR>', ':lua x<CR>', 'q:', 'gqq', 'Vgf', '=ip', '!ip', '"=1<CR>', 'r<C-k>a:', 'gra'])('%s says so and leaves the text alone', keys => {
    const { type, v, msg, rows } = open('one (two)\nthree\n')
    type(keys)
    expect(msg()).toMatch(/^gym: /)
    expect(rows().filter(r => r.startsWith('gym: '))).toHaveLength(1)
    type('<Esc>'); expect([v.lines, v.modified, v.busy]).toEqual([['one (two)', 'three'], false, false])
  })
})

describe('commands that would never end', () => {
  it.each([['qaqqa$@aq@a', /^gym: stopped/], ['qaqqayyp@aq@a', /^gym: stopped/], ['999999999ox<Esc>', /^gym: stopped/], [':noh<CR>99999999@:', /^gym: stopped/], ['yy99999999p', /^gym: that is too much text/], ['qaqqaggyGP@aq@a', /^gym: that is too much text/]])('%s is stopped', (keys, text) => {
    const { type, msg, v } = open('one\n')
    type(keys); expect(msg()).toMatch(text)
    expect([v.busy, v.mode]).toEqual([false, 'n'])
    type(':%d<CR>ix<Esc>'); expect(v.lines).toEqual(['x'])
  })
})

describe('files', () => {
  it('opens a new file without a message and writes it', () => {
    const { type, msg, read, evs } = open({}, 'new.txt')
    expect(msg()).toBe('')
    type('ihi<Esc>:w<CR>'); expect([msg(), read('new.txt')]).toEqual(['"new.txt" [New] 1L, 3B written', 'hi\n'])
    expect(evs).toContainEqual({ t: 'write', name: 'new.txt' })
  })
  it('keeps a missing last line break, then adds it when writing', () => {
    const { type, read } = open('one')
    type(':w<CR>'); expect(read('a.txt')).toBe('one\n')
  })
  it('refuses to overwrite another file without !', () => {
    const { type, msg, read } = open({ 'a.txt': 'one\n', 'b.txt': 'two\n' })
    type(':w b.txt<CR>'); expect([msg(), read('b.txt')]).toEqual(['E13: File exists (add ! to override)', 'two\n'])
    type(':w! b.txt<CR>'); expect(read('b.txt')).toBe('one\n')
  })
  it('moves between files with :e and back', () => {
    const { type, v } = open({ 'a.txt': 'one\n', 'b.txt': 'two\n' })
    type(':e b.txt<CR>'); expect([v.path, v.lines]).toEqual(['/home/ana/b.txt', ['two']])
    type('x:e a.txt<CR>'); expect(v.path).toBe('/home/ana/b.txt'.replace('b.', v.modified ? 'b.' : 'a.'))
  })
  it('protects a read-only file until !', () => {
    const { type, msg, read, rows, fs } = open({ 'a.txt@444': 'one\n' })
    expect(rows().at(-2)).toMatch(/^a\.txt \[RO\]/)
    type('x:w<CR>'); expect([msg(), read('a.txt')]).toEqual(["E45: 'readonly' option is set (add ! to override)", 'one\n'])
    type(':w!<CR>'); expect([read('a.txt'), fs.get('/home/ana/a.txt')!.mode]).toEqual(['ne\n', 0o444])
  })
  it("cannot write another owner's file in a folder that is not yours, even with !", () => {
    const { type, rows, fs, why } = open({ '/etc/motd': 'hi\n' }, '/etc/motd')
    expect(rows().at(-2)).toMatch(/\[RO\]/)
    type('x:w!<CR>')
    expect(rows().slice(-3)).toEqual(['"/etc/motd"', "E212: Can't open file for writing: permission denied", 'Press ENTER or type command to continue'])
    expect([fs.read('/etc/motd'), why()]).toEqual(['hi\n', 'You are not allowed to write /etc/motd'])
  })
  it("replaces another owner's file in your own folder with !, which makes it yours", () => {
    const { type, msg, fs, read } = open({ 'a.txt@644,root': 'one\n' })
    type('x:w<CR>'); expect(msg()).toMatch(/^E45/)
    type(':w!<CR>'); expect([read('a.txt'), fs.owner('/home/ana/a.txt')]).toEqual(['ne\n', 'ana'])
  })
  it('opens a file you may not read as empty and read-only', () => {
    const { v, msg, rows } = open({ 'a.txt@600,root': 'secret\n' })
    expect([v.lines, msg(), rows().join().includes('secret')]).toEqual([[''], '"a.txt" [Permission Denied]', false])
  })
  it('cannot create files in a folder that is missing or not yours', () => {
    const { type, rows } = open('one\n')
    type(':w /etc/new<CR>'); expect(rows().at(-2)).toBe("E212: Can't open file for writing: permission denied")
    type('<CR>:w no/new<CR>'); expect(rows().at(-2)).toBe("E212: Can't open file for writing: no such file or directory")
  })
})

describe('quitting', () => {
  it.each([[':q<CR>'], ['x:q!<CR>'], ['x:wq<CR>'], ['xZZ'], ['xZQ'], ['x:x<CR>'], ['x:wqa<CR>'], [':qa<CR>']])('%s leaves', keys => expect(open('one\n').type(keys).done).toBe(true))
  it('warns about unsaved changes and goes on', () => {
    const { type, v, rows, why } = open('one\n')
    type('x:q<CR>')
    expect([v.done, rows().slice(-3)]).toEqual([false, ['E37: No write since last change', 'E162: No write since last change for buffer "a.txt"', 'Press ENTER or type command to continue']])
    expect(why()).toMatch(/:w .*:q!/)
    type('<CR>'); expect([v.busy, rows().at(-1)]).toEqual([false, ''])
    type(':q!<CR>'); expect(v.done).toBe(true)
  })
})
