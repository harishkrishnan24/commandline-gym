/** Everything that opens above the page. UI SDK handles focus, Escape, outside presses and the top layer. */
import { useRef, useState, type ReactNode } from 'react'
import { Accordion as UiAccordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from '@ui-sdk/react/accordion'
import { Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemText, CommandList } from '@ui-sdk/react/command'
import { Dialog as UiDialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog'
import { Drawer as UiDrawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@ui-sdk/react/drawer'
import { createToaster, Toast as UiToast, ToastClose, ToastDescription, ToastRegion, ToastTitle } from '@ui-sdk/react/toast'
import { Icon, type IconName } from './Icon.tsx'
import { Keycap } from './Keycap.tsx'
import './kit.css'

const noMotion = () => document.documentElement.dataset.motion === 'off'

export interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Buttons along the bottom. */
  actions?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** A selector. By default focus starts on the first control in the body, or the last action, which is the main one. */
  initialFocus?: string
}
export function Dialog({ open, onOpenChange, title, description, children, actions, size = 'md', initialFocus }: DialogProps) {
  const box = useRef<HTMLDivElement>(null)
  const start = () => box.current?.querySelector<HTMLElement>('.k-body :is(a[href], button, input, textarea, select):not([disabled]), .k-actions > :last-child') ?? box.current
  return (
    <UiDialog open={open} onOpenChange={o => onOpenChange(o)}>
      <DialogBackdrop className="k-backdrop" />
      <DialogContent ref={box} className={`k-dialog k-dialog-${size}`} initialFocus={initialFocus ?? start}>
        <header className="k-head"><DialogTitle className="k-title">{title}</DialogTitle></header>
        {description && <DialogDescription className="k-desc">{description}</DialogDescription>}
        {children && <div className="k-body">{children}</div>}
        {actions && <footer className="k-actions">{actions}</footer>}
        <DialogClose className="k-icon-btn k-close" aria-label="Close"><Icon name="close" /></DialogClose>
      </DialogContent>
    </UiDialog>
  )
}

/** A reading panel: from the right on wide screens, from the bottom on narrow ones, where it can be swiped away. */
export function Drawer({ open, onOpenChange, title, description, children }: Omit<DialogProps, 'actions' | 'size' | 'initialFocus'>) {
  const [side, setSide] = useState<'right' | 'bottom'>('right')
  const [was, setWas] = useState(false)
  if (open !== was) {
    setWas(open)
    if (open) setSide(matchMedia('(max-width: 640px)').matches ? 'bottom' : 'right')
  }
  return (
    <UiDrawer open={open} onOpenChange={o => onOpenChange(o)} side={side} physics={noMotion() ? { response: 0.01, dampingRatio: 1 } : undefined}>
      <DrawerBackdrop className="k-backdrop k-backdrop-drawer" />
      <DrawerContent className="k-drawer" initialFocus="content">
        {side === 'bottom' && <span className="k-grip" aria-hidden="true" />}
        <header className="k-head"><DrawerTitle className="k-title">{title}</DrawerTitle></header>
        {description && <DrawerDescription className="k-desc">{description}</DrawerDescription>}
        <div className="k-scroll">{children}</div>
        <DrawerClose className="k-icon-btn k-close" aria-label="Close"><Icon name="close" /></DrawerClose>
      </DrawerContent>
    </UiDrawer>
  )
}

export type MoreKind = 'theory' | 'history' | 'expert' | 'pitfall'
const KINDS: Record<MoreKind, { name: string; icon: IconName }> = {
  theory: { name: 'Theory', icon: 'book' }, history: { name: 'History', icon: 'clock' }, expert: { name: 'Expert', icon: 'bolt' }, pitfall: { name: 'Pitfall', icon: 'warn' },
}
export interface AccordionEntry { id: string; title: string; kind?: MoreKind; body: ReactNode }
export function Accordion({ items, defaultOpen = [], multiple = true }: { items: AccordionEntry[]; defaultOpen?: string[]; multiple?: boolean }) {
  return (
    <UiAccordion defaultValue={defaultOpen} multiple={multiple} hiddenUntilFound className="k-acc">
      {items.map(({ id, title, kind, body }) => (
        <AccordionItem key={id} value={id} className="k-acc-item">
          <AccordionHeader className="k-acc-head">
            <AccordionTrigger className="k-acc-trigger">
              {kind && <span className="k-acc-icon"><Icon name={KINDS[kind].icon} size={22} /></span>}
              <span className="k-acc-title">{kind && <small>{KINDS[kind].name}</small>}{title}</span>
              <Icon name="chevron" className="k-acc-chev" />
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel className="k-acc-panel"><div className="k-acc-body">{body}</div></AccordionPanel>
        </AccordionItem>
      ))}
    </UiAccordion>
  )
}

export interface CommandEntry { id: string; group: string; label: string; hint?: string; /** Keys shown at the end, in Vim notation. */ keys?: string[]; /** More words the search should find. */ words?: string[]; run: () => void }
export interface CommandPaletteProps { open: boolean; onOpenChange: (open: boolean) => void; items: CommandEntry[]; placeholder?: string; label?: string }
export function CommandPalette({ open, onOpenChange, items, placeholder = 'Search lessons, commands and settings', label = 'Command palette' }: CommandPaletteProps) {
  const groups = [...new Set(items.map(i => i.group))]
  const act = (id: string) => { onOpenChange(false); items.find(i => i.id === id)?.run() }
  return (
    <UiDialog open={open} onOpenChange={o => onOpenChange(o)}>
      <DialogBackdrop className="k-backdrop" />
      <DialogContent className="k-dialog k-palette" aria-label={label} initialFocus="input">
        <Command onAction={act} className="k-cmd">
          <div className="k-cmd-search"><Icon name="search" /><CommandInput className="k-cmd-input" aria-label={placeholder} placeholder={placeholder} /><Keycap k="<Esc>" size="sm" /></div>
          <CommandEmpty className="k-cmd-empty">{s => <>Nothing matches <strong>{s.query}</strong>. Try a shorter word.</>}</CommandEmpty>
          <CommandList className="k-cmd-list" aria-label={label}>
            {groups.map(g => (
              <CommandGroup key={g} className="k-cmd-group">
                <CommandGroupLabel className="k-cmd-label">{g}</CommandGroupLabel>
                {items.filter(i => i.group === g).map(i => (
                  <CommandItem key={i.id} value={i.id} label={i.label} keywords={[i.hint ?? '', ...(i.words ?? [])].filter(Boolean)} className="k-cmd-item">
                    <span className="k-cmd-text"><CommandItemText>{i.label}</CommandItemText>{i.hint && <small>{i.hint}</small>}</span>
                    {i.keys && <span className="k-cmd-keys">{i.keys.map((k, n) => <Keycap key={n} k={k} size="sm" />)}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </UiDialog>
  )
}

const toaster = createToaster<ReactNode>()
export interface ToastInput { title: ReactNode; body?: ReactNode; icon?: ReactNode; tone?: 'default' | 'success' | 'error'; /** ms, default 5000 */ duration?: number }
/** Show a message from anywhere. Needs one mounted <Toaster />. Returns an id for toast.dismiss(id). */
export const toast = Object.assign(
  ({ title, body, icon, tone, duration }: ToastInput) => toaster({ title, description: body, type: tone ?? 'default', data: icon, ...(duration ? { duration } : {}) }),
  { dismiss: (id?: string) => toaster.dismiss(id) },
)
export function Toaster() {
  return (
    <ToastRegion toaster={toaster} side="bottom" align="end" className="k-toasts" aria-label="Messages">
      {t => (
        <UiToast className="k-toast">
          {t.data ? <span className="k-toast-icon">{t.data as ReactNode}</span> : null}
          <div className="k-toast-text"><ToastTitle className="k-toast-title" /><ToastDescription className="k-toast-body" /></div>
          <ToastClose className="k-icon-btn k-close" aria-label="Dismiss"><Icon name="close" size={18} /></ToastClose>
        </UiToast>
      )}
    </ToastRegion>
  )
}
