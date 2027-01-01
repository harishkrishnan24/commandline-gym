/** Manual pages and --help texts. Only options that work here are documented. */
import { gym } from '../parse.ts'
import type { Styled } from '../pager.ts'
import { styled } from '../pager.ts'

export interface Doc {
  about: string
  syn: string[]
  /** Paragraphs separated by a blank line. */
  desc: string
  opts?: [string, string][]
  ex: [string, string][]
  see?: string
}
const I: [string, string] = ['-i, --interactive', 'ask before overwriting an existing file']
const V: [string, string] = ['-v, --verbose', 'say what is being done']
const STDIN = 'With no FILE, or when FILE is -, read standard input.'

export const DOCS: Record<string, Doc> = {
  alias: {
    about: 'define or show aliases', syn: ['alias [NAME[=VALUE] ...]'],
    desc: 'An alias is a short name that the shell replaces with longer text when it is the first word of a command.\n\nWithout arguments, print every alias. With NAME alone, print that one. With NAME=VALUE, define it. Aliases last until the shell ends; people keep the ones they like in ~/.bashrc.',
    ex: [["alias ll='ls -l'", 'typing ll now runs ls -l'], ['alias ll', 'show what ll stands for'], ['\\ls', 'a backslash runs the command itself, ignoring the alias']], see: 'unalias, type',
  },
  basename: {
    about: 'strip the folder part, and optionally the ending, from a path', syn: ['basename NAME [SUFFIX]', 'basename OPTION... NAME...'],
    desc: 'Print NAME without the folders in front of it. If SUFFIX is given, remove that from the end too. The path does not need to exist.',
    opts: [['-a, --multiple', 'treat every argument as a NAME'], ['-s, --suffix=SUFFIX', 'remove SUFFIX from each name; implies -a']],
    ex: [['basename /etc/hostname', 'prints hostname'], ['basename notes.txt .txt', 'prints notes']], see: 'dirname, realpath',
  },
  bash: {
    about: 'the GNU Bourne-Again shell', syn: ['bash SCRIPT [ARGUMENT]...', 'bash -c COMMAND'],
    desc: 'Bash reads commands, expands them and runs them. It is the program you are typing into now.\n\nGiven a file, it runs the commands in that file in a separate shell, so a cd or a variable set there does not affect yours. Loops, conditions and functions are not part of this simulated machine yet.',
    opts: [['-c COMMAND', 'run COMMAND instead of a file']], ex: [['bash setup.sh', 'run the commands in setup.sh'], ["bash -c 'cd /tmp; pwd'", 'run two commands without moving your own shell']], see: 'source, help',
  },
  cat: {
    about: 'print files, one after another', syn: ['cat [OPTION]... [FILE]...'], desc: `Concatenate FILEs to standard output.\n\n${STDIN} When typing the input yourself, finish with Ctrl-d on an empty line.`,
    opts: [['-n, --number', 'number all output lines'], ['-b, --number-nonblank', 'number lines that are not empty'], ['-s, --squeeze-blank', 'turn several empty lines into one'], ['-E, --show-ends', 'show $ at the end of each line'], ['-T, --show-tabs', 'show tabs as ^I'], ['-A, --show-all', 'show tabs, line ends and control characters']],
    ex: [['cat notes.txt', 'print a file'], ['cat a.txt b.txt > both.txt', 'join two files into a new one'], ['cat > list.txt', 'type a small file; end with Ctrl-d']], see: 'tac, less, head, tail',
  },
  cd: {
    about: 'change the current folder', syn: ['cd [-L|-P] [DIR]'],
    desc: 'Make DIR the folder that relative paths start from. Without DIR, go to your home folder. DIR can be - for the previous folder, .. for the folder above, and ~ for home.\n\ncd is part of the shell, because a separate program could only change its own folder.',
    opts: [['-L', 'keep the names of symbolic links in the path (the default)'], ['-P', 'use the real path, with symbolic links resolved']],
    ex: [['cd projects', 'enter the folder projects'], ['cd ..', 'go up one level'], ['cd -', 'go back to where you were'], ['cd', 'go home']], see: 'pwd, ls',
  },
  chmod: {
    about: 'change who may read, write or run a file', syn: ['chmod [OPTION]... MODE[,MODE]... FILE...', 'chmod [OPTION]... OCTAL-MODE FILE...'],
    desc: 'Change the mode of each FILE.\n\nA symbolic MODE has three parts: who (u user, g group, o others, a all), an operator (+ add, - remove, = set exactly) and permissions (r read, w write, x execute or enter). X means execute only for folders and files that already have it.\n\nAn octal mode has one digit each for user, group and others. Each digit is the sum of 4 (read), 2 (write) and 1 (execute), so 644 is rw-r--r-- and 755 is rwxr-xr-x.\n\nFor a folder, r allows listing it, w allows adding and removing entries, and x allows entering it.',
    opts: [['-R, --recursive', 'change folders and everything in them'], V, ['-c, --changes', 'like -v but only report changes']],
    ex: [['chmod +x backup.sh', 'let everyone run a script'], ['chmod 600 secret.txt', 'only you can read and write it'], ['chmod go-w notes.txt', 'take writing away from group and others']], see: 'ls, stat',
  },
  clear: { about: 'clear the terminal screen', syn: ['clear'], desc: 'Clear the screen and put the prompt at the top. Ctrl-l does the same without running a command.', ex: [['clear', 'start with an empty screen']] },
  cp: {
    about: 'copy files and folders', syn: ['cp [OPTION]... SOURCE DEST', 'cp [OPTION]... SOURCE... DIRECTORY'],
    desc: 'Copy SOURCE to DEST, or several SOURCEs into DIRECTORY.\n\nIf DEST is an existing folder, the copy goes inside it. If DEST is an existing file, it is overwritten without asking unless -i or -n is given.',
    opts: [['-r, -R, --recursive', 'copy folders and everything in them'], I, ['-n, --no-clobber', 'never overwrite an existing file'], ['-u, --update', 'copy only when SOURCE is newer than DEST, or DEST is missing'], ['-t, --target-directory=DIRECTORY', 'copy every SOURCE into DIRECTORY'], ['-p', 'keep the mode and times'], ['-a, --archive', 'copy everything and keep links, modes and times'], V],
    ex: [['cp notes.txt notes.bak', 'make a copy next to the original'], ['cp *.txt backup/', 'copy all text files into backup'], ['cp -r site site-old', 'copy a whole folder']], see: 'mv, rm, ln',
  },
  cut: {
    about: 'print selected parts of each line', syn: ['cut OPTION... [FILE]...'],
    desc: `Print parts of each line. Use exactly one of -f, -c or -b. Fields are separated by a tab unless -d says otherwise.\n\nA LIST is numbers and ranges separated by commas: N, N-M, N- (to the end) or -M (from the start). Parts are always printed in their original order. ${STDIN}`,
    opts: [['-f, --fields=LIST', 'select these fields'], ['-d, --delimiter=DELIM', 'use DELIM instead of a tab between fields'], ['-c, --characters=LIST', 'select these characters'], ['-b, --bytes=LIST', 'select these bytes'], ['-s, --only-delimited', 'leave out lines without a delimiter'], ['--complement', 'select everything except LIST'], ['--output-delimiter=STRING', 'put STRING between the selected parts']],
    ex: [['cut -d, -f2 people.csv', 'print the second column'], ['cut -c1-8 log.txt', 'print the first eight characters of each line']], see: 'tr, sort',
  },
  date: {
    about: 'print the date and time', syn: ['date [OPTION]... [+FORMAT]'],
    desc: 'Print the current time, or the time given with -d, in the given FORMAT. This machine runs in UTC.\n\nUseful parts of FORMAT: %Y year, %m month, %d day, %H hour, %M minute, %S second, %F full date like 2026-01-31, %T time like 15:04:05, %A weekday, %B month name, %j day of the year, %s seconds since 1970.',
    opts: [['-d, --date=STRING', 'show the time described by STRING, such as yesterday, "3 days ago" or 2026-01-31'], ['-I, --iso-8601[=WHAT]', 'print an ISO 8601 date'], ['-R, --rfc-email', 'print the format used in email'], ['-u, --utc', 'use UTC']],
    ex: [['date +%F', 'prints a date that sorts well in file names'], ["date '+%H:%M on %A'", 'quote a format that contains spaces'], ['date -d yesterday', 'the same time yesterday']],
  },
  df: {
    about: 'show free space on mounted disks', syn: ['df [OPTION]... [FILE]...'], desc: 'Show size, used and free space for every mounted filesystem, or for the one that holds each FILE. Sizes are in blocks of 1024 bytes unless -h is given.',
    opts: [['-h, --human-readable', 'print sizes like 12G'], ['-T, --print-type', 'print the filesystem type'], ['-m', 'use blocks of one megabyte']], ex: [['df -h', 'show all disks in readable sizes'], ['df -h .', 'how full is the disk I am on?']], see: 'du',
  },
  dirname: { about: 'strip the last part from a path', syn: ['dirname NAME...'], desc: 'Print each NAME without its last part: the folder that holds it. If there is no slash in NAME, print a single dot, meaning the current folder.', ex: [['dirname /etc/hostname', 'prints /etc'], ['dirname notes.txt', 'prints .']], see: 'basename, realpath' },
  du: {
    about: 'show how much disk space files use', syn: ['du [OPTION]... [FILE]...'], desc: 'Show the space used by each FILE, going through folders. Without FILE, use the current folder. Sizes are in blocks of 1024 bytes unless -h is given, and count whole disk blocks, so a tiny file still uses 4K.',
    opts: [['-h, --human-readable', 'print sizes like 1.5M'], ['-s, --summarize', 'print only a total for each FILE'], ['-a, --all', 'show files as well as folders'], ['-c, --total', 'add a grand total'], ['-d, --max-depth=N', 'show folders at most N levels down'], ['-b, --bytes', 'show the size of the contents in bytes']],
    ex: [['du -sh projects', 'how big is this folder?'], ['du -sh * | sort -h', 'what is biggest here?']], see: 'df, ls, sort',
  },
  echo: {
    about: 'print a line of text', syn: ['echo [OPTION]... [STRING]...'], desc: 'Print the STRINGs with one space between them, and a newline at the end. The shell expands variables and patterns before echo sees them, which makes echo a safe way to see what a pattern matches.',
    opts: [['-n', 'do not print the newline at the end'], ['-e', 'understand escapes such as \\n (newline) and \\t (tab)'], ['-E', 'do not understand escapes (the default)']], ex: [['echo $HOME', 'show the value of a variable'], ['echo *.txt', 'see which names a pattern matches'], ["echo -e 'one\\ntwo'", 'print two lines']], see: 'printf',
  },
  env: {
    about: 'show the environment, or run a command with changes to it', syn: ['env [OPTION]... [NAME=VALUE]... [COMMAND [ARG]...]'], desc: 'Without COMMAND, print the environment variables that programs started from this shell receive. With COMMAND, run it with each NAME set to VALUE.',
    opts: [['-i, --ignore-environment', 'start with an empty environment'], ['-u NAME', 'remove NAME from the environment']], ex: [['env | sort', 'list all environment variables in order'], ['env LC_ALL=C sort names.txt', 'run sort with one variable changed']], see: 'export, printenv',
  },
  exit: { about: 'end the shell', syn: ['exit [N]'], desc: 'End the shell with exit code N, or that of the last command. On this simulated machine, exit works inside scripts but does not close your own shell.', ex: [['exit 1', 'in a script: stop and report a failure']] },
  export: {
    about: 'pass variables on to programs', syn: ['export [NAME[=VALUE] ...]', 'export -n NAME...'], desc: 'A plain assignment such as X=1 is visible only to the shell. export marks NAME so that programs started from this shell receive it too. Without arguments, list all exported variables.',
    opts: [['-n', 'stop exporting NAME'], ['-p', 'list all exported variables']], ex: [['export EDITOR=nvim', 'set a variable and export it'], ['export PATH="$HOME/bin:$PATH"', 'look for commands in ~/bin first']], see: 'env, unset',
  },
  false: { about: 'do nothing, unsuccessfully', syn: ['false'], desc: 'Exit with code 1. Useful for trying out && and ||.', ex: [["false || echo 'plan B'", 'prints plan B']], see: 'true' },
  file: {
    about: 'say what kind of file something is', syn: ['file [OPTION]... FILE...'], desc: 'Look at the contents of each FILE and describe it. Linux does not rely on name endings, so file can tell what a file is even when its name is misleading.',
    opts: [['-b, --brief', 'do not print the file name'], ['-L, --dereference', 'follow symbolic links']], ex: [['file photo', 'what is this?'], ['file *', 'describe everything here']], see: 'stat, ls',
  },
  find: {
    about: 'search for files in a folder tree', syn: ['find [STARTING-POINT...] [EXPRESSION]'],
    desc: 'Walk through every folder below each STARTING-POINT (the current folder if none) and print what matches EXPRESSION. Tests given one after another must all be true.\n\nNumbers can be written +N (more than N), -N (less than N) or N (exactly N).\n\nQuote patterns, as in -name \'*.txt\'. Otherwise the shell expands them before find sees them.',
    opts: [['-name PATTERN', 'the name matches PATTERN, which may use * ? and [ ]'], ['-iname PATTERN', 'like -name, ignoring upper and lower case'], ['-path PATTERN', 'the whole path matches PATTERN'], ['-type f|d|l', 'a regular file, a folder or a symbolic link'], ['-size N[ckMG]', 'uses N units: c bytes, k kilobytes, M megabytes, G gigabytes; rounded up'], ['-empty', 'an empty file or folder'], ['-mtime N', 'changed N days ago'], ['-mmin N', 'changed N minutes ago'], ['-newer FILE', 'changed more recently than FILE'], ['-perm MODE', 'has exactly this octal mode; -MODE means at least these bits'], ['-maxdepth N', 'go at most N levels down'], ['-mindepth N', 'skip the first N levels'], ['! EXPR, EXPR -o EXPR, ( EXPR )', 'not, or, and grouping; the brackets must be quoted or escaped'], ['-print', 'print the path (the default action)'], ['-delete', 'delete what matched; put it last'], ['-exec COMMAND {} \\;', 'run COMMAND for each match, with {} replaced by the path'], ['-exec COMMAND {} +', 'run COMMAND once with all the paths']],
    ex: [["find . -name '*.log'", 'all log files below here'], ['find ~ -type d -empty', 'empty folders in your home'], ['find . -type f -size +1M -mtime -7', 'large files changed in the last week'], ["find . -name '*.tmp' -exec rm {} \\;", 'remove every match']], see: 'grep, ls, tree',
  },
  grep: {
    about: 'print lines that match a pattern', syn: ['grep [OPTION]... PATTERNS [FILE]...'],
    desc: `Search each FILE for lines that match PATTERNS and print them. With more than one FILE, or -r, each line starts with the file name. ${STDIN}\n\nThe pattern is a regular expression. . is any character, * repeats the previous item, [abc] is one of these, ^ is the start of the line and $ the end. In basic patterns ? + { } | ( ) are ordinary characters unless written with a backslash; with -E they are special. Quote patterns so the shell leaves them alone.\n\nThe exit code is 0 if a line matched, 1 if none did, and 2 if there was an error.`,
    opts: [['-i, --ignore-case', 'ignore upper and lower case'], ['-v, --invert-match', 'print lines that do not match'], ['-n, --line-number', 'print the line number'], ['-c, --count', 'print only how many lines matched'], ['-r, --recursive', 'search all files in folders'], ['-l, --files-with-matches', 'print only names of files that match'], ['-L, --files-without-match', 'print only names of files that do not match'], ['-w, --word-regexp', 'match whole words only'], ['-x, --line-regexp', 'match whole lines only'], ['-o, --only-matching', 'print only the matching part'], ['-E, --extended-regexp', 'use extended regular expressions'], ['-F, --fixed-strings', 'treat the pattern as plain text'], ['-e PATTERN', 'use PATTERN; can be given more than once'], ['-A, --after-context=N', 'also print N lines after each match'], ['-B, --before-context=N', 'also print N lines before each match'], ['-C, --context=N', 'also print N lines before and after'], ['-m, --max-count=N', 'stop after N matching lines'], ['-q, --quiet', 'print nothing; only set the exit code'], ['-h, -H', 'never, or always, print file names'], ['--include=GLOB, --exclude=GLOB', 'with -r, search only, or skip, matching file names']],
    ex: [['grep error app.log', 'lines that contain error'], ["grep -rn 'TODO' src", 'where are the TODOs?'], ["grep -v '^#' config", 'leave out comment lines'], ["grep -E 'warn|error' app.log", 'either word']], see: 'find, sort',
  },
  head: {
    about: 'print the first lines of files', syn: ['head [OPTION]... [FILE]...'], desc: `Print the first 10 lines of each FILE. With more than one FILE, print a heading with the name before each. ${STDIN}`,
    opts: [['-n, --lines=N', 'print the first N lines; with -N, all but the last N'], ['-c, --bytes=N', 'print the first N bytes; with -N, all but the last N'], ['-q, --quiet', 'never print headings'], ['-v, --verbose', 'always print headings']], ex: [['head -n 3 app.log', 'the first three lines'], ['ls -t | head -n 1', 'the newest file here']], see: 'tail, less',
  },
  help: { about: 'describe commands built into the shell', syn: ['help [NAME]'], desc: 'Without NAME, list the commands available here. With NAME, describe that built-in command. Programs such as ls are described by man instead.', ex: [['help cd', 'how does cd work?']], see: 'man, type' },
  history: {
    about: 'list the commands you typed', syn: ['history [N]', 'history -c'], desc: 'List earlier command lines with their numbers, or only the last N.\n\nThe shell can repeat them: !! is the previous line, !$ its last word, !12 line number 12 and !gre the latest line that starts with gre. Ctrl-r searches backwards as you type.',
    opts: [['-c', 'forget all of them']], ex: [['history 5', 'the last five commands'], ['history | grep find', 'how did I use find?']],
  },
  hostname: { about: 'show the name of this machine', syn: ['hostname [OPTION]'], desc: 'Print the name of the machine you are working on.', opts: [['-s, --short', 'print the name up to the first dot'], ['-i', 'print the address of the name'], ['-I', 'print all addresses of this machine']], ex: [['hostname', 'prints gym']], see: 'uname, whoami' },
  id: { about: 'show user and group numbers', syn: ['id [OPTION]... [USER]'], desc: 'Print the user and group of the current user, or of USER. Linux uses the numbers; the names are for people.', opts: [['-u, --user', 'print only the user number'], ['-g, --group', 'print only the group number'], ['-G, --groups', 'print all group numbers'], ['-n, --name', 'print names instead of numbers, with -u, -g or -G']], ex: [['id -un', 'the same as whoami']], see: 'whoami' },
  less: {
    about: 'read a file one screen at a time', syn: ['less [OPTION]... [FILE]'],
    desc: 'Show FILE, or standard input, in a full-screen viewer in which you can move and search. The file is never changed.\n\nKeys: Space forward a screen, b back a screen, j and k one line, d and u half a screen, g start, G end, /text search forward, ?text search backward, n next match, N previous match, h help, q quit.',
    opts: [['-N, --LINE-NUMBERS', 'show line numbers'], ['-S, --chop-long-lines', 'cut long lines instead of wrapping them'], ['-i, --ignore-case', 'ignore case when searching for lowercase text'], ['-F, --quit-if-one-screen', 'just print the file if it fits on the screen'], ['+G', 'start at the end']],
    ex: [['less app.log', 'read a long file'], ['ls -l /usr/bin | less', 'page through long output']], see: 'more, cat, man',
  },
  ln: {
    about: 'make links between files', syn: ['ln [OPTION]... TARGET LINK_NAME', 'ln [OPTION]... TARGET... DIRECTORY'],
    desc: 'With -s, make a symbolic link: a small file that holds the path of TARGET. It may point to a folder, or to something that does not exist. A relative TARGET is read from the folder that holds the link.\n\nWithout -s, make a hard link: a second name for the same file. The contents stay until the last name is removed. Hard links to folders are not allowed.',
    opts: [['-s, --symbolic', 'make symbolic links'], ['-f, --force', 'replace an existing LINK_NAME'], ['-i, --interactive', 'ask before replacing'], ['-n, --no-dereference', 'treat LINK_NAME as a file even if it is a link to a folder'], V],
    ex: [['ln -s /var/log logs', 'make a shortcut to a folder'], ['ln -sf v2 current', 'point current at v2 instead']], see: 'ls, readlink, realpath',
  },
  ls: {
    about: 'list what is in a folder', syn: ['ls [OPTION]... [FILE]...'],
    desc: 'List information about each FILE, or the current folder. Names that start with a dot are hidden unless -a or -A is given. The list is sorted by name unless -t, -S, -X or -U is given.\n\nThe long format shows, from left to right: type and permissions, number of hard links, owner, group, size in bytes, time of the last change, and name.',
    opts: [['-a, --all', 'show names that start with a dot'], ['-A, --almost-all', 'like -a, but leave out . and ..'], ['-l', 'use the long format'], ['-h, --human-readable', 'with -l, print sizes like 1K and 23M'], ['-1', 'print one name per line'], ['-C', 'print names in columns'], ['-d, --directory', 'show folders themselves, not what is in them'], ['-F, --classify', 'add / to folders, * to programs and @ to links'], ['-i, --inode', 'print the number of each file'], ['-n', 'like -l, with numbers for user and group'], ['-r, --reverse', 'reverse the order'], ['-R, --recursive', 'list subfolders too'], ['-s, --size', 'print the disk space used'], ['-S', 'sort by size, largest first'], ['-t', 'sort by time, newest first'], ['-X', 'sort by name ending'], ['-v', 'sort numbers inside names by value'], ['-U', 'do not sort'], ['--sort=WORD', 'sort by size, time, extension, version, width, name or none'], ['--group-directories-first', 'list folders before files'], ['-m', 'print names with commas between them'], ['-I, --ignore=PATTERN', 'leave out names that match PATTERN'], ['--time-style=STYLE', 'with -l, show times as full-iso, long-iso, iso or +FORMAT'], ['--full-time', 'like -l with the complete time'], ['--color[=WHEN]', 'colour the names: always, auto or never']],
    ex: [['ls -la', 'everything here, with details'], ['ls -lt | head', 'what changed most recently?'], ['ls -ld projects', 'details of the folder itself']], see: 'cd, tree, stat, find',
  },
  man: {
    about: 'read the manual', syn: ['man PAGE', 'man -k WORD'], desc: 'Show the manual page of a command in a viewer. Move with the keys of less: Space and b for screens, / to search, q to quit.\n\nIn a SYNOPSIS, [ ] marks something optional, ... something that can be repeated, and CAPITALS something you fill in.',
    opts: [['-k, --apropos', 'search the short descriptions for WORD'], ['-f, --whatis', 'print only the short description of PAGE']], ex: [['man ls', 'everything about ls'], ['man -k copy', 'which commands are about copying?']], see: 'help, less',
  },
  mkdir: { about: 'make folders', syn: ['mkdir [OPTION]... DIRECTORY...'], desc: 'Create each DIRECTORY. It is an error if it already exists, or if the folder that should hold it does not.', opts: [['-p, --parents', 'create missing parent folders, and accept folders that exist'], ['-m, --mode=MODE', 'set the mode, as in chmod'], V], ex: [['mkdir photos', 'make one folder'], ['mkdir -p site/css/img', 'make a whole path at once'], ['mkdir {jan,feb,mar}', 'make three folders']], see: 'rmdir, touch' },
  more: { about: 'show text one screen at a time', syn: ['more [FILE]'], desc: 'Show FILE, or standard input, a screen at a time. Press Space for the next screen and q to quit. less is newer and can do more.', ex: [['more notes.txt', 'read a file']], see: 'less, cat' },
  mv: {
    about: 'move or rename files', syn: ['mv [OPTION]... SOURCE DEST', 'mv [OPTION]... SOURCE... DIRECTORY'], desc: 'Rename SOURCE to DEST, or move SOURCEs into DIRECTORY. Renaming and moving are the same thing: the file gets a new path. If DEST is an existing file it is replaced without asking unless -i or -n is given.',
    opts: [I, ['-n, --no-clobber', 'never overwrite an existing file'], ['-f, --force', 'never ask'], ['-u, --update', 'move only when SOURCE is newer than DEST, or DEST is missing'], ['-t, --target-directory=DIRECTORY', 'move every SOURCE into DIRECTORY'], V], ex: [['mv draft.txt final.txt', 'rename a file'], ['mv *.jpg photos/', 'move all pictures into photos']], see: 'cp, rm',
  },
  nvim: { about: 'edit text with Neovim', syn: ['nvim [FILE]'], desc: 'Open FILE in Neovim, a text editor driven from the keyboard. If FILE does not exist, it is created when you save.\n\nTo leave, press Esc and type :wq to save and quit, or :q! to quit without saving.', ex: [['nvim notes.txt', 'edit a file']], see: 'less, cat' },
  printenv: { about: 'print environment variables', syn: ['printenv [NAME]...'], desc: 'Print the value of each environment variable NAME, or all of them with their names.', ex: [['printenv HOME', 'prints your home folder']], see: 'env, export' },
  printf: {
    about: 'print text in a given format', syn: ['printf FORMAT [ARGUMENT]...'], desc: 'Print the ARGUMENTs as FORMAT says. No newline is added unless FORMAT has \\n. In FORMAT, %s is replaced by text, %d by a whole number, %f by a decimal number, %x by a hexadecimal number and %% by a percent sign. %5s makes it at least 5 wide, %-5s aligns left, %05d fills with zeros and %.2f keeps two decimals.\n\nFORMAT is used again until all arguments are printed.',
    ex: [["printf '%s\\n' one two", 'print each on its own line'], ["printf '%-8s %5.2f\\n' tea 3.5", 'line things up in columns']], see: 'echo',
  },
  pwd: { about: 'print the current folder', syn: ['pwd [-L|-P]'], desc: 'Print the full path of the folder you are in ("print working directory").', opts: [['-L', 'keep the names of symbolic links (the default)'], ['-P', 'print the real path']], ex: [['pwd', 'where am I?']], see: 'cd' },
  readlink: { about: 'print where a symbolic link points', syn: ['readlink [OPTION]... FILE...'], desc: 'Print the path stored in a symbolic link. For anything else, print nothing and exit with code 1.', opts: [['-f, --canonicalize', 'print the full real path, following every link'], ['-e', 'like -f, but everything must exist'], ['-n', 'do not print the newline']], ex: [['readlink current', 'where does current point?']], see: 'realpath, ln' },
  realpath: { about: 'print the full real path', syn: ['realpath [OPTION]... FILE...'], desc: 'Print the absolute path of each FILE with symbolic links, . and .. resolved. Everything but the last part must exist.', opts: [['-e, --canonicalize-existing', 'the whole path must exist'], ['-m, --canonicalize-missing', 'nothing needs to exist'], ['-s, --no-symlinks', 'do not resolve symbolic links']], ex: [['realpath notes.txt', 'the full path of a file here']], see: 'readlink, basename, dirname' },
  rm: {
    about: 'remove files and folders', syn: ['rm [OPTION]... FILE...'], desc: 'Remove each FILE. Folders are refused unless -r is given.\n\nThere is no bin to restore things from: what rm removes is gone. Check a pattern with ls or echo before giving it to rm. rm refuses to remove / itself.',
    opts: [['-r, -R, --recursive', 'remove folders and everything in them'], ['-f, --force', 'ignore files that do not exist, and never ask'], ['-i', 'ask before every removal'], ['-I', 'ask once before removing more than three files or a folder'], ['-d, --dir', 'remove empty folders'], V], ex: [['rm old.txt', 'remove a file'], ['rm -i *.log', 'ask about each log file'], ['rm -r build', 'remove a folder and its contents'], ['rm -- -odd-name', 'remove a file whose name starts with a dash']], see: 'rmdir, mv',
  },
  rmdir: { about: 'remove empty folders', syn: ['rmdir [OPTION]... DIRECTORY...'], desc: 'Remove each DIRECTORY, but only if it is empty. That makes it a safe choice when you believe a folder is empty.', opts: [['-p, --parents', 'also remove the parents in the path once they are empty'], V], ex: [['rmdir old', 'remove an empty folder'], ['rmdir -p a/b/c', 'remove a/b/c, then a/b, then a']], see: 'rm, mkdir' },
  seq: { about: 'print a sequence of numbers', syn: ['seq [OPTION]... LAST', 'seq [OPTION]... FIRST LAST', 'seq [OPTION]... FIRST INCREMENT LAST'], desc: 'Print numbers from FIRST (1) to LAST in steps of INCREMENT (1).', opts: [['-s, --separator=STRING', 'put STRING between numbers instead of a newline'], ['-w, --equal-width', 'fill up with leading zeros']], ex: [['seq 5', 'prints 1 to 5'], ['seq 10 -2 0', 'counts down by twos'], ['seq -w 8 11', 'prints 08 09 10 11']], see: 'sort' },
  sleep: { about: 'wait for a while', syn: ['sleep NUMBER[SUFFIX]...'], desc: 'Wait NUMBER seconds. SUFFIX can be s seconds, m minutes, h hours or d days. On this simulated machine, sleep returns at once.', ex: [['sleep 2; echo done', 'wait, then print']] },
  sort: {
    about: 'sort lines of text', syn: ['sort [OPTION]... [FILE]...'], desc: `Print the lines of all FILEs together in sorted order. ${STDIN}\n\nA key such as -k2,2 sorts by the second field only; -k2 runs from the second field to the end of the line. Fields are separated by blanks unless -t is given. Letters after a key apply to that key, as in -k3,3nr.\n\nThe order of letters depends on the language settings. LC_ALL=C sort uses plain character codes, which puts all capitals first.`,
    opts: [['-n, --numeric-sort', 'compare as numbers, so 9 comes before 10'], ['-r, --reverse', 'reverse the order'], ['-u, --unique', 'print only the first of equal lines'], ['-k, --key=KEY', 'sort by this field'], ['-t, --field-separator=SEP', 'fields are separated by SEP'], ['-h, --human-numeric-sort', 'compare sizes such as 2K and 1G'], ['-V, --version-sort', 'compare numbers inside text, so v1.9 comes before v1.10'], ['-f, --ignore-case', 'treat lower and upper case as equal'], ['-b, --ignore-leading-blanks', 'skip blanks at the start of a key'], ['-s, --stable', 'keep the original order of equal lines'], ['-c, --check', 'only check whether the input is sorted'], ['--sort=WORD', 'sort by numeric, human-numeric, general-numeric or version'], ['-o, --output=FILE', 'write to FILE, which may be one of the inputs']],
    ex: [['sort names.txt', 'in alphabetical order'], ['sort -t, -k3 -n sales.csv', 'by the number in the third column'], ['sort log | uniq -c | sort -rn', 'most frequent lines first']], see: 'uniq, cut',
  },
  source: { about: 'run the commands in a file in this shell', syn: ['source FILE [ARGUMENT]...', '. FILE [ARGUMENT]...'], desc: 'Read and run commands from FILE as if you typed them. Variables, aliases and cd in the file affect your shell, which is why it is used to load settings again after editing ~/.bashrc.', ex: [['source ~/.bashrc', 'load your settings again']], see: 'bash, alias' },
  stat: { about: 'show details of a file', syn: ['stat [OPTION]... FILE...'], desc: 'Show size, mode, owner, links and times of each FILE.\n\nIn a FORMAT for -c, %n is the name, %s the size in bytes, %a the octal mode, %A the mode as in ls, %U the owner, %F the kind of file, %y the time of the last change and %h the number of hard links.', opts: [['-c, --format=FORMAT', 'print only what FORMAT asks for'], ['-L, --dereference', 'follow symbolic links']], ex: [['stat notes.txt', 'everything about a file'], ["stat -c '%a %n' *", 'the octal mode of each file here']], see: 'ls, chmod, file' },
  tac: { about: 'print files with the last line first', syn: ['tac [FILE]...'], desc: `Print each FILE with its lines in reverse order. The name is cat, reversed. ${STDIN}`, ex: [['tac app.log | head', 'newest log lines first']], see: 'cat, tail' },
  tail: {
    about: 'print the last lines of files', syn: ['tail [OPTION]... [FILE]...'], desc: `Print the last 10 lines of each FILE. With more than one FILE, print a heading with the name before each. ${STDIN}`,
    opts: [['-n, --lines=N', 'print the last N lines; with +N, start at line N'], ['-c, --bytes=N', 'print the last N bytes; with +N, start at byte N'], ['-q, --quiet', 'never print headings'], ['-v, --verbose', 'always print headings']], ex: [['tail -n 20 app.log', 'the last twenty lines'], ['tail -n +2 data.csv', 'everything except the first line']], see: 'head, less',
  },
  tee: { about: 'write to files and to the screen', syn: ['tee [OPTION]... [FILE]...'], desc: 'Copy standard input to each FILE and also to standard output. It lets you save a copy in the middle of a pipeline, like a T-shaped pipe.', opts: [['-a, --append', 'add to the FILEs instead of replacing them']], ex: [['ls -l | tee list.txt', 'see the list and save it'], ['sort log | tee sorted.txt | wc -l', 'save a step and go on']], see: 'cat' },
  touch: { about: 'create empty files or update their time', syn: ['touch [OPTION]... FILE...'], desc: 'Set the time of the last change of each FILE to now. A FILE that does not exist is created empty.', opts: [['-c, --no-create', 'do not create files'], ['-d, --date=STRING', 'use this time instead of now, such as 2026-01-31 or yesterday'], ['-r, --reference=FILE', 'use the time of FILE'], ['-t [[CC]YY]MMDDhhmm[.ss]', 'use this time instead of now']], ex: [['touch notes.txt', 'make an empty file'], ['touch {1..3}.txt', 'make three of them']], see: 'mkdir, stat' },
  tr: {
    about: 'replace or delete characters', syn: ['tr [OPTION]... SET1 [SET2]'], desc: 'Copy standard input to standard output, replacing each character of SET1 by the one at the same place in SET2. If SET2 is shorter, its last character is repeated.\n\nSETs can have ranges such as a-z, classes such as [:upper:], [:digit:] and [:space:], and escapes such as \\n. tr works on characters, not words, and reads only standard input.',
    opts: [['-d, --delete', 'delete the characters in SET1'], ['-s, --squeeze-repeats', 'replace a run of the same character by one'], ['-c, -C, --complement', 'use all characters that are not in SET1'], ['-t, --truncate-set1', 'shorten SET1 to the length of SET2']],
    ex: [["tr 'a-z' 'A-Z' < notes.txt", 'print in capitals'], ["tr -d '\\r' < dos.txt > unix.txt", 'remove carriage returns'], ["tr -s ' ' < table.txt", 'turn runs of spaces into one']], see: 'cut, sort',
  },
  tree: { about: 'draw a folder as a tree', syn: ['tree [OPTION]... [DIRECTORY]...'], desc: 'List a folder and everything below it as an indented tree, followed by a count.', opts: [['-a', 'show names that start with a dot'], ['-d', 'show folders only'], ['-L LEVEL', 'go at most LEVEL levels down'], ['-f', 'print the path of each name'], ['-F', 'add / to folders, * to programs and @ to links'], ['-I PATTERN', 'leave out names that match'], ['-P PATTERN', 'show only files that match'], ['-r', 'reverse the order'], ['--dirsfirst', 'show folders before files'], ['--noreport', 'leave out the count at the end']], ex: [['tree -L 2', 'two levels only'], ["tree -I 'node_modules|dist'", 'skip two noisy folders']], see: 'ls, find' },
  true: { about: 'do nothing, successfully', syn: ['true'], desc: 'Exit with code 0, which means success.', ex: [['true && echo yes', 'prints yes']], see: 'false' },
  type: { about: 'say what the shell would run', syn: ['type [-a] [-t] NAME...'], desc: 'Say for each NAME whether it is an alias, a shell built-in or a program, and where the program is.', opts: [['-a', 'show every match, not only the one that would run'], ['-t', 'print one word: alias, keyword, builtin or file']], ex: [['type ls', 'is ls an alias?'], ['type -a echo', 'echo is both built in and a program']], see: 'which, alias' },
  unalias: { about: 'remove aliases', syn: ['unalias [-a] NAME...'], desc: 'Forget each alias NAME.', opts: [['-a', 'forget all aliases']], ex: [['unalias ls', 'ls is the plain command again']], see: 'alias' },
  uname: { about: 'show information about the system', syn: ['uname [OPTION]...'], desc: 'Print the name of the kernel, or what the options ask for.', opts: [['-a, --all', 'print everything'], ['-s, --kernel-name', 'print the kernel name'], ['-n, --nodename', 'print the name of this machine'], ['-r, --kernel-release', 'print the kernel release'], ['-v, --kernel-version', 'print the kernel build'], ['-m, --machine', 'print the processor type'], ['-o, --operating-system', 'print the operating system']], ex: [['uname -r', 'which kernel is running?']], see: 'hostname' },
  uniq: {
    about: 'leave out or count repeated lines', syn: ['uniq [OPTION]... [INPUT [OUTPUT]]'], desc: 'Print INPUT with each run of equal lines reduced to one. uniq compares only neighbouring lines, so input is usually sorted first.', opts: [['-c, --count', 'put the number of repeats before each line'], ['-d, --repeated', 'print only lines that are repeated'], ['-u, --unique', 'print only lines that are not repeated'], ['-f, --skip-fields=N', 'do not compare the first N fields'], ['-s, --skip-chars=N', 'do not compare the first N characters'], ['-w, --check-chars=N', 'compare at most N characters'], ['-i, --ignore-case', 'ignore upper and lower case']],
    ex: [['sort names.txt | uniq', 'each name once'], ['sort log | uniq -c | sort -rn', 'count lines, most frequent first']], see: 'sort',
  },
  unset: { about: 'remove variables', syn: ['unset NAME...'], desc: 'Forget each variable NAME. This is different from setting it to an empty value.', ex: [['unset EDITOR', 'EDITOR no longer exists']], see: 'export' },
  uptime: { about: 'show how long the system has been running', syn: ['uptime [OPTION]'], desc: 'Print the time, how long the machine has been up, how many users are logged in, and the load: how many processes wanted to run on average over the last 1, 5 and 15 minutes.', opts: [['-p, --pretty', 'print only how long it has been up, in words'], ['-s, --since', 'print when it started']], ex: [['uptime', 'how is this machine doing?']] },
  wc: { about: 'count lines, words and bytes', syn: ['wc [OPTION]... [FILE]...'], desc: `Print the number of lines, words and bytes of each FILE, and a total if there are several. Lines are counted by their newline characters. ${STDIN} Counts are always in the order lines, words, characters, bytes, longest line.`, opts: [['-l, --lines', 'print the number of lines'], ['-w, --words', 'print the number of words'], ['-c, --bytes', 'print the number of bytes'], ['-m, --chars', 'print the number of characters'], ['-L, --max-line-length', 'print the length of the longest line'], ['--total=WHEN', 'print a total: auto, always, only or never']], ex: [['wc -l names.txt', 'how many lines?'], ['ls | wc -l', 'how many files are here?']], see: 'grep, sort' },
  which: { about: 'show which program would run', syn: ['which [-a] NAME...'], desc: 'Search the folders in PATH for a program called NAME and print its path. Shell built-ins and aliases are not found; type knows about those.', opts: [['-a', 'print every match in PATH'], ['-s', 'print nothing; only set the exit code']], ex: [['which nvim', 'where is nvim?']], see: 'type, env' },
  whoami: { about: 'print your user name', syn: ['whoami'], desc: 'Print the name of the user you are working as.', ex: [['whoami', 'who am I logged in as?']], see: 'id' },
}
/** Other names for the same page. */
const SAME: Record<string, string> = { '.': 'source', egrep: 'grep', fgrep: 'grep', vim: 'nvim', vi: 'nvim', sh: 'bash', logout: 'exit' }
const doc = (name: string): Doc | undefined => (Object.hasOwn(DOCS, name) ? DOCS[name] : Object.hasOwn(SAME, name) ? DOCS[SAME[name]] : undefined)

