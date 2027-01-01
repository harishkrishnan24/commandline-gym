/** Coverage: every section of a track's references is taught somewhere, or left out on purpose with a reason. */
export const LEVELS = ['zero', 'confident', 'skilled', 'hero'] as const
export type Level = (typeof LEVELS)[number]
export interface Topic { name: string; refs: string[]; terms: string[]; skills: string[] }
export interface PlannedStage { id: string; level: Level; title: string; quest: string; topics: Topic[] }
export interface Reference { id: string; title: string; url: string; sections: Record<string, string>; terms: string[] }
export interface Curriculum { references: Reference[]; stages: PlannedStage[]; left_out: { refs?: string[]; terms?: string[]; why: string }[] }

const key = (ref: string, section: string) => `${ref}:${section}`
/** `built` holds the stages that exist as lessons, with the skills each one teaches. */
export function checkCurriculum(track: string, raw: any, built: Map<string, Set<string>>): { curriculum: Curriculum; errors: string[] } {
  const errors: string[] = [], bad = (m: string) => errors.push(`${track}/curriculum.yaml: ${m}`)
  const c: Curriculum = {
    references: (raw.references ?? []).map((r: any) => ({ ...r, sections: Object.fromEntries(Object.entries(r.sections ?? {}).map(([k, v]) => [String(k), String(v)])), terms: (r.terms ?? []).map(String) })),
    stages: (raw.stages ?? []).map((s: any) => ({ ...s, topics: (s.topics ?? []).map((t: any) => ({ name: t.name, refs: (t.refs ?? []).map(String), terms: (t.terms ?? []).map(String), skills: (t.skills ?? []).map(String) })) })),
    left_out: raw.left_out ?? [],
  }
  if (!c.references.length) bad('needs at least one reference to compare with')
  for (const r of c.references) if (!r.title || !/^https:\/\//.test(r.url ?? '') || !Object.keys(r.sections).length) bad(`reference "${r.id}" needs a title, an https url and its sections`)
  const sections = new Set(c.references.flatMap(r => Object.keys(r.sections).map(s => key(r.id, s)))), terms = new Set(c.references.flatMap(r => r.terms))
  const topics = c.stages.flatMap(s => s.topics), covered = new Set(topics.flatMap(t => t.refs)), named = new Set(topics.flatMap(t => t.terms))
  for (const o of c.left_out) {
    if (!o.why) bad('everything left out needs a reason in "why"')
    for (const r of o.refs ?? []) { if (covered.has(r)) bad(`${r} is both taught and left out`); covered.add(String(r)) }
    for (const t of o.terms ?? []) { if (named.has(String(t))) bad(`"${t}" is both taught and left out`); named.add(String(t)) }
  }
  for (const r of c.references) for (const [s, title] of Object.entries(r.sections)) if (!covered.has(key(r.id, s))) bad(`nothing covers ${key(r.id, s)} "${title}" from ${r.title}`)
  for (const t of terms) if (!named.has(t)) bad(`nothing covers "${t}"`)
  for (const r of covered) if (!sections.has(r)) bad(`unknown reference section "${r}"`)
  let level = 0
  for (const s of c.stages) {
    const n = LEVELS.indexOf(s.level)
    if (n < 0) bad(`${s.id}: level must be one of ${LEVELS.join(', ')}`)
    else if (n < level) bad(`${s.id}: levels must go up from zero to hero`)
    else level = n
    if (!s.title || !s.quest || !s.topics.length) bad(`${s.id}: needs a title, a quest and topics`)
    const taught = built.get(s.id)
    if (taught) for (const t of s.topics) {
      if (!t.skills.length) bad(`${s.id}: "${t.name}" is in a finished stage but lists no skills`)
      for (const k of t.skills) if (!taught.has(k)) bad(`${s.id}: "${t.name}" needs skill "${k}", which no lesson there teaches`)
    }
  }
  if (c.stages.length && (c.stages[0].level !== 'zero' || c.stages.at(-1)!.level !== 'hero')) bad('must start at zero and end at hero')
  for (const id of built.keys()) if (!c.stages.some(s => s.id === id)) bad(`stage "${id}" has lessons but is not in the curriculum`)
  return { curriculum: c, errors }
}
