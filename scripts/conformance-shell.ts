/**
 * Runs the same command lines in real bash and in the simulator and compares output, exit code and the files left behind.
 * Every real run happens in its own fresh temp folder, which is also HOME. Cases must only touch paths inside it.
 * On a system without GNU tools (macOS), cases marked `gnu` are skipped.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Fs } from '../src/sim/fs.ts'
import type { FNode } from '../src/sim/fs.ts'
import { Shell } from '../src/sim/shell/shell.ts'

type Tree = Record<string, string | null>
interface Case { run: string; files: Tree; gnu?: boolean; needs?: string; locale?: string }

const BASE: Tree = {
  'notes.txt': 'buy milk\ncall ana\nfix the roof\n',
  'fruit.txt': 'pear\napple\nfig\napple\nbanana\npear\napple\n',
  'nums.txt': '10\n9\n2\n33\n1\n9\n',
  'people.csv': 'name,age,city\nAna,31,Oslo\nBo,9,Rome\nCy,27,Oslo\n',
  'app.log': '2026-01-02 INFO start\n2026-01-02 ERROR disk full\n2026-01-03 info retry\n2026-01-03 WARN slow disk\n2026-01-04 ERROR disk gone\n2026-01-04 INFO stop\n',
  'my file.txt': 'spaces\n',
  '.hidden': 'secret\n',
  'docs/a.md': '# A\n', 'docs/b.md': '# B\ntext\n', 'docs/deep/c.md': '# C\n', 'docs/.draft': 'x\n',
  'empty/': null, 'zero': '',
  'run.sh@755': '#!/bin/bash\necho "hi $1, $# args"\nexit 3\n',
}
const LINKS: Tree = { 'a.txt': 'a\n', 'dir/in.txt': 'in\n', 'soft -> a.txt': null, 'dirlink -> dir': null, 'broken -> nowhere': null }
const TIMES: Tree = { 'old%2001-02-03': 'o', 'mid%2010-05-06': 'mmmm', 'new%2020-07-08': 'nn', '.dot%2015-01-01': 'd' }
const MODES: Tree = { 'plain': 'p\n', 'tool@755': 'echo tool\n', 'locked@000': 'no\n', 'ro@444': 'ro\n', 'd/x@600': 'x\n', 'd/sub@700': 's\n' }
const NAMES: Tree = { 'a1': '', 'a2': '', 'b1': '', 'B2': '', 'x-y': '', 'x y': '', '[z]': '', 'star*': '', '.h1': '' }

const set = (files: Tree, runs: string[], o: Partial<Case> = {}): Case[] => runs.map(run => ({ run, files, ...o }))

const CASES: Case[] = [
  // the shell language: quoting, variables, expansion
  ...set(BASE, [
    'echo hello   world', "echo 'a  b' \"c  d\" e\\ \\ f", 'echo "it\'s" \'say "hi"\'', 'echo a"b"\'c\'d', 'echo "a\\$b \\"q\\" \\n"', "echo 'single $HOME'", 'echo \\$HOME', 'echo "$HOME" ~ ~/docs',
    'x=5; echo $x "$x" \'$x\' ${x}y $xy.', 'x="a   b"; echo $x; echo "$x"', 'x=1 y=2; echo $x$y', 'echo "[$nope]" [$nope]', 'x=a; x+=b; echo $x', 'X=1 env | grep ^X=', 'X=1; env | grep ^X=; echo $?',
    'export X=1; env | grep ^X=', 'export X; X=2; env | grep ^X=', 'X=5; unset X; echo "[$X]"', 'X=1 true; echo "[$X]"', 'echo $(echo hi) "$(echo "a  b")"', 'echo $(echo "a  b")', 'x=$(cat notes.txt); echo "$x"', 'echo $(cat notes.txt)',
    'echo `echo old style`', 'echo "$(printf \'a\\n\\n\\n\')"end', 'echo $(echo $(echo deep))', 'false; echo $?', 'true; echo $?', 'x=$(false); echo $?', 'x=$(exit 4); echo $?', 'nosuchcommand; echo $?', './docs; echo $?', './notes.txt; echo $?', './nope; echo $?',
    './run.sh bob', './run.sh bob joe; echo $?', 'bash run.sh x; echo "code $?"', 'PATH=$HOME:$PATH; run.sh me', 'echo a{b,c}d', 'echo {1..5} {5..1} {a..e}', 'echo {01..10}', 'echo {1..10..3} {10..1..4}', 'echo {a,b}{1,2}', 'echo {a,{b,c}d}e', 'echo {a} {} {a,b', 'echo "{a,b}" \\{a,b}', 'echo {a,b}.txt pre{,fix}', 'x=q; echo {$x,$x$x}', 'echo {-2..2}',
    'echo *', 'echo *.txt', 'echo .*[a-z]', 'echo */', 'echo docs/*', 'echo docs/*/*.md', 'echo */*.md', 'echo [fn]*', 'echo [!a-n]*', 'echo [^a-n]*', 'echo ?????', 'echo *.nope', 'echo "*.txt" \\*.txt', 'x="*.txt"; echo $x; echo "$x"', 'echo ~/*.csv', 'echo ./*.csv', 'echo my*', 'echo [[:upper:]]* [[:lower:]]?[!t]*', 'echo *e*t*',
    'echo one; echo two', 'true && echo yes', 'false && echo no', 'false || echo plan b', 'true || echo no', 'false && echo a || echo b', 'true && false || echo c', 'echo a && false; echo b', '! true; echo $?', '! false && echo ok', 'echo hi # comment', 'echo hi#not "# no" \\# no', 'echo one\necho two', 'echo a \\\n b', ';', 'echo a | | cat', '', '# only a comment',
    "echo $'a\\tb\\nc\\x41'", 'echo "$"', 'echo $', 'echo a$', 'echo "a\nb"', 'IFS=,; x=a,b,,c; echo $x', 'x="-n hi"; echo $x', 'echo "${HOME}/x"', 'echo "a" "" "b"', 'x=""; echo a $x b', 'echo ~nobodyhere', 'x=~/docs; echo $x', 'echo x=~', 'bash -c \'echo $0 $1 $#\' me one two', 'echo "$#"',
  ]),
  // redirection and pipes
  ...set(BASE, [
    'echo new > out.txt; cat out.txt', 'echo more >> notes.txt; cat notes.txt', 'echo a >b; echo c>>b; cat b', 'cat < notes.txt', 'cat <notes.txt | wc -l | tr -d " "', '> empty.txt',
    'ls nope 2>/dev/null || echo failed', 'cat nope &> /dev/null; echo $?', 'cat nope 2> /dev/null > out; echo $?', 'cat notes.txt nope > both.txt 2>/dev/null; cat both.txt', 'echo x > docs; echo $?', 'echo x > no/where; echo $?', 'cat < nope; echo $?', 'sort < fruit.txt > sorted.txt', 'sort fruit.txt > fruit.txt; cat fruit.txt', 'echo err >&2', 'echo err 2>/dev/null >&2', 'echo a 2>&1 | cat', 'cat <<< "here string"', 'x=5; cat <<< $x', '> a > b echo hi; cat b', 'echo "a b" > "my out.txt"; cat my\\ out.txt', 'echo hi > ~/home.txt; cat home.txt',
    'cat fruit.txt | sort | uniq', 'echo a | cat | cat | cat', 'false | true; echo $?', 'true | false; echo $?', 'cd docs | true; pwd', 'x=1 | true; echo "[$x]"', 'echo a |\ncat', 'ls nope |& wc -l | tr -d " "', 'echo hi | tee a.txt b.txt; cat a.txt b.txt', 'echo hi | tee -a notes.txt > /dev/null; cat notes.txt', 'echo one > f; echo two | tee f | cat; cat f', 'echo hi 1>o.txt; cat o.txt', 'echo 2 > two; cat two', 'echo a2>two; cat two', 'x=f.txt; echo hi > $x; cat f.txt', 'echo hi > *.nope; ls *.nope', 'echo hi > {a,b}; echo $?',
  ]),
  // moving around
  ...set(BASE, [
    'pwd', 'cd docs; pwd', 'cd docs/deep; cd ..; pwd', 'cd docs; cd; pwd', 'cd docs; cd -', 'cd docs; cd ~; pwd', 'cd -; echo $?', 'cd nope; echo $?', 'cd notes.txt; echo $?', 'cd a b || echo failed', 'cd docs && echo $PWD $OLDPWD', 'cd ./docs/../docs//deep/; pwd', 'cd docs; echo *', 'cd docs; cat ../notes.txt', 'cd "my file.txt"; echo $?', 'cd nope/..; echo $?', 'cd docs; $(cd deep); pwd', 'cd ""; pwd',
  ]),
  ...set(LINKS, ['cd dirlink; pwd', 'cd dirlink; pwd -P', 'cd -P dirlink; pwd', 'cd dirlink; cd ..; pwd', 'cat soft', 'cat broken; echo $?', 'cat dirlink/in.txt', 'echo *', 'echo dirlink/*', 'rm soft; cat a.txt', 'rm dirlink; ls', 'rm -r dirlink; cat dir/in.txt', 'echo new > soft; cat a.txt', 'echo new > broken; cat nowhere', 'readlink soft broken', 'readlink a.txt; echo $?', 'mv soft moved', 'cp soft copy', 'cp -R dir copy', 'find . -type l | sort', 'ls dirlink', 'ls -d dirlink', 'ln -s a.txt soft2', 'ln -s a.txt soft; echo $?', 'ln -sf dir/in.txt soft', 'ln a.txt hard; echo more >> hard; cat a.txt', 'ln nope hard; echo $?', 'ln -s ../a.txt dir/up; cat dir/up', 'ln -s a.txt dir', 'ln dir hard; echo $?', 'rm -rf dir; cat dirlink/in.txt; echo $?', 'echo so*']),
  // listing
  ...set(BASE, [
    'ls', 'ls -a', 'ls -A', 'ls -1', 'ls docs', 'ls -a docs', 'ls docs empty', 'ls notes.txt docs', 'ls nope; echo ok', 'ls notes.txt zero', 'ls -d docs', 'ls -d */', 'ls -d .', 'ls -r', 'ls empty', 'ls -F', 'ls -S *.txt', 'ls docs/', 'ls docs/a.md', 'ls | wc -l | tr -d " "', 'ls *.txt', 'ls -p', 'ls -l | grep -c txt', 'ls -ld docs | cut -c1-10', 'ls -l run.sh | cut -c1-10', 'ls "my file.txt"',
  ]),
  ...set(BASE, ['ls nope 2>/dev/null', 'ls nope 2> err.txt; echo $?', 'ls nope > all.txt 2>&1; wc -l < all.txt | tr -d " "', 'ls nope &> /dev/null; echo $?', 'ls -R', 'ls -R docs', 'ls -aR docs', 'mkdir; echo $?', 'cp notes.txt; echo $?', 'mv notes.txt; echo $?', 'rm; echo $?', 'cat -n notes.txt fruit.txt', 'sort -o fruit.txt fruit.txt; cat fruit.txt', 'find . -size +100c | sort', 'seq 5 1', 'seq 0.5 0.5 2', 'seq 1 0.25 2', 'ls nope docs 2>/dev/null', 'ls docs -a', 'ls --all', 'ls -Z2 2>/dev/null; echo $?', 'ls --bogus 2>/dev/null', 'ls -X', 'ls --classify', 'ls --reverse docs', 'ls -l notes.txt | cut -d" " -f1,2,5', 'ls -lh notes.txt | tr -s " " | cut -d" " -f5', 'ls -Q', 'ls -C | head -n 1', 'ls -C', 'ls -x', 'ls nope 2>&1', 'ls --hlep 2>&1', 'ls -y 2>&1', 'ls -C --color=never docs'], { gnu: true }),
  ...set(TIMES, ['ls -t', 'ls -tr', 'ls -S', 'ls -Sr', 'ls -at | grep -v "^\\.\\.*$"', 'find . -newer mid | sort', 'find . -type f -mtime +1000 | sort', 'find . -type f -mtime -1', 'touch old; ls -t | head -n 1', 'touch -r new old; ls -t old mid', 'cp -p old copy; ls -t', 'ls -l mid | tr -s " " | cut -d" " -f5-9']),
  ...set(TIMES, ['ls -l --time-style=long-iso old 2>/dev/null | wc -l | grep -c 1', 'ls -l old mid new | tr -s " " | cut -d" " -f5-9', 'stat -c "%n %s %a %F %y" old mid', 'stat -c %Y new', 'touch -d 2030-01-01 mid; ls -t | head -n 1', 'touch -d "2005-01-01 10:20:30" x; stat -c %y x', 'date -d 2026-01-31 "+%A %d %B %Y %j"', 'date -d @0 +%F', 'date -d "2024-02-29 13:05" "+%I:%M %p %V %u %e"', 'touch -t 202001020304 x; stat -c %y x'], { gnu: true }),
  ...set(MODES, ['cat plain tool', './tool', './plain; echo $?', 'chmod +x plain; ./plain', 'chmod 600 plain', 'chmod 755 plain d', 'chmod u+x,go-r plain', 'chmod a=r plain', 'chmod go= tool', 'chmod -x tool; ./tool; echo $?', 'chmod u=rwx,g=rx,o= plain', 'chmod -R go-rwx d', 'chmod -R a+X d', 'chmod g=u plain', 'chmod nope plain 2>/dev/null; echo $?', 'chmod 644 nofile 2>/dev/null; echo $?', 'chmod o+w plain', 'chmod ug+w,o-r plain', 'chmod 0700 d', 'find d plain tool -perm 755 | sort', 'find . -perm -100 -type f | sort', 'rm -f ro', 'chmod 555 d; touch d/new; echo $?; chmod 755 d', 'cp tool tool2', 'mkdir -m 700 private', 'chmod 1755 d']),
  // needs a normal user: root may read everything
  ...set(MODES, ['cat locked; echo $?', 'echo x > ro; echo $?', 'cat ro; echo x >> ro; cat ro', 'chmod 000 d; ls d 2>/dev/null || echo failed; chmod 755 d', 'chmod 000 d; echo d/*; chmod 755 d', 'chmod 644 d; cat d/x; echo $?; chmod 755 d', 'cd d; chmod 000 .; cd ..; cd d; echo $?; chmod 755 d'], process.getuid?.() === 0 ? { needs: 'a-normal-user' } : {}),
  ...set(MODES, ['chmod -v 600 plain tool', 'chmod -c 644 plain tool', 'stat -c "%a %A" plain tool d', 'chmod u+x plain; stat -c %A plain', 'chmod 2>&1', 'chmod +x 2>&1', 'chmod zzz plain 2>&1', 'chmod +x nofile 2>&1'], { gnu: true }),
  // making, copying, moving, removing
  ...set(BASE, [
    'mkdir new', 'mkdir a b "c d"', 'mkdir docs; echo $?', 'mkdir x/y/z; echo $?', 'mkdir -p x/y/z docs', 'mkdir -p notes.txt; echo $?', 'mkdir {jan,feb}/; ls -d *b', 'rmdir empty', 'rmdir docs; echo $?', 'rmdir nope; echo $?', 'rmdir notes.txt; echo $?', 'mkdir -p p/q/r; rmdir -p p/q/r', 'touch a b c', 'touch notes.txt; cat notes.txt', 'touch no/file; echo $?', 'touch -c ghost', 'touch "with space" \'q"uote\'', 'touch {1..3}.txt',
    'cp notes.txt copy.txt', 'cp notes.txt docs', 'cp notes.txt docs/', 'cp notes.txt fruit.txt docs', 'cp notes.txt docs/other.md', 'cp notes.txt fruit.txt', 'cp docs new; echo $?', 'cp -r docs new', 'cp -r docs empty', 'cp -R docs new; echo x > new/a.md; cat docs/a.md', 'cp nope x; echo $?', 'cp notes.txt no/where; echo $?', 'cp notes.txt fruit.txt nums.txt; echo $?', 'cp notes.txt notes.txt; echo $?', 'cp *.txt empty', 'cp run.sh tool.sh', 'cp -n notes.txt fruit.txt; cat fruit.txt', 'cp nope notes.txt docs; echo $?; ls docs', 'cp "my file.txt" docs/.', 'echo n | cp -i notes.txt fruit.txt 2>/dev/null; cat fruit.txt', 'echo y | cp -i notes.txt fruit.txt 2>/dev/null; cat fruit.txt', 'cp -r docs/deep .',
    'mv notes.txt renamed.txt', 'mv notes.txt docs', 'mv notes.txt fruit.txt docs', 'mv docs archive', 'mv docs empty', 'mv notes.txt fruit.txt', 'mv nope x; echo $?', 'mv notes.txt no/where; echo $?', 'mv docs docs/deep; echo $?', 'mv docs notes.txt; echo $?', 'mv notes.txt fruit.txt zero; echo $?', 'mv -n notes.txt fruit.txt; cat fruit.txt', 'mv docs/* .', 'mv docs/deep/c.md .; ls docs/deep', 'echo y | mv -i notes.txt fruit.txt 2>/dev/null; cat fruit.txt', 'echo n | mv -i notes.txt fruit.txt 2>/dev/null; cat notes.txt', 'mv .hidden shown', 'mv "my file.txt" my_file.txt',
    'rm notes.txt', 'rm notes.txt fruit.txt', 'rm *.txt', 'rm nope; echo $?', 'rm -f nope; echo $?', 'rm docs; echo $?', 'rm -r docs', 'rm -rf docs nope', 'rm -r empty', 'rm -d empty', 'rm -d docs; echo $?', 'rm -f; echo $?', 'rm nope notes.txt; echo $?', 'echo y | rm -i notes.txt 2>/dev/null', 'echo n | rm -i notes.txt 2>/dev/null', 'printf "y\\nn\\n" | rm -i notes.txt fruit.txt 2>/dev/null', 'touch -- -odd; rm -- -odd; ls', 'touch ./-odd; rm ./-odd', 'rm -r docs/*', 'rm -r .; echo $?', 'rm "my file.txt"', 'rm my file.txt; echo $?',
  ]),
  ...set(BASE, [
    'cp -v notes.txt copy.txt', 'cp -rv docs new | sort', 'mv -v notes.txt docs', 'rm -v notes.txt', 'rm -rv docs/deep', 'mkdir -v new', 'mkdir -pv a/b/c', 'rmdir -v empty', 'ln -sv notes.txt l', 'ln -v notes.txt l', 'rm docs 2>&1', 'rm nope 2>&1', 'rm 2>&1', 'cp docs x 2>&1', 'cp nope x 2>&1', 'cp notes.txt 2>&1', 'cp a b nodir 2>&1', 'cp notes.txt fruit.txt zero 2>&1', 'cp -r docs docs/in 2>&1', 'mv nope x 2>&1', 'mv docs docs/deep 2>&1', 'mv notes.txt notes.txt 2>&1', 'mkdir docs 2>&1', 'mkdir x/y 2>&1', 'mkdir 2>&1', 'rmdir docs 2>&1', 'touch x/y 2>&1', 'cat nope docs 2>&1', 'echo y | rm -ri docs/deep 2>&1', 'printf "y\\nn\\ny\\n" | rm -ri docs/deep 2>&1', 'mkdir -p x/sub; touch x/sub/f; printf "y\\nn\\nn\\n" | rm -ri x 2>&1', 'mkdir -p x/sub; touch x/sub/f; printf "y\\ny\\nn\\nn\\nn\\n" | rm -ri x 2>&1', 'echo n | cp -i notes.txt fruit.txt 2>&1', 'echo y | mv -i notes.txt fruit.txt 2>&1', 'rm -r . 2>&1', 'cp notes.txt x/ 2>&1', 'cp -r docs/ new', 'rm -z 2>&1', 'ln -s notes.txt fruit.txt 2>&1', 'ln nope x 2>&1', 'ln docs x 2>&1', "touch \"it's\"; rm -v \"it's\"", 'rmdir -p docs/deep 2>&1', 'mv -t 2>/dev/null; echo $?', 'echo x | tee docs 2>&1',
  ], { gnu: true }),
  // reading text
  ...set(BASE, [
    'cat notes.txt', 'cat notes.txt fruit.txt', 'cat nope notes.txt; echo $?', 'cat docs; echo $?', 'cat -n notes.txt', 'printf "a\\n\\n\\nb\\n" | cat -b', 'printf "a\\n\\n\\nb\\n" | cat -s', 'printf "a\\tb\\n" | cat -e', 'printf "a\\tb\\n" | cat -t', 'echo hi | cat - notes.txt', 'printf "no newline" | cat - notes.txt',
    'head -n 2 fruit.txt', 'head -2 fruit.txt', 'head -n 1 notes.txt fruit.txt', 'seq 20 | head', 'seq 20 | tail', 'seq 20 | tail -n 3', 'seq 20 | tail -3', 'seq 20 | tail -n +18', 'head -c 5 notes.txt', 'tail -c 5 notes.txt', 'seq 20 | head -n 12 | tail -n 2', 'head nope; echo $?', 'head -n 100 notes.txt', 'tail -n 1 notes.txt fruit.txt', 'printf "a\\nb" | tail -n 1', 'printf "a\\nb" | head -n 5',
    'wc -l < notes.txt | tr -d " "', 'wc notes.txt | tr -s " "', 'wc -w notes.txt | tr -d " "', 'printf "no newline" | wc -l | tr -d " "', 'printf "å" | wc -c | tr -d " "', 'printf "å" | wc -m | tr -d " "', 'wc nope; echo $?', 'cat /dev/null | wc -c | tr -d " "',
    'sort fruit.txt', 'sort -r fruit.txt', 'sort -u fruit.txt', 'sort nums.txt', 'sort -n nums.txt', 'sort -rn nums.txt', 'sort -nu nums.txt', 'sort -t, -k2 people.csv', 'sort -t, -k2,2n people.csv', 'sort -t, -k3,3 -k2,2nr people.csv', 'sort -t , -k 3 people.csv', 'printf "b 2\\na 10\\nc 1\\n" | sort -k2', 'printf "b 2\\na 10\\nc 1\\n" | sort -k2n', 'printf "b  2\\na 1\\nc   1\\n" | sort -k2', 'printf "b  2\\na 1\\nc   1\\n" | sort -k2b', 'printf "1K\\n2M\\n3\\n1G\\n" | sort -h', 'sort fruit.txt nums.txt', 'sort nope; echo $?', 'sort -o out.txt fruit.txt; cat out.txt', 'printf "b\\nA\\na\\nB\\n" | sort', 'printf "b\\nA\\na\\nB\\n" | sort -f', 'printf "b 1\\na 1\\n" | sort -s -k2', 'printf "b" | sort', 'printf -- "-1\\n3\\n-10\\n0.5\\n" | sort -n', 'sort -c fruit.txt; echo $?', 'printf "x10\\nx9\\n" | sort -k1.2n',
    'uniq fruit.txt', 'sort fruit.txt | uniq', 'sort fruit.txt | uniq -d', 'sort fruit.txt | uniq -u', 'printf "a\\na\\nA\\n" | uniq -i', 'sort fruit.txt | uniq -c | tr -s " "', 'sort fruit.txt | uniq -c | sort -rn | head -n 1 | tr -s " "', 'uniq fruit.txt out; cat out',
    'cut -d, -f2 people.csv', 'cut -d, -f1,3 people.csv', 'cut -d , -f 2- people.csv', 'cut -d, -f-2 people.csv', 'cut -c1-3 notes.txt', 'cut -c 2 notes.txt', 'cut -c5- notes.txt', 'cut -d, -f3,1 people.csv', 'cut -f2 people.csv', 'cut -d, -s -f2 notes.txt people.csv', 'cut -d" " -f2 notes.txt', 'cut -f1 2>/dev/null < people.csv', 'cut people.csv 2>/dev/null; echo $?', 'printf "a\\tb\\tc\\n" | cut -f2', 'cut -d, -f9 people.csv', 'cut -b1-4 notes.txt',
    'tr a-z A-Z < notes.txt', 'tr -d aeiou < notes.txt', 'echo "a   b" | tr -s " "', 'echo hello | tr el ip', 'echo hello | tr -d l', "echo 'a,b' | tr , '\\n'", 'echo abc123 | tr -cd 0-9', "echo Hi | tr '[:lower:]' '[:upper:]'", 'echo aabbcc | tr -s ab', 'echo aabbcc | tr -s a-c x', 'echo hello | tr a-y b-z', 'echo "a b" | tr " " "\\n" | sort -r', 'echo hello | tr -c "a-z\\n" x',
  ]),
  ...set(BASE, [
    'wc notes.txt', 'wc -l *.txt', 'wc notes.txt fruit.txt', 'wc -l < notes.txt', 'cat notes.txt | wc', 'wc docs 2>/dev/null', 'wc notes.txt nope 2>&1', 'wc -lc notes.txt', 'wc -L notes.txt', 'wc -', 'uniq -c fruit.txt', 'sort fruit.txt | uniq -c | sort -rn', 'cat -A people.csv', 'printf "a\\tb\\n\\x01" | cat -A', 'cat -E notes.txt', 'tac notes.txt', 'tac notes.txt nums.txt', 'printf "a\\nb" | tac', 'head -n -2 fruit.txt', 'head -c -5 notes.txt', 'head -qn1 notes.txt nums.txt', 'head -v -n1 notes.txt', 'head nope notes.txt 2>&1', 'head docs 2>&1', 'tail nope 2>&1', 'tail -q -n1 notes.txt nums.txt', 'cut -d, -f1,3 --output-delimiter=" - " people.csv', 'cut -d, --complement -f2 people.csv', 'cut -c1-2,4 --output-delimiter=_ nums.txt people.csv', 'cut notes.txt 2>&1', 'cut -d xx -f1 notes.txt 2>&1', 'sort nope 2>&1', 'sort -k0 nums.txt 2>/dev/null; echo $?', 'printf "v1.10\\nv1.9\\nv1.2\\n" | sort -V', 'sort -c fruit.txt 2>&1', 'tr a 2>&1', 'tr 2>&1', 'tr -d a b 2>&1', 'echo hello | tr -t lo x', 'head -n x notes.txt 2>&1', 'uniq a b c 2>&1', 'seq 3 | tac | sort -n -s', 'cat --number notes.txt', 'head --lines=1 notes.txt', 'sort --reverse --numeric-sort nums.txt', 'sort --key=2,2 --field-separator=, people.csv',
  ], { gnu: true }),
  // searching
  ...set(BASE, [
    'grep disk app.log', 'grep -i info app.log', 'grep -v INFO app.log', 'grep -n ERROR app.log', 'grep -c disk app.log', 'grep disk app.log notes.txt', 'grep a notes.txt fruit.txt', 'grep -h a notes.txt fruit.txt', 'grep -H milk notes.txt', 'grep -l a *.txt', 'grep -L apple *.txt; true', 'grep nothing notes.txt; echo $?', 'grep x nope; echo $?', 'grep -s x nope; echo $?', 'grep -q disk app.log; echo $?', 'grep -w disk app.log', 'grep -w is app.log; echo $?', 'grep -o "disk [a-z]*" app.log', 'grep -on a fruit.txt', 'grep "^2026-01-03" app.log', 'grep "stop$" app.log', 'grep -E "WARN|ERROR" app.log', 'grep "WARN\\|ERROR" app.log', 'egrep "s(low|tart)" app.log 2>/dev/null', 'grep -E "ap+le" fruit.txt', 'grep "ap\\{2\\}le" fruit.txt', 'grep -E "^.{3,4}$" fruit.txt', 'grep "a*pp" fruit.txt', 'grep "[0-9][0-9]" nums.txt', 'grep -x 9 nums.txt', 'grep -F "a.txt" notes.txt; echo $?', 'grep "[[:upper:]]\\{4\\}" app.log', 'grep -A1 WARN app.log', 'grep -B1 WARN app.log', 'grep -C1 WARN app.log', 'grep -A1 ERROR app.log', 'grep -n -A1 ERROR app.log', 'grep -m1 ERROR app.log', 'grep -e WARN -e start app.log', 'grep -vn a fruit.txt', 'grep -vc a fruit.txt', 'grep -c zzz notes.txt fruit.txt', 'grep -r "#" docs | sort', 'grep -rn text . | sort', 'grep -rl "#" docs | sort', 'grep -r --include="a*" "#" docs', 'cat app.log | grep disk | grep -v full', 'grep; echo $?', 'grep "" notes.txt', 'grep "." zero; echo $?', 'grep "i*" nums.txt', 'grep "a.p" fruit.txt', 'grep "\\." people.csv; echo $?', 'grep -E "(a)(p)\\2" fruit.txt', 'grep -i "ERROR.*disk" app.log', 'ls | grep txt', 'grep -n "" notes.txt', 'grep -ci info app.log', 'echo "a.b" | grep -F .', 'echo "a+b" | grep "a+b"', 'echo "tel: 555-1234" | grep -oE "[0-9]+"', 'grep milk < notes.txt', 'grep -H milk < notes.txt | wc -l | tr -d " "',
    'find . | sort', 'find docs | sort', 'find . -name "*.md" | sort', 'find . -type d | sort', 'find . -type f -name "*.txt" | sort', 'find . -maxdepth 1 -type f | sort', 'find . -maxdepth 1 | sort', 'find . -iname "NOTES*"', 'find . -empty | sort', 'find . -type f -empty', 'find . -type f -size +100c | sort', 'find . -size -2c | sort', 'find nope; echo $?', 'find . -name "*.md" -o -name "*.csv" | sort', 'find . ! -name "*.txt" -type f | sort', 'find . \\( -name a.md -o -name b.md \\) -print | sort', 'find docs empty -type d | sort', 'find . -path "./docs/*" -name "*.md" | sort', 'find . -name "*.md" -exec cat {} \\;  | sort', 'find docs -name "*.md" -exec echo {} + | wc -l | tr -d " "', 'find . -name "*.txt" -delete', 'find . -mindepth 2 | sort', 'find . -name ".*" -type f | sort', 'find . -name notes.txt -type d', 'find ~ -name notes.txt', 'find docs/ -name a.md', 'find . -type f -exec grep -l "#" {} \\; | sort', 'find . -not -name "*.*" | sort', 'find . -name docs -prune -o -type f -print | sort',
  ]),
  ...set(BASE, [
    'grep x nope 2>&1', 'grep x docs 2>&1', 'grep -r disk', 'grep -rc "#" docs | sort', 'grep "\\bdisk\\b" app.log', 'grep "\\<s" app.log', 'grep -E "\\w+" -o nums.txt', 'grep -o "[[:alpha:]]*" nums.txt; echo $?', 'grep -2 WARN app.log', 'grep --color=always -c disk app.log', 'grep --ignore-case --count info app.log', 'grep -Z 2>/dev/null; echo $?', 'grep "a\\+p" fruit.txt', 'grep "ba\\?n" fruit.txt', 'grep -B1 -A1 -n disk app.log', 'grep -A1 a notes.txt fruit.txt',
    'find nope 2>&1', 'find . -name 2>&1', 'find . -bogus 2>&1', 'find -name "*.csv"', 'find . -size +0 -type f -name "z*"', 'find . -size 1k -name "*.txt" | sort', 'find . -type f -size -1k', 'find . -type x 2>&1', 'find . -name notes.txt fruit.txt 2>&1', 'find . -maxdepth x 2>/dev/null; echo $?', 'find . -name zero -print -print',
    'stat -c "%n %s %F" notes.txt zero docs', 'stat -c %h notes.txt', 'stat nope 2>&1', 'realpath docs/../notes.txt', 'realpath nope/x 2>&1', 'realpath -m nope/../x', 'du -b notes.txt', 'du -sh --apparent-size docs 2>/dev/null | wc -l | grep -c 1', 'readlink -f docs/../notes.txt',
  ], { gnu: true }),
  ...set(BASE, ['tree', 'tree docs', 'tree -a docs', 'tree -d', 'tree -L 1', 'tree -F docs', 'tree -f docs', 'tree --noreport docs', 'tree -I docs', 'tree -P "*.md" docs', 'tree --dirsfirst docs', 'tree nope > /dev/null', 'tree empty | head -n 1'], { needs: 'tree' }),
  ...set(BASE, ['file notes.txt', 'file docs zero', 'file run.sh notes.txt', 'file nope', 'file -b notes.txt', 'file people.csv'], { needs: 'file', gnu: true }),
  // small tools
  ...set(BASE, [
    'echo -n hi', 'echo -e "a\\tb\\nc"', 'echo "a\\tb"', 'echo -e "a\\\\b \\x41 \\0101 \\cgone"', 'echo -en "x\\n"', 'echo -E "a\\n"', 'echo -x -n', 'echo -', 'echo --', 'echo --help', 'printf hi', 'printf "%s\\n" a b c', 'printf "%d-%s\\n" 1 x 2 y', 'printf "%5s|%-5s|%05d\\n" ab cd 42', 'printf "%.2f %x %o %%\\n" 3.14159 255 8', 'printf "%s %s\\n" a', 'printf "%d\\n" abc; echo $?', 'printf "a\\tb\\n"', "printf '%b\\n' 'x\\ty'", 'printf "%c%c\\n" hello world', 'printf "%+d % d\\n" 5 7', 'printf "%.3s\\n" abcdef', 'printf "%*d\\n" 6 42', 'printf; echo $?', 'printf "%q\\n" "a b"', 'printf "%e\\n" 12345.678', 'printf "%d\\n" 0x1f 017 "\'A"', 'printf "no args %s|\\n"', 'printf "%z\\n" 1; echo $?',
    'basename /a/b/c.txt', 'basename /a/b/c.txt .txt', 'basename /a/b/', 'basename /', 'dirname /a/b/c', 'dirname file', 'dirname /a', 'dirname a/b/', 'dirname /', 'seq 5', 'seq 2 5', 'seq 1 2 9', 'seq 5 -2 1', 'seq -w 8 11', 'sleep 0; echo done', 'true; false; echo $?', 'type cd', 'type echo', 'type nosuch; echo $?', 'type -t cd', 'type if', 'which nosuch; echo $?', 'env FOO=bar | grep FOO', 'env -i A=1 B=2', 'env -i X=1 /bin/echo hi', 'env FOO=1 printenv FOO', 'printenv NOPE; echo $?', 'X=1; printenv X; echo $?', 'env nosuch; echo $?', 'export "1x=2"; echo $?', 'export A=1 B=2; echo $A$B', 'alias ll="ls -l"; alias ll', 'alias nope; echo $?', 'unalias nope; echo $?', 'alias x=1 y=2; alias', 'source nope; echo $?', 'echo "Y=7; cd docs" > s; source ./s; echo $Y; pwd', 'echo "Y=7; cd docs" > s; bash s; echo "[$Y]"; pwd', 'echo \'echo $1\' > s; . ./s arg', 'exit 3', 'exit; echo no', 'false; exit', 'exit abc', 'date +%Y | grep -c "^20"', 'date +"%%-%n-%t-"', 'unset nope; echo $?', 'uniq nope; echo $?', 'export -p | grep -c HOME=',
  ]),
  ...set(BASE, ['basename -s .txt a.txt b.txt', 'basename -a /x/a /x/b', 'basename 2>&1', 'dirname /a/b c', 'seq 2>&1', 'seq x 2>&1', 'seq -s " " 3', 'seq -s, 1 3', 'seq 1 0 5 2>&1', 'sleep x 2>&1', 'sleep 2>&1', 'echo hi | tee /dev/null', 'env -u HOME | grep -c ^HOME=', 'uname', 'uname -o', 'id -zzz 2>/dev/null; echo $?', 'whoami extra 2>&1', 'date -d nonsense 2>&1', 'mkdir -p a; touch a/{x,y}; ls -1 a | tac', 'which nosuch 2>&1; echo $?', 'env nosuch 2>&1', 'date +%-d | grep -cE "^[1-9]"'], { gnu: true }),
  // names that sort or glob in surprising ways
  ...set(NAMES, ['echo *', 'ls', 'ls -a', 'echo [a-b]*', 'echo [ab]?', 'echo "x y"', 'echo x?y', 'echo \\[z\\]', 'echo [[]z]', 'echo star\\*', 'rm star\\*', 'rm *; echo *', 'for_=1; echo ${for_}', 'echo .h*', 'echo *[0-9]', 'rm a?; ls', 'mv "x y" x-y; ls', 'touch {a,b}{3,4}; ls', 'echo a[13]', 'echo ?[!1]']),
  // dictionary order, as most people see it
  ...set({ ...NAMES, 'A3': '', 'a.b': '', 'ab': '', 'a-b': '', '_u': '', 'Zed': '', 'zoo': '', '10': '', '9': '', 'é': '' }, ['ls', 'ls -a', 'echo *', 'printf "b\\nA\\na\\nB\\n" | sort', 'printf "1-1\\n11\\n1 1\\n" | sort', 'printf "a b\\nab\\na_b\\na.b\\nA b\\n" | sort', 'LC_ALL=C sort <<< "$(ls)"', 'LC_ALL=C; ls', 'printf "b,x\\nB,a\\na,z\\n" | sort -t, -k1,1', 'ls -r'], { gnu: true, locale: 'en_US.UTF-8' }),
  // options written in full, options after operands, and other ways to say the same
  ...set({ ...TIMES, 'a.zip%2011-01-01': 'zzzzzz', 'f10%2012-01-01': '', 'f9%2013-01-01': '', 'sub/%2014-01-01': null }, [
    'ls --sort=size', 'ls --sort=time', 'ls --sort=extension', 'ls --sort=version', 'ls --sort=none | sort', 'ls --sort=time --reverse', 'ls --sort=bogus 2>/dev/null; echo $?', 'ls --version | head -n 1', 'cp --version | head -n 1', 'grep --version | head -n 1', 'find --version | head -n 1', 'sort --sort=bogus 2>/dev/null; echo $?', 'ls -v', 'ls --format=commas', 'ls -m', 'ls --format=single-column', 'ls --group-directories-first', 'ls --ignore="f*"', 'ls -I "f*" -I old', 'ls --hide=old', 'ls --indicator-style=slash', 'ls --file-type', 'ls --width=20 -C',
    'ls --full-time old | cut -d" " -f6-9', 'ls -l --time-style=long-iso old | cut -d" " -f6-8', 'ls -l --time-style=+%Y/%m old | cut -d" " -f6-7', 'ls --help | head -n 1', 'ls old --help | head -n 1', 'ls --color=auto --help | head -n 1', 'ls -- --help 2>/dev/null; echo $?', 'env ls --help | head -n 1', 'head --help -n | head -n 1; true',
  ], { gnu: true }),
  ...set(BASE, [
    'cp -t docs notes.txt zero', 'mv --target-directory=docs notes.txt', 'cp --update=none notes.txt fruit.txt; cat fruit.txt', 'mv --update=none notes.txt fruit.txt; cat fruit.txt', 'echo n | rm -I -r docs 2>&1', 'echo y | rm --interactive=once -r docs 2>/dev/null', 'echo y | rm --interactive=always zero 2>/dev/null', 'rm --interactive=never zero', 'wc -l --total=only notes.txt fruit.txt', 'wc -l --total=always notes.txt', 'wc -l --total=never notes.txt fruit.txt', 'sort --sort=numeric nums.txt', 'cp -i --force notes.txt fruit.txt < /dev/null 2>/dev/null; cat fruit.txt',
    'mkdir --parents --verbose x/y', 'rm --recursive --force docs', 'cp --recursive --verbose docs/deep new', 'head --lines=2 --quiet notes.txt nums.txt', 'tail --lines=+2 notes.txt', 'grep --line-number --ignore-case --extended-regexp "warn|error" app.log', 'grep --after-context=1 WARN app.log', 'wc --lines --words notes.txt', 'touch --date=2020-01-01 --no-create ghost; ls ghost 2>/dev/null; echo $?',
  ], { gnu: true }),
  ...set(BASE, ['printf "a 1\\nb 1\\nc 2\\n" | uniq -f 1', 'printf "xa\\nya\\nzb\\n" | uniq -s 1', 'rm -i zero < /dev/null 2>/dev/null; ls zero']),
  // pipelines people really write
  ...set(BASE, ['cut -d, -f3 people.csv | tail -n +2 | sort | uniq -c | sort -rn | tr -s " "', 'grep ERROR app.log | cut -d" " -f1 | sort -u', 'cat *.txt | tr -s " " "\\n" | sort | uniq -c | sort -rn | head -n 1 | tr -s " "', 'mkdir -p site/{css,js}; touch site/css/{a,b}.css; find site -type f | sort', 'ls *.txt > list; wc -l < list | tr -d " "', 'n=$(grep -c disk app.log); echo "found $n"', 'cp -r docs bak && rm -r docs && mv bak docs; ls docs', 'cat nope 2>/dev/null || echo missing', 'mkdir t && cd t && touch f && ls && cd .. && rm -r t', 'echo "$(date +%Y)" | grep -qE "^[0-9]{4}$" && echo ok', 'f="my file.txt"; cat $f 2>/dev/null; cat "$f"']),
]

