import { useRef, useState } from 'react'
import { cleanName, coolName, fresh, sanitise, THEMES } from '../game/progress.ts'
import { Button, Segmented, Switch, TextField } from './kit/controls.tsx'
import { Dialog, toast } from './kit/overlays.tsx'
import { Keycap } from './kit/Keycap.tsx'
import { getSave, isPersistent, setSave, setSetting, useSave } from './store.ts'
import { sound } from './sound.ts'

export function download(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
type P = { open: boolean; onOpenChange: (o: boolean) => void }
export function Settings({ open, onOpenChange }: P) {
  const save = useSave(), s = save.settings, [name, setName] = useState<string | null>(null), [sure, setSure] = useState(false), file = useRef<HTMLInputElement>(null)
  const typed = name ?? save.name, clean = cleanName(typed)
  const load = async (f: File | undefined) => {
    if (!f) return
    try { const raw = JSON.parse(await f.text()); if (raw?.v !== 1) throw 0; const next = sanitise(raw); setSave(next.name ? next : { ...next, name: getSave().name }); toast({ title: 'Progress restored', tone: 'success' }) }
    catch { toast({ title: 'That file is not a Commandline gym backup', body: 'Nothing was changed.', tone: 'error' }) }
  }
  return (
    <Dialog open={open} onOpenChange={o => { onOpenChange(o); setName(null); setSure(false) }} title="Settings">
      <div className="a-set">
        <div className="a-set-row"><span>Look</span><Segmented label="Look" value={s.theme} onChange={v => setSetting('theme', v)} options={THEMES.map(t => ({ value: t, label: { night: 'Night', pixel: 'Pixel', blueprint: 'Blueprint' }[t] }))} /></div>
        <div className="a-set-row"><span>Help when a lesson starts</span><Segmented label="Help" value={s.help} onChange={v => setSetting('help', v)} options={[{ value: 'guided', label: 'Guided' }, { value: 'tips', label: 'Tips' }, { value: 'solo', label: 'Solo' }]} /></div>
        <Switch label="Sound" hint="Each kind of command has its own sound" checked={s.sound} onChange={v => setSetting('sound', v)} />
        {s.sound && <label className="a-set-row"><span>Volume</span><input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={e => setSetting('volume', +e.target.value)} onPointerUp={() => sound.play('step')} /></label>}
        <Switch label="Animation" hint="Your system's reduced motion setting always wins" checked={s.motion === 'auto'} onChange={v => setSetting('motion', v ? 'auto' : 'off')} />
        <form className="a-row a-end" onSubmit={e => { e.preventDefault(); if (clean) { setSave(x => ({ ...x, name: clean })); setName(null); toast({ title: `You are now ${clean}` }) } }}>
          <TextField label="User name" value={typed} onChange={setName} maxLength={24} autoCapitalize="none" spellCheck={false} error={clean ? undefined : 'Start with a letter'} hint={clean !== typed ? `Becomes ${clean}` : undefined} />
          <Button type="button" variant="quiet" onClick={() => setName(coolName())}>Roll one</Button><Button type="submit" disabled={!clean || clean === save.name}>Save</Button>
        </form>
        <section><h3>Your progress</h3><p>{isPersistent() ? 'Progress is saved only in this browser. Keep a copy if you switch devices or clear your browser data.' : 'This browser is not letting us save, so progress will be lost when you close the tab. Download a copy before you go.'}</p>
          <div className="a-row">
            <Button variant="quiet" onClick={() => download(`commandline-gym-${save.name}.json`, new Blob([JSON.stringify(save)], { type: 'application/json' }))}>Download a copy</Button>
            <Button variant="quiet" onClick={() => file.current?.click()}>Restore a copy</Button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
            {sure ? <Button variant="hot" onClick={() => { setSave(fresh()); onOpenChange(false); location.hash = '#/' }}>Yes, erase everything</Button> : <Button variant="quiet" onClick={() => setSure(true)}>Start over</Button>}
          </div></section>
        <p className="a-fine">Free and open source under the MIT licence. <a href="https://github.com/harishkrishnan24/commandline-gym" target="_blank" rel="noreferrer">Source and lessons</a>, <a href="./licenses.txt" target="_blank">credits and licences</a>. Neovim, Linux and other names belong to their owners, who are not involved in this project.</p>
      </div>
    </Dialog>
  )
}
const KEYS: [string[], string][] = [[['h', 'j', 'k', 'l'], 'Move around the map and through lists'], [['<CR>'], 'Open, continue'], [['/'], 'Search lessons'], [[':'], 'Open the command line: pages, looks, settings'], [['g', 'm'], 'Map'], [['g', 's'], 'Skills and keyboard'], [['g', 'p'], 'Profile'], [['g', 'r'], 'Daily repair'], [['?'], 'This list']]
export function Shortcuts({ open, onOpenChange }: P) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="The whole site runs on Vim keys" description="Inside a lesson every key goes to the terminal. Press Shift and Tab together to leave it.">
      <dl className="a-keys">{KEYS.map(([ks, t]) => <div key={t}><dt>{ks.map((k, i) => <Keycap key={i} k={k} size="sm" />)}</dt><dd>{t}</dd></div>)}</dl>
    </Dialog>
  )
}
