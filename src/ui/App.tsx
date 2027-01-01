import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import content from 'virtual:content'
import { allLessons, allStages, stageView } from '../game/progress.ts'
import { Boot } from './Boot.tsx'
import { MapPage } from './MapPage.tsx'
import { CommandPalette, Toaster, type CommandEntry } from './kit/overlays.tsx'
import { Settings, Shortcuts } from './Settings.tsx'
import { go, parseRoute, useHash } from './router.ts'
import { setSetting, useSave } from './store.ts'
import { sound } from './sound.ts'
import { useKeys } from './hooks.ts'

const Play = lazy(() => import('./Play.tsx')), Skills = lazy(() => import('./Skills.tsx')), Profile = lazy(() => import('./Profile.tsx'))
const Repair = lazy(() => import('./Repair.tsx')), Certificate = lazy(() => import('./Certificate.tsx'))

export function App() {
  const save = useSave(), route = parseRoute(useHash()), { theme, motion } = save.settings
  const [palette, setPalette] = useState(false), [panel, setPanel] = useState<'settings' | 'keys' | null>(null)
  useEffect(() => {
    const d = document.documentElement.dataset
    d.theme = theme
    if (motion === 'off') d.motion = 'off'; else delete d.motion
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', { night: '#123238', pixel: '#2f7fc1', blueprint: '#1c4fa0' }[theme])
  }, [theme, motion])
  useEffect(() => { sound.setEnabled(save.settings.sound); sound.setVolume(save.settings.volume) }, [save.settings.sound, save.settings.volume])
  useKeys(e => {
    if (e.key === ':' || e.key === '/') { e.preventDefault(); setPalette(true) }
    else if (e.key === '?') { e.preventDefault(); setPanel('keys') }
  }, !!save.name)

  const items = useMemo<CommandEntry[]>(() => {
    const open = new Set(allStages(content).filter(s => stageView(content, save, s).state !== 'locked').map(s => s.id))
    return [
      ...allLessons(content).filter(l => open.has(l.id.split('/').slice(0, 2).join('/'))).map(l => ({ id: l.id, group: 'Lessons and quests', label: l.title, hint: l.summary, words: l.skills, run: () => go('play/' + l.id) })),
      { id: 'map', group: 'Go to', label: 'Map', keys: ['g', 'm'], run: () => go('') }, { id: 'skills', group: 'Go to', label: 'Skills and keyboard', keys: ['g', 's'], run: () => go('skills') },
      { id: 'profile', group: 'Go to', label: 'Profile, medals and stats', keys: ['g', 'p'], run: () => go('profile') }, { id: 'repair', group: 'Go to', label: 'Daily repair', keys: ['g', 'r'], run: () => go('repair') },
      { id: 't1', group: 'Look', label: 'Machine at night', words: ['theme', 'colorscheme'], run: () => setSetting('theme', 'night') }, { id: 't2', group: 'Look', label: 'Pixel island', words: ['theme', 'colorscheme'], run: () => setSetting('theme', 'pixel') },
      { id: 't3', group: 'Look', label: 'Blueprint', words: ['theme', 'colorscheme'], run: () => setSetting('theme', 'blueprint') },
      { id: 'snd', group: 'Settings', label: save.settings.sound ? 'Turn sound off' : 'Turn sound on', run: () => setSetting('sound', !save.settings.sound) }, { id: 'set', group: 'Settings', label: 'All settings', run: () => setPanel('settings') }, { id: 'keys', group: 'Settings', label: 'Keyboard shortcuts', keys: ['?'], run: () => setPanel('keys') },
    ]
  }, [save])

  if (!save.name) return <Boot />
  const ui = { openPalette: () => setPalette(true), openSettings: () => setPanel('settings'), openKeys: () => setPanel('keys') }
  return (
    <>
      <Suspense fallback={<p className="a-loading" role="status">Loading…</p>}>
        {route.page === 'play' ? <Play key={route.id} id={route.id} /> : route.page === 'skills' ? <Skills /> : route.page === 'profile' ? <Profile /> : route.page === 'repair' ? <Repair />
          : route.page === 'certificate' ? <Certificate id={route.id} /> : <MapPage stageId={route.page === 'stage' ? route.id : null} {...ui} />}
      </Suspense>
      <CommandPalette open={palette} onOpenChange={setPalette} items={items} />
      <Settings open={panel === 'settings'} onOpenChange={o => setPanel(o ? 'settings' : null)} />
      <Shortcuts open={panel === 'keys'} onOpenChange={o => setPanel(o ? 'keys' : null)} />
      <Toaster />
    </>
  )
}