process.env.TZ = 'UTC'
const has = (cmd: string, ...args: string[]) => spawnSync(cmd, args, { encoding: 'utf8' })
const GNU = /GNU coreutils/.test(has('ls', '--version').stdout ?? '')
const locales = new Set((has('locale', '-a').stdout ?? '').split('\n').map(l => l.toLowerCase().replace('-', '')))
const tools = new Map<string, boolean>()
const hasTool = (t: string) => { if (!tools.has(t)) tools.set(t, has('bash', '-c', `command -v ${t}`).status === 0); return tools.get(t)! }

/** "path", "path/" (folder), "path@755" (mode), "path -> target" (link), and "path%2024-05-01" (time of last change). */
function entries(tree: Tree) {
  return Object.entries(tree).map(([spec, text]) => {
    const link = / -> (.*)$/.exec(spec), time = /%([\d-]+(?:T[\d:]+)?)$/.exec(spec), mode = /@([0-7]{3})(?:%|$)/.exec(spec)
    const path = spec.replace(/ -> .*$/, '').replace(/%[\dT:-]+$/, '').replace(/@[0-7]{3}$/, '')
    return { path: path.replace(/\/$/, ''), dir: path.endsWith('/') || (text === null && !link), target: link?.[1], text: text ?? '', mode: mode && parseInt(mode[1], 8), time: time && new Date(time[1] + (time[1].includes('T') ? 'Z' : 'T00:00:00Z')) }
  })
}
type Result = { out: string; code: number | null; err: string; files: string[] }

