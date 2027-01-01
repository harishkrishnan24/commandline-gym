import { describe, expect, it } from 'vitest'
import type { ShellOptions, VimApi, VimOptions } from '../src/sim/api.ts'
import { Fs, seedSpec } from '../src/sim/fs.ts'
import { parseKeys, textKeys } from '../src/sim/keys.ts'
import type { Ev } from '../src/sim/screen.ts'
import { Screen } from '../src/sim/screen.ts'
import { BUILTINS, COMMANDS } from '../src/sim/shell/commands/index.ts'
import { Shell } from '../src/sim/shell/shell.ts'

const DAY = 864e5
const P = 'ana@gym:~$ '
/** An editor that closes on "q". */
class FakeVim {
  title = 'nvim'; done = false; o: VimOptions
  constructor(o: VimOptions) { this.o = o }
  feed(k: string) { if (k === 'q') this.done = true }
  render(c: number, r: number) { const s = new Screen(c, r); s.put(0, 0, 'EDITOR ' + this.o.path); return s }
}
function setup(files: Record<string, string | null> = {}, o: Partial<ShellOptions> = {}) {
  const fs = new Fs('ana', files), evs: Ev[] = []
  const sh = new Shell({ fs, emit: e => evs.push(e), openVim: v => new FakeVim(v) as unknown as VimApi, ...o })
  const type = (keys: string) => { for (const k of parseKeys(keys)) sh.feed(k); return sh }
  const run = (line: string) => { for (const k of textKeys(line)) sh.feed(k); sh.feed('<CR>'); return sh.last!.out }
  const text = (c = 80, r = 24) => sh.render(c, r).text().trimEnd()
  const why = () => evs.findLast(e => e.t === 'fail')?.why
  return { fs, sh, evs, type, run, text, why, read: (p: string) => fs.read(fs.resolve(fs.home, p)) }
}

describe('line editing', () => {
  const edit = (keys: string) => { const { sh, type } = setup(); type(keys); return [sh.input, sh.inputCursor] }
  it.each([
    ['echo abc<Left><Left>X', 'echo aXbc', 7], ['abc<C-a>X', 'Xabc', 1], ['abc<Home><Right>X', 'aXbc', 2], ['abc<C-a><C-e>X', 'abcX', 4], ['abc<BS>', 'ab', 2], ['abc<Left><Del>', 'ab', 2], ['abc<C-a><C-d>', 'bc', 0],
    ['one two/three<C-w>', 'one ', 4], ['one two<C-u>', '', 0], ['one two<Left><Left><C-k>', 'one t', 5], ['one two<C-w><C-y><C-y>', 'one twotwo', 10], ['a b c<C-w><C-w><C-y>', 'a b c', 5],
    ['one two/three<M-b>X', 'one two/Xthree', 9], ['one two<C-a><M-f>X', 'oneX two', 4], ['ab<C-b><C-f>c', 'abc', 3], ['ab<C-t>', 'ba', 2],
  ])('%s', (keys, text, cur) => expect(edit(keys)).toEqual([text, cur]))

  it('walks through history and keeps the unfinished line', () => {
    const { sh, type } = setup()
    type('echo 1<CR>echo 2<CR>new<Up>'); expect(sh.input).toBe('echo 2')
    type('<C-p>'); expect(sh.input).toBe('echo 1')
    type('<Up>'); expect(sh.input).toBe('echo 1')
    type('<Down><C-n>'); expect(sh.input).toBe('new')
  })
  it('searches history with Ctrl-r', () => {
    const { sh, type, text } = setup()
    type('echo apple<CR>ls<CR>echo grape<CR><C-r>ap'); expect(sh.input).toBe('echo grape')
    expect(text()).toContain("(reverse-i-search)`ap': echo grape")
    type('<C-r>'); expect(sh.input).toBe('echo apple')
    type('zz'); expect(text()).toContain('(failed reverse-i-search)`apzz')
    type('<BS><BS><CR>'); expect(sh.last).toMatchObject({ line: 'echo apple', out: 'apple\n' })
    type('<C-r>gr<C-g>'); expect(sh.input).toBe('')
  })
  it('expands !! and !$', () => {
    const { sh, run, text, why } = setup()
    run('echo one two'); expect(run('!!')).toBe('one two\n')
    expect(run('echo !$')).toBe('two\n')
    expect(text()).toContain('echo two\ntwo')
    expect(run("echo '!!' hi!")).toBe('!! hi!\n')
    expect(run('!nope')).toBe('bash: !nope: event not found\n')
    expect(why()).toBe('Nothing in your history matches !nope.')
    expect(sh.input).toBe('')
  })
  it('handles Ctrl-c, Ctrl-d, Ctrl-l and unfinished lines', () => {
    const { sh, type, text, run } = setup()
    type('half<C-c>'); expect(text()).toBe(`${P}half^C\n${P}`.trimEnd())
    type('<C-d>'); expect(text()).toContain('\ngym: logging out is switched off')
    expect(sh.done).toBe(false)
    type('ls<C-l>'); expect(text()).toBe(P + 'ls')
    type('<C-u>echo "a<CR>'); expect(text().endsWith('\n>')).toBe(true)
    type('b"<CR>'); expect(sh.last!.out).toBe('a\nb\n')
    run('clear'); expect(text()).toBe(P.trimEnd())
  })
  it('lists history and skips repeats', () => {
    const { run } = setup()
    run('pwd'); run('pwd'); run(' secret')
    expect(run('history')).toBe('    1  pwd\n    2  history\n')
  })
})

