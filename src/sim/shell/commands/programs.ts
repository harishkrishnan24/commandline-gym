/** Scripted commands that quests add: the first case that matches decides the output. */
import type { Program } from '../../api.ts'
import { dirname } from '../../fs.ts'
import { gym } from '../parse.ts'
import type { Ctx, Run } from './types.ts'

export function* runProgram(c: Ctx, p: Program): Run<number> {
  const { fs } = c.vfs
  if (c.args[0] === '--help' && p.about && !p.cases.some(x => x.args?.includes('--help'))) { c.out(p.about.trimEnd() + '\n'); return 0 }
  const line = c.args.join(' ')
  // File names follow the lesson format: relative to the home folder unless they start with /.
  const hit = p.cases.find(x => {
    if (x.args !== undefined && !new RegExp(x.args).test(line)) return false
    if (x.file === undefined) return true
    const n = fs.get(fs.resolve(fs.home, x.file))
    return !!n && (x.matches === undefined || (n.type === 'f' && new RegExp(x.matches, 'm').test(n.text)))
  })
  if (!hit) {
    // A lesson gives `about` as what the program prints when it is used wrongly.
    c.err(p.about ? p.about.trimEnd() + '\n' : gym(`${c.name} has no scripted answer here for "${line}"`) + '\n')
    return 2
  }
  for (const [f, text] of Object.entries(hit.writes ?? {})) {
    const path = fs.resolve(fs.home, f)
    fs.mkdirp(dirname(path))
    const n = fs.get(path)
    if (n?.type === 'f') { n.text = text; n.mtime = Date.now() } else fs.write(path, text)
  }
  c.out(hit.out && !hit.out.endsWith('\n') ? hit.out + '\n' : hit.out)
  return hit.code ?? 0
}