function real(c: Case, tree: Tree, locale: string): Result {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'vim-gym-shell-')))
  try {
    process.umask(0o022)
    for (const e of entries(tree)) {
      const p = join(home, e.path)
      mkdirSync(dirname(p), { recursive: true })
      if (e.target !== undefined) symlinkSync(e.target, p); else if (e.dir) mkdirSync(p, { recursive: true }); else writeFileSync(p, e.text)
      if (e.mode) chmodSync(p, e.mode)
    }
    for (const e of entries(tree)) if (e.time) utimesSync(join(home, e.path), e.time, e.time)
    const r = spawnSync('bash', ['--norc', '--noprofile', '-c', c.run], {
      cwd: home, input: '', encoding: 'utf8', timeout: 10_000, env: { HOME: home, PATH: process.env.PATH, LC_ALL: locale, TZ: 'UTC', TERM: 'dumb', USER: 'guest' },
    })
    const files: string[] = []
    const walk = (dir: string, rel: string) => {
      for (const k of readdirSync(dir).sort()) {
        const p = join(dir, k), s = lstatSync(p), name = rel + k, mode = (s.mode & 0o7777).toString(8)
        if (s.isSymbolicLink()) files.push(`${name} -> ${readlinkSync(p)}`)
        else if (s.isDirectory()) { files.push(`${name}/ ${mode}`); if (s.mode & 0o400) walk(p, name + '/') }
        else files.push(`${name} ${mode} ${JSON.stringify(s.mode & 0o400 ? readFileSync(p, 'utf8') : '?')}`)
      }
    }
    walk(home, '')
    return { out: r.stdout.replaceAll(home, '<home>'), code: r.status, err: r.stderr.replaceAll(home, '<home>'), files }
  } finally {
    // only ever removes the folder made above
    spawnSync('chmod', ['-R', 'u+rwx', home])
    rmSync(home, { recursive: true, force: true })
  }
}
function simulated(c: Case, tree: Tree, locale: string): Result {
  const fs = new Fs('guest')
  for (const e of entries(tree)) {
    const p = fs.home + '/' + e.path
    fs.mkdirp(dirname(p))
    if (e.target !== undefined) fs.link(p, e.target); else if (e.dir) fs.mkdirp(p); else fs.write(p, e.text)
    if (e.mode) fs.get(p, false)!.mode = e.mode
  }
  for (const e of entries(tree)) if (e.time) fs.get(fs.home + '/' + e.path, false)!.mtime = e.time.getTime()
  const shell = new Shell({ fs, openVim: () => { throw new Error('no editor in this test') } })
  shell.sh.set('LC_ALL', locale, true)
  shell.sh.aliases.clear() // real bash runs without its startup files
  const r = shell.run(c.run), files: string[] = []
  const walk = (n: FNode, rel: string) => {
    for (const k of [...n.kids.keys()].sort()) {
      const x = n.kids.get(k)!, name = rel + k, mode = x.mode.toString(8)
      if (x.type === 'l') files.push(`${name} -> ${x.target}`)
      else if (x.type === 'd') { files.push(`${name}/ ${mode}`); if (x.mode & 0o400) walk(x, name + '/') } else files.push(`${name} ${mode} ${JSON.stringify(x.mode & 0o400 ? x.text : '?')}`)
    }
  }
  walk(fs.get(fs.home)!, '')
  return { out: r.out.replaceAll(fs.home, '<home>'), code: r.code, err: r.err, files }
}