describe('tab completion', () => {
  const files = { 'notes.txt': '', 'north.txt': '', 'my file.txt': '', 'projects/alpha/': null, 'projects/beta.md': '', 'it\'s': '', 'run.sh@755': '' }
  it.each([
    ['cat not<Tab>', 'cat notes.txt '], ['cat no<Tab>', 'cat no'], ['cd pro<Tab>', 'cd projects/'], ['cat my<Tab>', 'cat my\\ file.txt '], ['cat "my<Tab>', 'cat "my file.txt" '], ["cat 'my<Tab>", "cat 'my file.txt' "], ['cat it<Tab>', "cat it\\'s "],
    ['cat projects/b<Tab>', 'cat projects/beta.md '], ['ls ~/pro<Tab>al<Tab>', 'ls ~/projects/alpha/'], ['cd projects/<Tab>', 'cd projects/alpha/'], ['./r<Tab>', './run.sh '], ['hist<Tab>', 'history '], ['ls | unal<Tab>', 'ls | unalias '], ['echo $HO<Tab>', 'echo $HOME '], ['man whoa<Tab>', 'man whoami '], ['cat nope<Tab>', 'cat nope'], ['cat < not<Tab>', 'cat < notes.txt '],
  ])('%s', (keys, want) => { const { sh, type } = setup(files); type(keys); expect(sh.input).toBe(want) })
  it('lists the choices on the second Tab', () => {
    const { sh, type, text } = setup(files)
    type('cat no<Tab>'); expect(text()).toBe(P + 'cat no')
    type('<Tab>'); expect(text()).toBe(`${P}cat no\nnorth.txt  notes.txt\n${P}cat no`)
    expect(sh.input).toBe('cat no')
  })
})

describe('questions', () => {
  it('asks before removing and overwriting', () => {
    const { sh, type, fs, text, read } = setup({ a: '1', b: '2' })
    type('rm -i a b<CR>'); expect(text()).toBe(`${P}rm -i a b\nrm: remove regular file 'a'?`)
    expect(sh.last).toBeNull()
    type('yes<BS><CR>n<CR>')
    expect([fs.exists('/home/ana/a'), fs.exists('/home/ana/b')]).toEqual([false, true])
    expect(sh.last).toMatchObject({ line: 'rm -i a b', code: 0 })
    type('echo 3 > c<CR>mv -i c b<CR>y<CR>'); expect(read('b')).toBe('3\n')
  })
  it('reads text typed into cat until Ctrl-d, and stops on Ctrl-c', () => {
    const { sh, type, read, text } = setup()
    type('cat > list<CR>one<CR>two<CR><C-d>'); expect(read('list')).toBe('one\ntwo\n')
    type('sort<CR>b<C-c>'); expect(sh.last!.code).toBe(130)
    type('echo ok<CR>'); expect(text()).toContain('b^C\n' + P + 'echo ok\nok')
  })
})