function wrap(text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const w of text.split(' ')) {
    if (line && line.length + 1 + w.length > width) { out.push(line); line = w } else line = line ? line + ' ' + w : w
  }
  return [...out, line]
}

const SHORT = gym('this is a shortened help text')
export function helpText(name: string, builtin: boolean): string {
  const d = doc(name)
  if (!d) return `${name}: no help available\n`
  const opts = (d.opts ?? []).map(([f, t]) => {
    const head = '  ' + (f.startsWith('--') ? '    ' : '') + f, rows = wrap(t, 50)
    return (head.length > 26 ? `${head}\n${' '.repeat(28)}` : head.padEnd(28)) + rows.join('\n' + ' '.repeat(28)) + '\n'
  }).join('')
  const about = d.about[0].toUpperCase() + d.about.slice(1) + '.'
  if (builtin) return `${name}: ${d.syn.join('\n    or: ')}\n    ${about}\n${opts ? '\n' + opts : ''}${SHORT}\n`
  return d.syn.map((s, i) => (i ? '  or:  ' : 'Usage: ') + s).join('\n') + `\n${about}\n${opts ? '\n' + opts : ''}${SHORT}; "man ${name}" has examples\n`
}

export function manPage(name: string, width: number): { title: string; lines: Styled[] } | null {
  const d = doc(name)
  if (!d) return null
  const real = Object.hasOwn(DOCS, name) ? name : SAME[name]
  const title = `${real}(1)`, mid = 'User Commands', w = Math.max(40, width) - 2
  const lines: Styled[] = []
  const add = (...parts: Styled[]) => { lines.push(parts.flat()) }
  const bar = (l: string, m: string) => {
    const gap = Math.max(1, Math.floor((w - m.length) / 2) - l.length)
    const s = l + ' '.repeat(gap) + m
    add(styled(s + ' '.repeat(Math.max(1, w - s.length - l.length)) + l))
  }
  const head = (s: string) => { add(); add(styled(s, 'bold')) }
  const para = (t: string, indent: number) => { for (const l of wrap(t, w - indent)) add(styled(' '.repeat(indent) + l)) }
  bar(title.toUpperCase(), mid)
  head('NAME'); para(`${real} - ${d.about}`, 7)
  head('SYNOPSIS')
  for (const s of d.syn) { const sp = s.indexOf(' '); add(styled('       '), styled(sp < 0 ? s : s.slice(0, sp), 'bold'), styled(sp < 0 ? '' : s.slice(sp))) }
  head('DESCRIPTION')
  d.desc.split('\n\n').forEach((p, i) => { if (i) add(); para(p, 7) })
  if (d.opts) {
    head('OPTIONS')
    d.opts.forEach(([f, t], i) => {
      if (i) add()
      if (f.length < 7) { const [first, ...more] = wrap(t, w - 14); add(styled('       '), styled(f.padEnd(7), 'bold'), styled(first)); for (const l of more) add(styled(' '.repeat(14) + l)) } else { add(styled('       '), styled(f, 'bold')); para(t, 14) }
    })
  }
  head('EXAMPLES')
  d.ex.forEach(([cmd, t], i) => { if (i) add(); add(styled('       '), styled(cmd, 'bold')); para(t[0].toUpperCase() + t.slice(1) + (/[.?!]$/.test(t) ? '' : '.'), 14) })
  if (d.see) { head('SEE ALSO'); para(d.see.split(', ').map(s => `${s}(1)`).join(', '), 7) }
  add()
  bar(title.toUpperCase(), 'gym: shortened manual page')
  return { title, lines }
}
export function apropos(words: string[], exact: boolean): string[] {
  return Object.entries(DOCS).filter(([n, d]) => words.some(w => (exact ? n === w : (n + ' ' + d.about).toLowerCase().includes(w.toLowerCase())))).map(([n, d]) => `${n} (1)`.padEnd(20) + ' - ' + d.about)
}
