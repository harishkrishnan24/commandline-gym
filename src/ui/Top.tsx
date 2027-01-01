import { IconButton } from './kit/controls.tsx'
import { Icon } from './kit/Icon.tsx'
import { go } from './router.ts'
export function Top({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="a-top"><IconButton label="Back to the map" side="right" onClick={() => go('')}><Icon name="back" /></IconButton><h1>{title}</h1>{children}</header>
}