describe('pager', () => {
  const long = Array.from({ length: 100 }, (_, i) => `line ${i + 1}${i % 30 === 9 ? ' needle' : ''}`).join('\n') + '\n'
  const open = (cmd = 'less big') => { const s = setup({ big: long }); s.text(40, 11); s.run(cmd); const top = () => s.sh.render(40, 11).text().split('\n')[0]; return { ...s, top } }
  it('moves', () => {
    const { type, top, text, sh } = open()
    expect(sh.last).toEqual({ line: 'less big', code: 0, out: '' })
    expect(text(40, 11).split('\n').at(-1)).toBe('big')
    for (const [k, want] of [['j', 2], ['<Space>', 12], ['b', 2], ['k', 1], ['<C-d>', 6], ['<C-u>', 1], ['G', 91], ['g', 1], ['20g', 20], ['<Down>', 21], ['<PageUp>', 11]] as const) { type(k === '<Space>' ? ' ' : k); expect(top(), k).toBe('line ' + want) }
    type('G'); expect(text(40, 11).split('\n').at(-1)).toBe('(END)')
    type('q'); expect(sh.fg).toBeNull(); expect(text()).toBe(`${P}less big\n${P}`.trimEnd())
  })
  it('searches both ways and highlights', () => {
    const { type, top, sh, text } = open()
    type('/needle<CR>'); expect(top()).toBe('line 10 needle')
    expect(sh.render(40, 11).cells[0][8].s).toContain('match')
    type('n'); expect(top()).toBe('line 40 needle')
    type('nN'); expect(top()).toBe('line 40 needle')
    type('?line 7$<CR>'); expect(top()).toBe('line 7')
    type('/zzz<CR>'); expect(text(40, 11)).toContain('Pattern not found  (press RETURN)')
    type('<CR>q'); expect(sh.fg).toBeNull()
  })
  it('opens manual pages in the usual layout', () => {
    const { sh, run, text, type } = setup()
    run('man ls')
    const t = text(80, 30)
    expect(t).toMatch(/^LS\(1\) +User Commands +LS\(1\)\n\nNAME\n {7}ls - list what is in a folder\n\nSYNOPSIS\n {7}ls \[OPTION\]\.\.\. \[FILE\]\.\.\.\n\nDESCRIPTION\n/)
    expect(t).toContain('Manual page ls(1) line 1 (press h for help or q to quit)')
    expect(sh.render(80, 30).cells[2][0].s).toBe('bold')
    type('/human<CR>'); expect(text(80, 30).split('\n')[0]).toContain('--human-readable')
    type('hqq'); expect(sh.fg).toBeNull()
    expect(run('man nope')).toBe('No manual entry for nope\n'); expect(sh.last!.code).toBe(16)
  })
  it('has a page and a --help for every command', () => {
    for (const n of new Set([...Object.keys(BUILTINS), ...Object.keys(COMMANDS)])) {
      const { sh } = setup(), page = sh.run(`man ${n}`)
      expect(page.code, n).toBe(0)
      for (const h of ['NAME', 'SYNOPSIS', 'DESCRIPTION', 'EXAMPLES']) expect(page.out, n).toContain(`\n${h}\n`)
      if (!['echo', 'true', 'false'].includes(n)) expect(sh.run(`${n} --help`).out, n).toMatch(/Usage: |^\S+: /)
    }
  })
  it('runs the rest of the line afterwards, and prints when piped', () => {
    const { sh, type } = open('less big; echo after')
    type('q'); expect(sh.last).toMatchObject({ out: 'after\n' })
    expect(sh.run('less big | head -n 1').out).toBe('line 1\n')
  })
})

