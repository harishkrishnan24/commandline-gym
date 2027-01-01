/**
 * Every sound is made here with Web Audio; there are no files. Each one means something:
 * moving forward rises and moving back falls, further moves travel further, undo plays like
 * a tape in reverse, and mistakes are a soft low knock.
 */
import type { Ev } from '../sim/screen.ts'

export type SoundName = 'move' | 'delete' | 'yank' | 'put' | 'undo' | 'insert' | 'mode' | 'success' | 'fail' | 'step' | 'win' | 'power' | 'badge' | 'rusty'
export interface SoundOptions { /** -1 back, 1 forward */ dir?: -1 | 1; /** 0 one step, 1 the whole file */ dist?: number; /** Vim mode just entered */ mode?: string }

interface Rig { ctx: AudioContext; out: GainNode; room: GainNode; hiss: AudioBuffer }
let rig: Rig | null = null, dead = false, enabled = true, volume = 0.6
let busy = 0
const lastAt: Partial<Record<SoundName, number>> = {}
/** Shortest gap between two of the same sound, in ms, so held keys purr instead of buzzing. */
const GAP: Record<SoundName, number> = { insert: 28, move: 45, delete: 70, yank: 90, put: 90, undo: 90, mode: 90, success: 120, fail: 160, step: 300, win: 800, power: 800, badge: 400, rusty: 400 }

const level = () => (enabled ? volume * volume * 1.4 : 0)
function start(): Rig | null {
  if (rig || dead) return rig
  const AC = globalThis.AudioContext as typeof AudioContext | undefined
  if (!AC) { dead = true; return null }
  // Browsers refuse audio before the first click or key, and complain about trying.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null
  try {
    const ctx = new AC({ latencyHint: 'interactive' })
    const out = ctx.createGain(), soft = ctx.createBiquadFilter(), limit = ctx.createDynamicsCompressor()
    out.gain.value = level()
    soft.type = 'lowpass'; soft.frequency.value = 7000
    out.connect(soft).connect(limit).connect(ctx.destination)
    const noise = (sec: number, fade: number) => {
      const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** fade
      return b
    }
    const verb = ctx.createConvolver(), room = ctx.createGain()
    verb.buffer = noise(0.9, 3)
    room.gain.value = 0.16
    room.connect(verb).connect(out)
    return (rig = { ctx, out, room, hiss: noise(1, 0) })
  } catch { dead = true; return null }
}

interface Note { f: number; /** glide to */ to?: number; at?: number; len: number; gain: number; wave?: OscillatorType; /** seconds to full volume; long values feel reversed */ attack?: number; wet?: boolean; cut?: number }
/** Shapes `src` (heard through `tail`) into a note, and cleans up after it. */
function envelope(r: Rig, src: AudioScheduledSourceNode, tail: AudioNode, { at = 0, len, gain, attack = 0.004, wet, cut }: Note) {
  const t = r.ctx.currentTime + at, g = r.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(len, attack + 0.015))
  if (cut) { const f = r.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; tail = tail.connect(f) }
  tail.connect(g).connect(r.out)
  if (wet) g.connect(r.room)
  busy++
  src.onended = () => { busy--; g.disconnect() }
  src.start(t)
  src.stop(t + len + 0.05)
  return t
}
function note(r: Rig, n: Note) {
  const o = r.ctx.createOscillator()
  o.type = n.wave ?? 'sine'
  const t = envelope(r, o, o, n)
  o.frequency.setValueAtTime(n.f, t)
  if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t + n.len * 0.8)
}
/** Filtered noise: brushes, ticks and whooshes. `f` is the pitch of the filter. */
function brush(r: Rig, n: Note & { q?: number }) {
  const s = r.ctx.createBufferSource(), f = r.ctx.createBiquadFilter()
  s.buffer = r.hiss; s.loop = true; s.loopStart = Math.random() * 0.5
  f.type = 'bandpass'; f.Q.value = n.q ?? 1.2
  const t = r.ctx.currentTime + (n.at ?? 0)
  f.frequency.setValueAtTime(n.f, t)
  if (n.to) f.frequency.exponentialRampToValueAtTime(n.to, t + n.len)
  envelope(r, s, s.connect(f), n)
}
/** Notes of a pentatonic scale on C4. Any two of them sound fine together, whatever gets played. */
const tone = (i: number) => 261.63 * 2 ** ((Math.floor(i / 5) * 12 + [0, 2, 4, 7, 9][((i % 5) + 5) % 5]) / 12)

