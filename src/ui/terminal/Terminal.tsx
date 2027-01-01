import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type Ref, type RefObject } from 'react'
import { parseKeys } from '../../sim/keys.ts'
import type { App, Cell, Ev } from '../../sim/screen.ts'
import { calm, frameOf, play, type Frame, type FxBus } from './fx.ts'
import { announce, diffInput, pasteKeys, termKey, withCtrl, type Snap } from './input.ts'
import { bufferOf, cls, rowSig, rowText, toRuns } from './rows.ts'
import './terminal.css'

const nav = typeof navigator === 'undefined' ? '' : navigator.userAgent
const MAC = /Mac|iPhone|iPad/.test(nav)
const ANDROID = /Android/.test(nav)
/** The hidden field always holds this, so Backspace on a phone has something to delete. */
const REST = '\u200b'

export interface TerminalHandle { focus(): void }
export interface TerminalProps {
  app: App
  /** Change this after every key so the screen is drawn again. */
  version: number
  cols: number
  rows: number
  onKey: (key: string) => void
  /** Names the terminal for screen readers: "Neovim, backup.conf". */
  label: string
  fx?: FxBus
  autoFocus?: boolean
  readOnly?: boolean
  /** Text never gets smaller than this (px, for a font of usual width); the terminal scrolls sideways instead. */
  minFont?: number
  maxFont?: number
  /** Extra keys for touch screens. Defaults to coarse pointers only. */
  touchBar?: 'auto' | 'always' | 'never'
  ref?: Ref<TerminalHandle>
}

const Row = memo(function Row({ cells }: { cells: Cell[]; sig: string }) {
  const edge = cells[0]?.s.includes('status') && cells[cells.length - 1].s.includes('status')
  return (
    <div className="t-row" data-status={edge ? '' : undefined}>
      {toRuns(cells).map((r, i) =>
        r.arms ? <span key={i} className={`t-box ${cls(r.s)}`} data-arms={r.arms}>{r.text}</span>
          : r.solo ? <span key={i} className={`t-solo ${cls(r.s)}`}>{r.text}</span>
            : r.s ? <span key={i} className={cls(r.s)}>{r.text}</span> : r.text)}
    </div>
  )
}, (a, b) => a.sig === b.sig)