const only = process.argv[2]
let passed = 0, failed = 0
const skipped: Record<string, number> = {}
const skip = (why: string) => { skipped[why] = (skipped[why] ?? 0) + 1 }
for (const c of CASES) {
  if (only && !c.run.includes(only)) continue
  const locale = c.locale ?? (locales.has('c.utf8') ? 'C.UTF-8' : 'en_US.UTF-8')
  if (c.gnu && !GNU) { skip('need GNU tools'); continue }
  if (c.needs && !hasTool(c.needs)) { skip(`need ${c.needs}`); continue }
  if (!locales.has(locale.toLowerCase().replace('-', ''))) { skip(`need locale ${locale}`); continue }
  const a = real(c, c.files, locale), b = simulated(c, c.files, locale)
  // tree draws with no-break spaces, and ls may put tabs between columns, which look the same on screen
  const untab = (x: string) => x.replace(/^.*\t.*$/gm, l => { let o = ''; for (const ch of l) o += ch === '\t' ? ' '.repeat(8 - ([...o].length % 8)) : ch; return o })
  const same = (x: string, y: string) => (/^ls -[Cx]/.test(c.run) ? untab(x) : x).replaceAll('\u00a0', ' ') === y
  const problems = [
    !same(a.out, b.out) && `  stdout  real ${JSON.stringify(a.out)}\n          sim  ${JSON.stringify(b.out)}`,
    a.code !== b.code && `  code    real ${a.code}, sim ${b.code}`,
    a.files.join('\n') !== b.files.join('\n') && `  files   only real: ${a.files.filter(f => !b.files.includes(f)).join(' | ') || '-'}\n          only sim:  ${b.files.filter(f => !a.files.includes(f)).join(' | ') || '-'}`,
  ].filter(Boolean)
  if (!problems.length) { passed++; continue }
  failed++
  console.log(`\nFAIL  ${c.run}\n${problems.join('\n')}\n  stderr  real ${JSON.stringify(a.err)}\n          sim  ${JSON.stringify(b.err)}`)
}
const total = Object.values(skipped).reduce((x, y) => x + y, 0)
console.log(`\nshell: ${passed} passed, ${failed} failed, ${total} skipped of ${CASES.length}${total ? ' (' + Object.entries(skipped).map(([k, n]) => `${n} ${k}`).join(', ') + ')' : ''}`)
process.exit(failed || !passed ? 1 : 0)
