/** Turns the error text of a failed command into one plain sentence for beginners. */
const here = (p: string) => (p.includes('/') ? `at ${p}` : `called ${p} here`)

/** `near` is a command with a similar name. It is only told here: a real shell would not print it. */
export function explain(line: string, code: number, err: string, near: string | null = null): string {
  const cmd = line.trim().split(/\s+/)[0] ?? ''
  const rows = err.trim().split('\n').filter(Boolean)
  for (const l of rows) {
    let m = /^(\S+): command not found$/.exec(l)
    if (m) return `There is no command called ${m[1]}.` + (near ? ` Did you mean ${near}?` : '')
    m = /^gym: (.*)$/.exec(l)
    if (m) return m[1][0].toUpperCase() + m[1].slice(1) + '.'
    if (/syntax error|bad substitution|ambiguous redirect/.test(l)) return `The shell could not read that line: ${l.replace(/^bash: /, '')}.`
    if (/event not found$/.test(l)) return `Nothing in your history matches ${/(\S+): event not found$/.exec(l)![1]}.`
    if (/dangerous to operate recursively/.test(l)) return 'rm refused, because that would remove the whole system.'
    const who = /^(?:bash: )?([^\s:]+):/.exec(l)?.[1] ?? cmd
    // The name in quotes that is nearest the reason, or the word before the last colon
    const name = (/(?:'([^']+)'|‘([^’]+)’|"([^"]+)")[^'‘"]*: [^:]+$/.exec(l)?.slice(1).find(Boolean)) ?? /(?:^|: )([^:]+): [^:]+$/.exec(l)?.[1] ?? ''
    if (/-r not specified/.test(l)) return `${/'([^']+)'/.exec(l)?.[1] ?? 'That'} is a folder. cp copies folders only with -r.`
    if (/No such file or directory/.test(l) && name) {
      if (/cannot create|cannot touch|cannot move|failed to create/.test(l) || (/^bash: [^:]+: No such/.test(l) && /\/./.test(name) && !line.trim().startsWith(name) && />/.test(line))) {
        const dir = name.replace(/\/+$/, '').replace(/\/?[^/]*$/, '')
        if (dir) return `There is no folder ${here(dir)}, so ${name} cannot be made.`
      }
      return `There is no ${who === 'cd' || who === 'rmdir' ? 'folder' : 'file or folder'} ${here(name)}.`
    }
    if (/Not a directory|not a directory/.test(l) && name) return `${name} is not a folder.`
    if (/Is a directory|is a directory|directory \*\*\*/.test(l)) return `${name || cmd} is a folder${/^rm: /.test(l) ? '. rm removes folders only with -r.' : who === cmd ? `, and ${cmd} works on files.` : ', not a file.'}`
    if (/File exists/.test(l) && name) return `There is already something called ${name}.`
    if (/Directory not empty/.test(l) && name) return `The folder ${name} is not empty.`
    if (/Permission denied|Operation not permitted/.test(l)) return name ? `You do not have permission for that on ${name}.` : 'You do not have permission for that.'
    if (/missing (file |destination file )?operand|you must specify|missing argument|argument required|requires an argument|Missing filename/.test(l)) return `${who} needs more information after it: ${l.replace(/^[^:]+: /, '')}.`
    m = /(?:invalid option -- '(.+)'|unrecognized option '(.+)')/.exec(l) ?? /(-\S): invalid option/.exec(l)
    if (m) return `${who} has no option ${m[2] ?? (m[1].startsWith('-') ? m[1] : '-' + m[1])}.`
    if (/^No manual entry for/.test(l)) return `There is no manual page for ${l.slice(20)}.`
    if (/same file/.test(l)) return 'The source and the destination are the same file.'
    if (/: not found$/.test(l)) return `${who} found nothing called ${name}.`
  }
  if (code === 130) return 'You stopped the command with Ctrl-c.'
  if (/^[ef]?grep\b/.test(cmd) || /\bgrep\b[^|]*$/.test(line)) return 'No line matched the pattern.'
  if (/^which\b/.test(cmd)) return 'which found no such program.'
  const first = rows[0]?.replace(/^bash: /, '')
  return first ? first[0].toUpperCase() + first.slice(1).replace(/[.:]$/, '') + '.' : `The command reported a problem (exit code ${code}).`
}
