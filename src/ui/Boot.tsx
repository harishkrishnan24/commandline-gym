/** First visit: the machine powers on, fails its checks, and asks who you are. */
import { useEffect, useRef, useState } from 'react'
import content from 'virtual:content'
import { allLessons, cleanName, coolName, THEMES, type Theme } from '../game/progress.ts'
import { scenes } from '../scenes/index.ts'
import { Button } from './kit/controls.tsx'
import { sound } from './sound.ts'
import { setSave, setSetting, useSave } from './store.ts'
import { reducedMotion } from './hooks.ts'

const LINES: [string, string, 'ok' | 'bad' | ''][] = [
  ['keyboard', 'ok', 'ok'], ['screen', 'ok', 'ok'], ['last admin', 'wren, not seen lately', 'bad'], ['nightly backup', 'silent since 11 March', 'bad'],
  ['lamps lit', `0 of ${allLessons(content).length * 3}`, 'bad'],
]
const LOOKS: Record<Theme, [string, string]> = {
  night: ['Machine at night', 'A dark machine you light up room by room'], pixel: ['Pixel island', 'A circuit board world with a small hero'], blueprint: ['Blueprint', 'Clean drawings that fill with colour'],
}
export function Boot() {
  const save = useSave(), [shown, setShown] = useState(() => (reducedMotion() ? LINES.length + 1 : 0)), [name, setName] = useState(''), [step, setStep] = useState<'login' | 'look'>('login')
  const input = useRef<HTMLInputElement>(null), ok = cleanName(name)
  useEffect(() => { if (shown > LINES.length) { input.current?.focus(); return } const t = setTimeout(() => setShown(s => s + 1), shown ? 260 : 700); return () => clearTimeout(t) }, [shown])
  const roll = () => { setName(coolName()); sound.play('move'); input.current?.focus() }
  const login = () => { if (!ok) { input.current?.focus(); return } setName(ok); sound.play('step'); setStep('look') }
  const start = () => { sound.play('power'); setSave(s => ({ ...s, name: ok })) }

  if (step === 'look') return (
    <main className="a-boot a-boot-look">
      <h1>Hello, {ok}. How should the machine look?</h1>
      <p>Everything works the same in each one. You can switch at any time.</p>
      <div className="a-looks" role="radiogroup" aria-label="Look">
        {THEMES.map(t => {
          const S = scenes[t].Strip
          return (
            <label key={t} className="a-look" data-theme={t} data-on={save.settings.theme === t || undefined}>
              <input type="radio" name="look" value={t} checked={save.settings.theme === t} onChange={() => { setSetting('theme', t); sound.play('mode') }} />
              <span className="a-look-art" aria-hidden="true"><S region="home" mood="idle" beat={0} progress={0.4} /></span>
              <strong>{LOOKS[t][0]}</strong><span>{LOOKS[t][1]}</span>
            </label>
          )
        })}
      </div>
      <Button size="lg" onClick={start}>Start repairing</Button>
    </main>
  )
  return (
    <main className="a-boot" onClick={() => setShown(LINES.length + 1)}>
      <div className="a-crt">
        <h1>Commandline gym</h1>
        <p className="a-crt-sub">Learn the command line by bringing a dead machine back to life.</p>
        <dl>{LINES.slice(0, shown).map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd data-tone={c}>{b}</dd></div>)}</dl>
        {shown > LINES.length && (
          <form onSubmit={e => { e.preventDefault(); login() }}>
            <label htmlFor="login">gym login:</label>
            <input id="login" ref={input} value={name} maxLength={24} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="login-help" onChange={e => { setName(e.target.value); sound.play('insert') }} />
            <p id="login-help">{name && ok !== name ? (ok ? <>The machine will call you <strong>{ok}</strong></> : 'Start with a letter') : 'Pick any name. It becomes your user name on this machine, and it stays in your browser.'}</p>
            <div className="a-row"><Button type="submit" size="lg" disabled={!ok}>Log in</Button><Button type="button" variant="quiet" size="lg" onClick={roll}>Roll me a cool name</Button></div>
          </form>
        )}
      </div>
    </main>
  )
}