describe('editor', () => {
  it('runs in front and gives the prompt back', () => {
    const { sh, run, type, text, evs } = setup({ 'docs/a.txt': 'x' })
    run('cd docs'); run('vim a.txt')
    expect(sh.fg?.title).toBe('nvim'); expect(text()).toBe('EDITOR /home/ana/docs/a.txt')
    expect(sh.last).toEqual({ line: 'vim a.txt', code: 0, out: '' })
    type('xq'); expect(sh.fg).toBeNull(); expect(text().endsWith('~/docs$')).toBe(true)
    expect(evs.filter(e => e.t === 'run')).toHaveLength(2)
  })
  it('launch leaves no trace', () => {
    const { sh, type, text } = setup()
    sh.launch('nvim new.txt'); expect(text()).toContain('/home/ana/new.txt')
    type('q<Up>'); expect(sh.input).toBe(''); expect(text()).toBe(P.trimEnd())
  })
})

describe('screen', () => {
  it('colours the prompt, listings and matches', () => {
    const { sh, run } = setup({ 'dir/': null, 'x.sh@755': 'hit me\n', plain: '' })
    run('ls'); run('grep hit x.sh')
    const c = sh.render(80, 10).cells, style = (y: number, s: string) => c[y][c[y].map(x => x.c).join('').indexOf(s)].s
    expect([c[0][0].s, c[0][8].s, c[0][9].s]).toEqual(['user', 'path', ''])
    expect([style(1, 'dir'), style(1, 'plain'), style(1, 'x.sh')]).toEqual(['dir', '', 'exe'])
    expect([style(3, 'hit'), style(3, 'me')]).toEqual(['match', ''])
  })
  it('wraps long lines and keeps the cursor in view', () => {
    const { sh, type } = setup()
    type('echo ' + 'x'.repeat(30))
    let s = sh.render(20, 5)
    expect(s.text().split('\n')).toEqual([P + 'echo xxxx', 'x'.repeat(20), 'x'.repeat(6), '', ''])
    expect(s.cursor).toMatchObject({ x: 6, y: 2 })
    type('<C-u>seq 50<CR>'); s = sh.render(20, 5)
    expect(s.text()).toBe(['47', '48', '49', '50', P.trimEnd()].join('\n')); expect(s.cursor).toMatchObject({ x: 11, y: 4 })
    type('<PageUp>'); expect(sh.render(20, 5).text().split('\n')[0]).toBe('43')
    type('<PageDown>'); expect(sh.render(20, 5).cursor).toMatchObject({ y: 4 })
    type('<PageUp>a'); expect(sh.render(20, 5).text()).toContain(P + 'a')
  })
  it('shows columns on the terminal, quotes odd names, and one name per line in a pipe', () => {
    const { run } = setup({ 'a b': '', c: '', d: '' })
    expect(run('ls')).toBe("'a b'   c   d\n"); expect(run('ls | cat')).toBe('a b\nc\nd\n')
  })
  it('puts the prompt after output without a newline', () => { const { run, text } = setup(); run('echo -n hi'); expect(text()).toContain('hi' + P.trimEnd()) })
})