/** How many columns fit at a comfortable size, for choosing `cols` on small screens. */
export function useFitCols(ref: RefObject<HTMLElement | null>, { max = 80, min = 36, font = 15 } = {}): number {
  const [cols, setCols] = useState(max)
  useLayoutEffect(() => {
    if (!ref.current) return
    // Our terminal fonts are between 0.4 and 0.62 em wide; the terminal itself then fits exactly.
    const ro = new ResizeObserver(([e]) => setCols(Math.max(min, Math.min(max, Math.floor((e.contentRect.width - 36) / (font * 0.6))))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref, max, min, font])
  return cols
}

const BAR = ['<Esc>', 'ctrl', '<Tab>', '/', ':', '|', '<Left>', '<Down>', '<Up>', '<Right>']
const BAR_LABEL: Record<string, [string, string]> = {
  '<Esc>': ['Esc', 'Escape'], '<Tab>': ['Tab', 'Tab'], '/': ['/', 'Slash'], ':': [':', 'Colon'], '|': ['|', 'Pipe'], '<Left>': ['←', 'Left'], '<Down>': ['↓', 'Down'], '<Up>': ['↑', 'Up'], '<Right>': ['→', 'Right'],
}

export function Terminal({ app, version, cols, rows, onKey, label, fx, autoFocus, readOnly, minFont = 13, maxFont = 22, touchBar = 'auto', ref }: TerminalProps) {
  const frame = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLSpanElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const [font, setFont] = useState(0)
  const [focused, setFocused] = useState(false)
  const [ctrl, setCtrl] = useState(false)
  const [says, setSays] = useState('')
  const [tick, bump] = useReducer((n: number) => n + 1, 0)

  const screen = useMemo(() => app.render(cols, rows), [app, version, cols, rows])
  const buf = bufferOf(app)
  const cur = screen.cursor

  /* Fit: one probe measures the font's width, the container decides the size. */
  useLayoutEffect(() => {
    const fit = () => {
      const box = frame.current!, em = probe.current!.getBoundingClientRect().width / 40 / 50
      if (!em) return
      const pad = parseFloat(getComputedStyle(box).paddingLeft) * 2
      const size = Math.floor(((box.clientWidth - pad) / (cols * em)) * 20) / 20
      // Limits are meant for a font 0.6 em wide. Narrow faces such as VT323 look smaller, so they may grow further.
      const k = 0.6 / em
      setFont(Math.max(minFont * k, Math.min(maxFont * k, size)))
    }
    fit()
    // The probe changes size when a web font arrives or the theme changes, so it is watched too.
    const ro = new ResizeObserver(fit)
    ro.observe(frame.current!)
    ro.observe(probe.current!)
    return () => ro.disconnect()
  }, [cols, minFont, maxFont])

  /* Effects and announcements compare the last drawn screen with this one. */
  const queue = useRef<Ev[]>([])
  const heard = useRef<Ev[]>([])
  const shown = useRef<Frame | null>(null)
  useEffect(() => fx?.on(ev => { queue.current.push(ev); heard.current.push(ev); bump() }), [fx])
  useLayoutEffect(() => {
    const next = frameOf(screen, bufferOf(app)), prev = shown.current, evs = queue.current
    queue.current = []
    shown.current = next
    const same = prev && prev.screen.cols === cols && prev.screen.rows === rows
    if (same && (evs.length || prev.screen !== screen) && layer.current && grid.current && !calm()) play(layer.current, grid.current, prev, next, evs)
  }, [app, screen, tick, cols, rows])

  const snap = useRef<Snap | null>(null)
  useEffect(() => {
    const id = setTimeout(() => {
      const b = bufferOf(app), c = screen.cursor
      const next: Snap | null = b && b.mode !== 'c'
        ? { line: b.lines[b.cursor.row] ?? '', x: b.cursor.col, y: b.cursor.row, text: b.mode === 'i' || b.mode === 'R' }
        : c && { line: rowText(screen, c.y).trimEnd(), x: c.x, y: c.y, text: true }
      const text = snap.current ? announce(snap.current, next, heard.current) : ''
      heard.current = []
      snap.current = next
      // A repeated sentence is only read again if it differs, hence the invisible suffix.
      if (text) setSays(old => (old === text ? text + '\u00a0' : text))
    }, 160)
    return () => clearTimeout(id)
  }, [app, screen, tick])

  /* Keep the cursor in view when the terminal is wider than its box. */
  useLayoutEffect(() => {
    const box = frame.current!, g = grid.current!
    if (!cur || box.scrollWidth <= box.clientWidth + 1) return
    const cw = g.offsetWidth / cols, x = cur.x * cw, room = box.clientWidth - cw * 6
    if (x < box.scrollLeft + cw * 4) box.scrollLeft = x - cw * 4
    else if (x > box.scrollLeft + room) box.scrollLeft = x - room
  }, [cur, cols, font])

  /* Keyboard. */
  const send = (k: string) => { onKey(ctrl ? withCtrl(k) : k); if (ctrl) setCtrl(false) }
  const last = useRef(REST)
  // macOS swaps key repeat for an accent menu in editable fields. Commands need repeat and no accents,
  // so the field is only editable while typing text, or once someone's layout turns out to need dead keys.
  const [dead, setDead] = useState(false)
  const locked = MAC && !dead && !!buf?.mode && !['i', 'R', 'c'].includes(buf.mode) && !matchMedia('(pointer: coarse)').matches
  const reset = () => {
    const el = field.current
    last.current = REST
    if (!el) return
    el.value = REST
    el.setSelectionRange(1, 1) // new text has to land after the placeholder, or it looks like a deletion
  }
  const take = () => {
    const el = field.current!
    for (const k of diffInput(last.current, el.value)) send(k)
    last.current = el.value
  }
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const n = e.nativeEvent
    if (n.isComposing || n.keyCode === 229) return
    if (e.key === 'Dead') return setDead(true)
    const k = termKey({ key: e.key, code: e.code, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, shiftKey: e.shiftKey, getModifierState: s => n.getModifierState(s) }, MAC)
    if (!k) return
    e.preventDefault()
    e.stopPropagation()
    send(k)
  }
  const paste = (e: ClipboardEvent) => {
    e.preventDefault()
    pasteKeys(e.clipboardData.getData('text/plain')).forEach(onKey)
  }
  const focus = () => field.current?.focus({ preventScroll: true })
  useImperativeHandle(ref, () => ({ focus }), [])
  // Waits for the first measurement: until then the grid is hidden and cannot take focus.
  const ready = font > 0
  useEffect(() => { if (ready && autoFocus && !readOnly) focus() }, [ready, autoFocus, readOnly])

  const under = cur ? (screen.cells[cur.y]?.[cur.x]?.c ?? ' ') : ' '
  const place = cur ? { transform: `translate(${cur.x}ch, ${cur.y}lh)` } : undefined
  return (
    <div className="t-wrap" role="group" aria-label={label} data-focused={focused ? '' : undefined} data-readonly={readOnly ? '' : undefined}>
      <div className="t-frame" ref={frame} onClick={() => { if (!readOnly && getSelection()?.isCollapsed !== false) focus() }}>
        <span className="t-probe" ref={probe} aria-hidden="true">{'0'.repeat(40)}</span>
        <div className="t-grid" ref={grid} style={{ fontSize: font || 16, width: `${cols}ch`, height: `${rows}lh`, visibility: font ? undefined : 'hidden' } as CSSProperties}>
          {screen.cells.map((cells, y) => <Row key={y} cells={cells} sig={rowSig(cells)} />)}
          <div className="t-fx" ref={layer} aria-hidden="true" />
          {cur && !readOnly && (
            <div className={`t-cursor t-cur-${cur.shape}`} style={place} aria-hidden="true">
              {/* A new key restarts the blink, so the cursor only blinks once you pause. */}
              <span key={version}>{cur.shape === 'block' ? under : ''}</span>
            </div>
          )}
          {!readOnly && (
            <textarea ref={field} className="t-field" style={place} aria-label={`${label}. Type to use it. Shift and Tab together leave.`} defaultValue={REST} readOnly={locked} rows={1}
              autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} data-gramm="false"
              onKeyDown={keyDown} onPaste={paste} onFocus={() => { setFocused(true); reset() }} onBlur={() => { setFocused(false); reset() }}
              onInput={e => { const c = (e.nativeEvent as InputEvent).isComposing; if (ANDROID || !c) take(); if (!c) reset() }}
              onCompositionEnd={() => { take(); reset() }} />
          )}
        </div>
      </div>
      {!readOnly && <span className="t-cue" aria-hidden="true"><span className="t-cue-fine">Click to type</span><span className="t-cue-coarse">Tap to type</span></span>}
      {!readOnly && touchBar !== 'never' && (
        <div className="t-bar" role="toolbar" aria-label="Extra keys" data-always={touchBar === 'always' ? '' : undefined}>
          {BAR.map(k => (
            <button key={k} type="button" aria-label={k === 'ctrl' ? 'Control, for the next key' : BAR_LABEL[k][1]} aria-pressed={k === 'ctrl' ? ctrl : undefined}
              onMouseDown={e => e.preventDefault()}
              onClick={() => { if (k === 'ctrl') setCtrl(c => !c); else parseKeys(k).forEach(send); if (focused) focus() }}>{k === 'ctrl' ? 'Ctrl' : BAR_LABEL[k][0]}</button>
          ))}
        </div>
      )}
      <div className="t-sr" role="status" aria-live="polite">{says}</div>
    </div>
  )
}
