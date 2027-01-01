/** A certificate on sprocket-hole printer paper. It says exactly what was done, and claims nothing more. */
import { useEffect, useRef, useState } from 'react'
import content from 'virtual:content'
import { medalName, quest } from '../game/progress.ts'
import { Button } from './kit/controls.tsx'
import { toast } from './kit/overlays.tsx'
import { Top } from './Top.tsx'
import { download } from './Settings.tsx'
import { useSave } from './store.ts'
import { reducedMotion, useTitle } from './hooks.ts'
import { sound } from './sound.ts'

const W = 66, center = (s: string) => ' '.repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s
export default function Certificate({ id }: { id: string }) {
  const save = useSave(), t = content.tracks.find(x => x.id === id), recs = t?.stages.map(s => ({ s, r: save.lessons[quest(s).id] })) ?? [], ready = !!t && t.stages.length > 0 && recs.every(x => x.r)
  useTitle('Certificate')
  const date = new Date(Math.max(0, ...recs.map(x => x.r?.last ?? 0))), n = t?.stages.reduce((k, s) => k + s.lessons.length, 0) ?? 0
  const lines = ready ? ['', center('COMMANDLINE GYM'), center('='.repeat(15)), '', center('This is to certify that'), '', `#${save.name}`, '', center('repaired every room so far on the track'), '', `#${t!.title}`, '',
    ...recs.map(({ s, r }) => { const a = `  ${s.title} `, b = ` ${medalName(r!.bulbs)}  `; return a + '.'.repeat(Math.max(3, W - a.length - b.length)) + b }), '',
    center(`${n} lessons and quests, finished ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`), '', center('Printed by your own browser. A record of practice,'), center('not an exam.'), ''] : []
  const [shown, setShown] = useState(() => (reducedMotion() ? 99 : 0)), svg = useRef<SVGSVGElement>(null)
  useEffect(() => { if (shown >= lines.length) return; const k = setTimeout(() => { setShown(shown + 1); sound.play('insert') }, 130); return () => clearTimeout(k) }, [shown, lines.length])
  if (!t || !ready) return <main className="a-page"><Top title="Certificate" /><p className="a-lede">{t ? `Beat every quest in ${t.title} to print this certificate.` : 'There is no track with that name.'}</p></main>
  const H = lines.length * 24 + 60, save_ = async () => {
    try {
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg.current!)], { type: 'image/svg+xml' })), img = new Image()
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url })
      const c = document.createElement('canvas'); c.width = 1640; c.height = H * 2
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url)
      c.toBlob(b => { if (b) download(`commandline-gym-${t.id}-${save.name}.png`, b) })
    } catch { toast({ title: 'The picture could not be made', body: 'You can print this page instead.', tone: 'error' }) }
  }
  return (
    <main className="a-page a-cert">
      <Top title="Certificate" />
      <div className="a-printer"><svg ref={svg} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 820 ${H}`} role="img" aria-label={`Certificate: ${save.name} repaired every room so far on the ${t.title} track`}>
        <rect width="820" height={H} fill="#fbfaf3" />{lines.map((_, i) => (i % 4 < 2 ? <rect key={i} x="44" y={30 + i * 24} width="732" height="24" fill="#dcebe2" /> : null))}
        {Array.from({ length: Math.floor(H / 30) }, (_, i) => <g key={i} fill="#c9c6b8"><circle cx="22" cy={18 + i * 30} r="6.500" /><circle cx="798" cy={18 + i * 30} r="6.500" /></g>)}
        <path d={`M44 0V${H}M776 0V${H}`} stroke="#cfccbd" strokeDasharray="4 5" fill="none" />
        <g fontFamily="Menlo, Consolas, 'DejaVu Sans Mono', monospace" fill="#23303a">{lines.slice(0, shown).map((l, i) => l.startsWith('#')
          ? <text key={i} x="410" y={50 + i * 24} textAnchor="middle" fontSize="30" fontWeight="700">{l.slice(1)}</text> : <text key={i} x="64" y={47 + i * 24} fontSize="17" xmlSpace="preserve" textLength={l ? l.length * 10.45 : undefined}>{l}</text>)}</g>
      </svg></div>
      <div className="a-row"><Button size="lg" disabled={shown < lines.length} onClick={save_}>Save as a picture</Button><Button size="lg" variant="quiet" onClick={() => print()}>Print</Button></div>
    </main>
  )
}