describe('ls, owners and dates', () => {
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16)
  const recent = Date.now() - 10 * DAY
  const files = {
    'old.txt@640,wren,2020-03-11T02:00': 'hello\n', [`new.txt@${iso(recent)}`]: '', 'run.sh@755': '', '/home/wren/a.txt': '', '/home/wren/box/@2021-05-06': null, '/home/wren/box/in': '', '/srv/site/@ana': null, '/srv/site/index.html': '', '/srv/other': '', '/var/log/x.log': '',
  }
  it('reads the seed suffix', () => {
    const t = Date.UTC(2026, 2, 11, 2)
    expect(seedSpec('n@644,wren,2026-03-11T02:00')).toEqual({ path: 'n', mode: 0o644, owner: 'wren', time: t })
    expect(seedSpec('n@755')).toEqual({ path: 'n', mode: 0o755 })
    expect(seedSpec('d/@wren')).toEqual({ path: 'd/', owner: 'wren' })
    expect(seedSpec('n@2026-03-11')).toEqual({ path: 'n', time: Date.UTC(2026, 2, 11) })
    for (const p of ['plain', 'me@example.com', '@x', 'a@644,?']) expect(seedSpec(p)).toEqual({ path: p })
  })
  it('shows owners and dates like GNU', () => {
    const { run } = setup(files), rows = run('ls -l').split('\n')
    const d = new Date(recent), mon = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), day = String(d.getUTCDate()).padStart(2)
    expect(rows).toContain('-rw-r----- 1 wren wren 6 Mar 11  2020 old.txt')
    expect(rows).toContain(`-rw-r--r-- 1 ana  ana  0 ${mon} ${day} ${iso(recent).slice(11)} new.txt`)
    expect(run('ls -l /home/wren')).toMatch(/-rw-r--r-- 1 wren wren .* a\.txt\ndrwxr-xr-x 2 wren wren 4096 May  6  2021 box\n/)
    expect(run('ls -ld /home /home/ana /home/wren /tmp /var/log /srv/site /srv/site/index.html /srv/other | tr -s " " | cut -d" " -f3,9')).toBe('root /home\nana /home/ana\nwren /home/wren\nroot /srv/other\nana /srv/site\nana /srv/site/index.html\nroot /tmp\nroot /var/log\n')
  })
  it('lets you change only what you may', () => {
    const { sh, run, why } = setup(files), code = (l: string) => { run(l); return sh.last!.code }
    expect(run('touch /home/wren/new')).toBe("touch: cannot touch '/home/wren/new': Permission denied\n")
    expect(why()).toBe('You do not have permission for that on /home/wren/new.')
    expect(code('cat /home/wren/a.txt')).toBe(0); expect(code('cat old.txt')).toBe(1)
    expect(code('echo x > /var/log/x.log')).toBe(1); expect(code('mkdir /srv/new')).toBe(1); expect(code('touch /srv/site/new /tmp/new')).toBe(0)
    expect(run('chmod 644 old.txt')).toBe("chmod: changing permissions of 'old.txt': Operation not permitted\n")
    expect(run('cp /home/wren/a.txt mine; mv old.txt moved; ls -l mine moved | cut -d" " -f3')).toBe('ana\nwren\n')
  })
  it('accepts long options and --help anywhere', () => {
    const { run } = setup({ big: 'xxxxx', 'a.b@2001-01-01': 'x', 'sub/@2002-01-01': null })
    expect(run('ls --help')).toMatch(/^Usage: ls /)
    expect(run('ls sub --help')).toMatch(/^Usage: ls /)
    expect(run('ls -- --help')).toBe("ls: cannot access '--help': No such file or directory\n")
    for (const [long, short] of [['--sort=size', '-S'], ['--sort=time', '-t'], ['--sort=extension', '-X'], ['--sort=none', '-U'], ['--sort=version', '-v'], ['--format=long', '-l'], ['--format=single-column', '-1'], ['--all --human-readable -l', '-alh']]) expect(run(`ls ${long}`), long).toBe(run(`ls ${short}`))
    expect(run('ls -1 --sort=size')).toBe('sub\nbig\na.b\n')
    expect(run('ls --sort=taste')).toContain("ls: invalid argument ‘taste’ for ‘--sort’\nValid arguments are:\n")
  })
})

