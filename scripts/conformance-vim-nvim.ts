/** Runs real Neovim and talks to it over its own message protocol (MessagePack on stdin and stdout). */
import { spawn, type ChildProcess } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

function encode(x: unknown): Buffer {
  if (typeof x === 'boolean') return Buffer.from([x ? 0xc3 : 0xc2])
  if (typeof x === 'number') return Buffer.from([0xce, (x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255])
  if (typeof x === 'string') { const b = Buffer.from(x), h = Buffer.alloc(5); h[0] = 0xdb; h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]) }
  if (Array.isArray(x)) { const h = Buffer.alloc(5); h[0] = 0xdd; h.writeUInt32BE(x.length, 1); return Buffer.concat([h, ...x.map(encode)]) }
  const kv = Object.entries(x as object), h = Buffer.alloc(5)
  h[0] = 0xdf; h.writeUInt32BE(kv.length, 1)
  return Buffer.concat([h, ...kv.flat().map(encode)])
}
class Short extends Error {}
/** Reads one value at `i`; throws Short when the rest has not arrived yet. */
function decode(b: Buffer, i: number): [unknown, number] {
  const need = (n: number) => { if (i + n > b.length) throw new Short() }
  const size = (w: number) => { need(w); const n = b.readUIntBE(i, w); i += w; return n }
  const str = (n: number): [unknown, number] => { need(n); return [b.toString('utf8', i, i + n), i + n] }
  const arr = (n: number): [unknown, number] => { const out: unknown[] = []; while (n--) { let x; [x, i] = decode(b, i); out.push(x) } return [out, i] }
  const map = (n: number): [unknown, number] => { const [kv, j] = arr(n * 2) as [unknown[], number], o: Record<string, unknown> = {}; for (let k = 0; k < kv.length; k += 2) o[String(kv[k])] = kv[k + 1]; return [o, j] }
  const skip = (n: number): [unknown, number] => { need(n); return [null, i + n] }
  need(1)
  const t = b[i++]
  if (t < 0x80) return [t, i]
  if (t < 0x90) return map(t & 15)
  if (t < 0xa0) return arr(t & 15)
  if (t < 0xc0) return str(t & 31)
  if (t >= 0xe0) return [t - 256, i]
  if (t <= 0xc3) return [t === 0xc0 ? null : t === 0xc3, i]
  if (t <= 0xc6) return str(size(1 << (t - 0xc4)))
  if (t <= 0xc9) return skip(size(1 << (t - 0xc7)) + 1)
  if (t <= 0xcb) return skip(t === 0xca ? 4 : 8)
  if (t <= 0xcf) { const w = 1 << (t - 0xcc); if (w < 8) return [size(w), i]; need(8); return [Number(b.readBigUInt64BE(i)), i + 8] }
  if (t <= 0xd3) { const w = 1 << (t - 0xd0); need(w); return [w < 8 ? b.readIntBE(i, w) : Number(b.readBigInt64BE(i)), i + w] }
  if (t <= 0xd8) return skip((1 << (t - 0xd4)) + 1)
  if (t <= 0xdb) return str(size(1 << (t - 0xd9)))
  if (t <= 0xdd) return arr(size(t === 0xdc ? 2 : 4))
  return map(size(t === 0xde ? 2 : 4))
}

export class Nvim {
  #proc: ChildProcess
  #in: Buffer = Buffer.alloc(0)
  #id = 0
  #grid: string[][] = []
  #wait = new Map<number, { ok: (x: unknown) => void; no: (e: Error) => void }>()
  constructor(args: string[], cwd: string) {
    this.#proc = spawn('nvim', ['--embed', '--headless', '--clean', '-n', ...args], { cwd, stdio: ['pipe', 'pipe', 'ignore'] })
    this.#proc.on('error', e => this.#end(e))
    this.#proc.on('exit', () => this.#end(new Error('nvim stopped')))
    this.#proc.stdin!.on('error', () => {})
    this.#proc.stdout!.on('data', (d: Buffer) => {
      this.#in = Buffer.concat([this.#in, d])
      for (;;) {
        let m: unknown
        try { const [x, n] = decode(this.#in, 0); m = x; this.#in = this.#in.subarray(n) } catch (e) { if (e instanceof Short) return; throw e }
        if ((m as unknown[])[0] === 2) { for (const [name, ...calls] of (m as [number, string, [string, ...number[][]][]])[2]) for (const c of calls) this.#draw(name, c as never); continue }
        const [type, id, err, res] = m as [number, number, unknown, unknown], w = this.#wait.get(id)
        if (type !== 1 || !w) continue
        this.#wait.delete(id)
        if (err) w.no(new Error(JSON.stringify(err))); else w.ok(res)
      }
    })
  }
  #end(e: Error) { for (const w of this.#wait.values()) w.no(e); this.#wait.clear() }
  call(method: string, ...args: unknown[]): Promise<unknown> {
    const id = ++this.#id
    return new Promise((ok, no) => {
      const t = setTimeout(() => { this.#wait.delete(id); no(new Error(`nvim did not answer ${method}`)) }, 15000)
      this.#wait.set(id, { ok: x => { clearTimeout(t); ok(x) }, no: e => { clearTimeout(t); no(e) } })
      this.#proc.stdin!.write(encode([0, id, method, args]))
    })
  }
  lua(code: string, ...args: unknown[]) { return this.call('nvim_exec_lua', code, args) }
  /** Act as its terminal: without one, Neovim draws messages at other moments. */
  attach(cols: number, rows: number) { return this.call('nvim_ui_attach', cols, rows, { rgb: true, ext_linegrid: true }) }
  #draw(name: string, a: [number, number, number, number, number, number, number]) {
    if (name === 'grid_resize') this.#grid = Array.from({ length: a[2] }, () => Array<string>(a[1]).fill(' '))
    else if (name === 'grid_clear') for (const r of this.#grid) r.fill(' ')
    else if (name === 'grid_line') {
      let c = a[2], row = this.#grid[a[1]]
      for (const [text, , times = 1] of a[3] as unknown as [string, number?, number?][]) for (let i = 0; i < times; i++) row[c++] = text
    } else if (name === 'grid_scroll') {
      const [, top, bot, left, right, n] = a, old = this.#grid.map(r => [...r])
      for (let r = top; r < bot; r++) if (r + n >= top && r + n < bot) for (let c = left; c < right; c++) this.#grid[r][c] = old[r + n][c]
    }
  }
  get screen(): string[] { return this.#grid.map(r => r.join('').trimEnd()) }
  /** Type one key and pause. Asking whether Neovim is ready would itself make it redraw some messages. */
  async key(k: string, pause: number) {
    await this.call('nvim_input', k === '<' ? '<lt>' : k)
    await sleep(pause)
  }
  stop() { this.#proc.kill('SIGKILL') }
}
