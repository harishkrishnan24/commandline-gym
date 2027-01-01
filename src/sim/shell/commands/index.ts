/** Every command the shell knows, by name. */
import type { Cmd } from './types.ts'
import * as b from './builtins.ts'
import * as f from './files.ts'
import * as l from './list.ts'
import * as t from './text.ts'
import * as i from './info.ts'
export { DOCS, helpText } from './docs.ts'

/** Part of bash itself. */
export const BUILTINS: Record<string, Cmd> = {
  '.': b.source, alias: b.alias, cd: b.cd, echo: b.echo, exit: b.exit, export: b.export_, false: b.false_, help: b.help, history: b.history, logout: b.exit,
  printf: b.printf, pwd: b.pwd, source: b.source, true: b.true_, type: b.type, unalias: b.unalias, unset: b.unset,
}
/** Programs in /usr/bin. */
export const COMMANDS: Record<string, Cmd> = {
  basename: i.basename, bash: i.bash, cat: t.cat, chmod: f.chmod, clear: i.clear, cp: f.cp, cut: t.cut, date: i.date, df: l.df, dirname: i.dirname, du: l.du,
  echo: b.echo, egrep: t.grep, env: i.env, false: b.false_, fgrep: t.grep, file: l.file, find: l.find, grep: t.grep, head: t.head, hostname: i.hostname, id: i.id,
  less: i.less, ln: f.ln, ls: l.ls, man: i.man, mkdir: f.mkdir, more: i.more, mv: f.mv, nvim: i.nvim, printenv: i.printenv, printf: b.printf, pwd: b.pwd,
  readlink: l.readlink, realpath: l.realpath, rm: f.rm, rmdir: f.rmdir, seq: i.seq, sh: i.bash, sleep: i.sleep, sort: t.sort, stat: l.stat, tac: t.tac, tail: t.tail,
  tee: f.tee, touch: f.touch, tr: t.tr, tree: l.tree, true: b.true_, uname: i.uname, uniq: t.uniq, uptime: i.uptime, vi: i.nvim, vim: i.nvim, wc: t.wc, which: i.which, whoami: i.whoami,
}
/** Real commands people will try that are not simulated, so the message can say so. */
export const MISSING = new Set(('[ apropos apt apt-get awk bc bg bind break builtin bunzip2 bzip2 cal case chgrp chown chsh cmp col column comm command continue crontab csplit curl dash dd declare diff dig dirs disown dmesg dpkg '
  + 'ed emacs eval exec expand expr factor fg fmt fold free fuser gawk gcc getopts git gpg groups gunzip gzip hash host htop ifconfig info install ip jobs join journalctl kill killall last let local locate logger lsblk lscpu lsof make md5sum mktemp mount '
  + 'nano nc netstat nice nl node nohup nproc nslookup od openssl passwd paste patch perl pgrep ping pip pkill popd ps pushd python python3 read readonly reboot return rev rsync scp screen sed service set sftp sha256sum shift shopt shred shuf shutdown '
  + 'split ss ssh ssh-keygen strace strings su sudo suspend systemctl tar test time times timeout tmux top traceroute trap truncate tty ulimit umask umount uniq useradd usermod vmstat w wait watch wget whatis whereis who xargs xxd yes zcat zip unzip zsh').split(' '))