describe('messages', () => {
  it.each([
    ['cd projcts', 'bash: cd: projcts: No such file or directory\n', 1, 'There is no folder called projcts here.'],
    ['cat nope.txt', 'cat: nope.txt: No such file or directory\n', 1, 'There is no file or folder called nope.txt here.'],
    ['sl', 'sl: command not found\n', 127, 'There is no command called sl. Did you mean ls?'],
    ['qqqqqq', 'qqqqqq: command not found\n', 127, 'There is no command called qqqqqq.'],
    ['rm d', "rm: cannot remove 'd': Is a directory\n", 1, 'd is a folder. rm removes folders only with -r.'],
    ['rmdir d', "rmdir: failed to remove 'd': Directory not empty\n", 1, 'The folder d is not empty.'],
    ['cp d e', "cp: -r not specified; omitting directory 'd'\n", 1, 'd is a folder. cp copies folders only with -r.'],
    ['mkdir d', 'mkdir: cannot create directory ‘d’: File exists\n', 1, 'There is already something called d.'],
    ['mkdir x/y', 'mkdir: cannot create directory ‘x/y’: No such file or directory\n', 1, 'There is no folder called x here, so x/y cannot be made.'],
    ['rm -rf /', "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n", 1, 'rm refused, because that would remove the whole system.'],
    ['for i in 1 2; do echo $i; done', 'gym: "for" loops are not part of this simulated machine yet\n', 2, '"for" loops are not part of this simulated machine yet.'],
    ['sleep 1 &', 'gym: background jobs with & are not part of this simulated machine yet\n', 2, 'Background jobs with & are not part of this simulated machine yet.'],
    ['sed s/a/b/ f', 'gym: `sed` is not part of this simulated machine yet\n', 127, '`sed` is not part of this simulated machine yet.'],
    ['ls | | wc', "bash: syntax error near unexpected token `|'\n", 2, "The shell could not read that line: syntax error near unexpected token `|'."],
    ['grep zzz f', '', 1, 'No line matched the pattern.'],
    ['ls -y', "ls: invalid option -- 'y'\nTry 'ls --help' for more information.\n", 2, 'ls has no option -y.'],
  ])('%s', (line, out, code, why) => {
    const s = setup({ 'd/f': 'x', f: 'x\n' })
    s.run(line)
    expect(s.sh.last).toEqual({ line, code, out }); expect(s.why()).toBe(why)
    expect(s.evs.find(e => e.t === 'run')).toEqual({ t: 'run', cmd: line, code, out })
  })
  it('tells the game, not the screen, about near misses', () => {
    const { run, text, why } = setup()
    expect(run('PWD')).toBe('PWD: command not found\n'); expect(text()).not.toContain('mean')
    expect(why()).toBe('There is no command called PWD. Did you mean pwd?')
    run('echo "$(whoam)"; false'); expect(text()).not.toContain('mean')
  })
  it('marks every line a real machine would not print', () => {
    const { sh } = setup({ 'x.py@755': '#!/usr/bin/python3\n', f: '' }, { programs: { odd: { cases: [{ args: '^a$', out: 'A' }] } } })
    for (const l of ['ls --version', 'ls -Z', 'ls --author', 'git status', 'nano f', 'if true', '(ls)', '{ ls; }', 'echo $((1))', 'echo ${f:-1}', 'cat <<E', 'f() { ls; }', 'a=(1)', 'diff <(ls) f', 'echo a 3>x', 'echo a 3>&1', './x.py', 'odd b', 'rm -r --no-preserve-root /', 'tail -f f', 'find . -regex x', 'nvim f', 'less f f', 'printf -v a b', 'bash -x f']) {
      const r = sh.run(l)
      expect(r.err, l).toMatch(/^gym: .*\n$/); expect(r.code, l).not.toBe(0)
    }
    expect(sh.run('ls --help').out).toMatch(/\ngym: this is a shortened help text; "man ls" has examples\n$/)
    expect(sh.run('which odd; type odd; ls /usr/local/bin').out).toBe('/usr/local/bin/odd\nodd is /usr/local/bin/odd\nodd\n')
  })
  it('never removes / even when told to', () => { const { run, fs } = setup(); run('rm -rf --no-preserve-root /'); expect(fs.exists('/home/ana')).toBe(true) })
  it('does not log out', () => { const { run, sh } = setup(); expect(run('exit')).toMatch(/^gym: /); expect(sh.done).toBe(false) })
})