const PLAY: Record<SoundName, (r: Rig, o: SoundOptions) => void> = {
  move(r, { dir = 1, dist = 0.1 }) {
    const reach = 2 ** ((dir * (1 + dist * 11)) / 12)
    note(r, { f: dir > 0 ? 520 : 590, to: (dir > 0 ? 520 : 590) * reach, len: 0.05 + dist * 0.09, gain: 0.13, wave: 'triangle', cut: 2600 })
  },
  delete(r) {
    brush(r, { f: 2400, to: 420, len: 0.16, gain: 0.2 })
    note(r, { f: 330, to: 130, len: 0.14, gain: 0.16, wave: 'triangle', cut: 1400 })
  },
  yank(r) {
    note(r, { f: tone(7), len: 0.05, gain: 0.11, wave: 'triangle' })
    note(r, { f: tone(8), at: 0.055, len: 0.09, gain: 0.11, wave: 'triangle', wet: true })
  },
  put(r) {
    note(r, { f: 210, to: 105, len: 0.13, gain: 0.34 })
    note(r, { f: tone(5), at: 0.03, len: 0.1, gain: 0.08, wave: 'triangle', wet: true })
  },
  undo(r) {
    note(r, { f: 150, to: 360, len: 0.17, attack: 0.14, gain: 0.17, wave: 'triangle', cut: 1500 })
    brush(r, { f: 500, to: 2300, len: 0.17, attack: 0.14, gain: 0.11 })
  },
  insert(r) {
    brush(r, { f: 1700 + Math.random() * 900, len: 0.022, attack: 0.001, gain: 0.07 + Math.random() * 0.02, q: 2.5 })
    note(r, { f: 190 + Math.random() * 30, len: 0.022, gain: 0.03 })
  },
  mode(r, { mode = 'n' }) {
    const [a, b] = mode === 'n' ? [6, 4] : /^[iR]/.test(mode) ? [5, 7] : [4, 5]
    note(r, { f: tone(a), len: 0.08, gain: 0.1 })
    note(r, { f: tone(b), at: 0.06, len: 0.15, gain: 0.1, wet: true })
  },
  success(r) {
    note(r, { f: tone(5), len: 0.09, gain: 0.12 })
    note(r, { f: tone(8), at: 0.07, len: 0.2, gain: 0.12, wet: true })
  },
  fail(r) {
    note(r, { f: 185, to: 155, len: 0.12, gain: 0.24, cut: 600, wave: 'triangle' })
    note(r, { f: 155, to: 138, at: 0.1, len: 0.15, gain: 0.18, cut: 600, wave: 'triangle' })
  },
  step(r) { [5, 7, 9].forEach((n, i) => note(r, { f: tone(n), at: i * 0.075, len: 0.28, gain: 0.13, wet: true })) },
  win(r) {
    [5, 7, 8, 10, 12].forEach((n, i) => note(r, { f: tone(n), at: i * 0.095, len: 0.4, gain: 0.13, wet: true, wave: i % 2 ? 'sine' : 'triangle', cut: 3600 }))
    ;[0, 5, 7, 9].forEach(n => note(r, { f: tone(n), at: 0.5, len: 1.1, attack: 0.03, gain: 0.08, wet: true }))
  },
  power(r) {
    note(r, { f: 55, to: 220, len: 1, attack: 0.5, gain: 0.26, wave: 'sawtooth', cut: 480 })
    brush(r, { f: 200, to: 3200, len: 0.9, attack: 0.7, gain: 0.07 })
    ;[0, 2, 5, 8, 10].forEach((n, i) => note(r, { f: tone(n), at: 0.72 + i * 0.05, len: 1.1, attack: 0.02, gain: 0.085, wet: true }))
  },
  badge(r) {
    [10, 12, 14, 17].forEach((n, i) => {
      note(r, { f: tone(n), at: i * 0.06, len: 0.5, gain: 0.07, wet: true })
      note(r, { f: tone(n) * 2.76, at: i * 0.06, len: 0.12, gain: 0.018, wet: true }) // the metal in a bell
    })
  },
  rusty(r) { [0, 0.07, 0.11, 0.24, 0.29].forEach((at, i) => note(r, { f: 100 + (i % 2) * 12, at, len: 0.03 + (i % 3) * 0.02, gain: 0.07, wave: 'sawtooth', cut: 900 })) },
}

/** How far each Neovim motion reaches, negative for backwards. */
const REACH: Record<string, number> = {
  h: -0.03, l: 0.03, j: 0.08, k: -0.08, '<Left>': -0.03, '<Right>': 0.03, '<Down>': 0.08, '<Up>': -0.08, w: 0.2, e: 0.2, W: 0.28, E: 0.28, b: -0.2, B: -0.28, ge: -0.2,
  '0': -0.5, '^': -0.45, '$': 0.5, f: 0.35, t: 0.35, F: -0.35, T: -0.35, ';': 0.35, ',': -0.35, '{': -0.55, '}': 0.55, n: 0.6, N: -0.6, '*': 0.6, '#': -0.6, '%': 0.5,
  H: -0.6, M: 0.4, L: 0.6, gg: -1, G: 1, '<C-d>': 0.75, '<C-u>': -0.75, '<C-f>': 0.9, '<C-b>': -0.9,
}

export const sound = {
  play(name: SoundName, opts: SoundOptions = {}) {
    if (!enabled || !volume) return
    const now = Date.now()
    if (now - (lastAt[name] ?? 0) < GAP[name] || busy > 28) return
    const r = start()
    if (!r) return
    lastAt[name] = now
    if (r.ctx.state === 'suspended') void r.ctx.resume()
    PLAY[name](r, opts)
  },
  fromEvent(ev: Ev) {
    switch (ev.t) {
      case 'move': { const d = REACH[ev.kind] ?? 0.15; return sound.play('move', { dir: d < 0 ? -1 : 1, dist: Math.abs(d) }) }
      case 'delete': case 'yank': case 'put': case 'undo': case 'insert': case 'fail': return sound.play(ev.t)
      case 'mode': return sound.play('mode', { mode: ev.mode })
      case 'write': return sound.play('success')
      case 'run': return sound.play(ev.code ? 'fail' : 'success')
      case 'pane': return sound.play('mode', { mode: 'v' })
      case 'prefix': return sound.play('insert')
      case 'command': return // its parts have been heard already
    }
  },
  setEnabled(on: boolean) { enabled = on; rig?.out.gain.setTargetAtTime(level(), rig.ctx.currentTime, 0.02) },
  /** 0 to 1 */
  setVolume(v: number) { volume = Math.min(1, Math.max(0, v)); rig?.out.gain.setTargetAtTime(level(), rig.ctx.currentTime, 0.02) },
  get enabled() { return enabled },
  get volume() { return volume },
}
