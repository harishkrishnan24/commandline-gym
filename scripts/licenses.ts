/**
 * Fails when something we ship is not clearly licensed, and writes public/licenses.txt with every notice.
 *   node scripts/licenses.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

const root = join(import.meta.dirname, '..')
const SHIP = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'OFL-1.1', 'CC0-1.0'])
// Tools that build the site but are not part of it may also use these.
const TOOLS = new Set([...SHIP, 'MPL-2.0', 'BlueOak-1.0.0', 'Python-2.0', 'CC-BY-4.0', 'Unlicense'])
const PHOTOS = /^(CC0( 1\.0)?|CC BY(-SA)? [234]\.0|Public domain)$/
const problems: string[] = []

const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages as Record<string, { version: string; license?: string; dev?: boolean; devOptional?: boolean; optional?: boolean; resolved?: string }>
const shipped: string[] = []
for (const [path, p] of Object.entries(lock)) {
  if (!path) continue
  const name = path.replace(/^.*node_modules\//, ''), file = join(root, path, 'package.json')
  const lic = p.license ?? (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).license : undefined)
  const dev = p.dev || p.devOptional, allowed = dev ? TOOLS : SHIP
  const ok = typeof lic === 'string' && lic.replace(/[()]/g, '').split(/ OR /).some(x => x.split(/ AND /).every(y => allowed.has(y)))
  if (!ok) problems.push(`${name}@${p.version}: licence "${lic ?? 'missing'}" is not on the allowed list`)
  if (p.resolved && !p.resolved.startsWith('https://registry.npmjs.org/')) problems.push(`${name}: installed from ${new URL(p.resolved).host}, not the public registry`)
  if (dev || p.optional) continue
  const dir = join(root, path)
  const texts = existsSync(dir) ? readdirSync(dir).filter(f => /^(licen[cs]e|notice|copying)/i.test(f)).map(f => readFileSync(join(dir, f), 'utf8').trim()) : []
  if (!texts.length) problems.push(`${name}: has no licence file to include`)
  shipped.push(`${name} ${p.version} (${lic})\n\n${texts.join('\n\n')}`)
}

const dir = join(root, 'public/photos')
const list: Record<string, string>[] = parse(readFileSync(join(dir, 'photos.yaml'), 'utf8')) ?? []
for (const p of list) {
  for (const k of ['id', 'file', 'alt', 'caption', 'credit', 'license', 'source']) if (!p[k]) problems.push(`photo ${p.id ?? p.file}: missing "${k}"`)
  if (!PHOTOS.test(p.license ?? '')) problems.push(`photo ${p.id}: licence "${p.license}" is not on the allowed list`)
  if (!/^https:\/\//.test(p.source ?? '')) problems.push(`photo ${p.id}: source must be an https link`)
  if (!existsSync(join(dir, p.file ?? '-'))) problems.push(`photo ${p.id}: ${p.file} is missing`)
}
for (const f of readdirSync(dir)) if (f !== 'photos.yaml' && !f.startsWith('.') && !list.some(p => p.file === f)) problems.push(`public/photos/${f} has no entry in photos.yaml, so nobody is credited`)

if (problems.length) { console.error(`Licence check failed:\n  ${problems.join('\n  ')}`); process.exit(1) }
writeFileSync(join(root, 'public/licenses.txt'), [
  'Commandline gym is released under the MIT licence. It includes the work of others, listed here with their licences.',
  ...list.map(p => `Photo: ${p.caption}\n${p.credit}, ${p.license}, resized\n${p.source}`), ...shipped,
].join('\n\n' + '-'.repeat(72) + '\n\n') + '\n')
console.log(`Licences are fine: ${shipped.length} shipped packages, ${list.length} photos, ${Object.keys(lock).length - 1} packages checked.`)