describe('programs', () => {
  const programs = { deploy: { about: 'Usage: deploy [target]', cases: [
    { args: '^prod$', file: 'app.conf', matches: '^port = 80$', out: 'live', writes: { 'logs/out.txt': 'done\n' } },
    { args: '^prod$', out: 'port is wrong', code: 3 },
    { args: '^$', out: 'nothing given\n' },
  ] } }
  it('takes the first case that matches', () => {
    const { sh, run, read, why } = setup({ 'app.conf': 'port = 81\n', 'bin/deploy@755': '', 'locked/deploy': '' }, { programs })
    expect(run('deploy')).toBe('nothing given\n')
    expect(run('deploy prod')).toBe('port is wrong\n'); expect(sh.last!.code).toBe(3); expect(why()).toBeTruthy()
    run('echo "port = 80" > app.conf; cd bin')
    expect(run('./deploy prod | cat')).toBe('live\n'); expect(read('logs/out.txt')).toBe('done\n')
    expect(run('~/bin/deploy')).toBe('nothing given\n')
    expect(run('./nope')).toBe('bash: ./nope: No such file or directory\n')
    expect(run('~/locked/deploy')).toBe('bash: /home/ana/locked/deploy: Permission denied\n'); expect(sh.last!.code).toBe(126)
  })
})

describe('Ubuntu details', () => {
  it('has the usual aliases, paths and fixed facts', () => {
    const { run } = setup()
    expect(run('type ls cd cat')).toBe("ls is aliased to `ls --color=auto'\ncd is a shell builtin\ncat is /usr/bin/cat\n")
    expect(run('which ls')).toBe('/usr/bin/ls\n'); expect(run('whoami; hostname')).toBe('ana\ngym\n')
    expect(run('id')).toBe('uid=1000(ana) gid=1000(ana) groups=1000(ana)\n')
    expect(run('uname -a')).toMatch(/^Linux gym 6\.\d+\.\d+-\d+-generic .* x86_64 GNU\/Linux\n$/)
    expect(run('df -h')).toMatch(/^Filesystem +Size +Used +Avail +Use% Mounted on\n/)
    expect(run('uptime')).toMatch(/^ \d\d:\d\d:\d\d up 3 days,  4:05,  1 user,  load average: [\d., ]+\n$/)
    expect(run('date')).toMatch(/^\w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d UTC \d{4}\n$/)
    run("alias hi='echo hello '"); expect(run('hi ana')).toBe('hello ana\n'); run('unalias hi'); expect(run('hi')).toContain('command not found')
  })
  it('formats sizes and details', () => {
    const { run } = setup({ big: 'x'.repeat(1500), 'd/f': 'x'.repeat(5000) })
    expect(run('ls -lh big')).toMatch(/ 1\.5K /); expect(run('du -h d')).toBe('12K\td\n'); expect(run('du -sh d big')).toBe('12K\td\n4.0K\tbig\n')
    expect(run('ls -l')).toMatch(/^total 8\n/)
    expect(run('stat big')).toMatch(/^ {2}File: big\n {2}Size: 1500 {6}\tBlocks: 8 {10}IO Block: 4096 {3}regular file\n/)
    expect(run('tree d')).toBe('d\n└── f\n\n1 directory, 1 file\n')
  })
})
describe('deleting with -i', () => {
  it('never removes a folder that still holds a file the learner kept', () => {
    const { type, fs } = setup({ 'd/keep.txt': 'precious' })
    type('rm -ri d<CR>y<CR>n<CR>y<CR>')
    expect(fs.read('/home/ana/d/keep.txt')).toBe('precious')
  })
})
describe('--version', () => {
  it('names the real tool, works behind the ls alias, and says it is simulated', () => {
    const { run } = setup()
    expect(run('ls --version')).toMatch(/^ls \(GNU coreutils\) 9\.4\ngym: simulated/); expect(run('grep --version')).toMatch(/^grep \(GNU grep\) 3\.11\n/)
  })
})
