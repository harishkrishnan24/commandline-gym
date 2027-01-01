/** A tiny Markdown renderer for lesson text. It builds React elements, never HTML, so text cannot inject markup. */
import { Fragment, type ReactNode } from 'react'
import { normKey } from '../sim/keys.ts'
import { Keycap } from './kit/Keycap.tsx'

export type Inline =
  | { t: 'text'; s: string } | { t: 'code'; s: string }
  | { t: 'bold'; c: Inline[] } | { t: 'italic'; c: Inline[] } | { t: 'link'; href: string; c: Inline[] }
export type Block = { t: 'p'; c: Inline[] } | { t: 'ul'; items: Inline[][] } | { t: 'ol'; start: number; items: Inline[][] } | { t: 'pre'; s: string }
export type Vars = Record<string, string>

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (Object.hasOwn(vars, k) ? vars[k] : m)) : s)
const INLINE = /\\([\\`*[\]{}<>])|(`+)(.+?)(?<!`)\2(?!`)|\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)|\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)|\[([^\]]+)\]\(([^)\s]+)\)/s
const safe = (href: string) => /^(https?:\/\/|#)/i.test(href)

export function parseInline(src: string, vars?: Vars): Inline[] {
  const out: Inline[] = []
  const text = (s: string) => {
    if (!s) return
    const last = out[out.length - 1]
    if (last?.t === 'text') last.s += s
    else out.push({ t: 'text', s })
  }
  let rest = src
  for (let m = INLINE.exec(rest); m; m = INLINE.exec(rest)) {
    text(fill(rest.slice(0, m.index), vars))
    const [all, esc, , code, bold, italic, label, href] = m
    if (esc) text(esc)
    // `` `a` `` keeps its inner backticks; one padding space on each side is dropped.
    else if (code !== undefined) out.push({ t: 'code', s: fill(/^ .*\S.* $/s.test(code) ? code.slice(1, -1) : code, vars) })
    else if (bold) out.push({ t: 'bold', c: parseInline(bold, vars) })
    else if (italic) out.push({ t: 'italic', c: parseInline(italic, vars) })
    else if (safe(href)) out.push({ t: 'link', href, c: parseInline(label, vars) })
    else text(fill(label, vars))
    rest = rest.slice(m.index + all.length)
  }
  text(fill(rest, vars))
  return out
}

export function parseMd(src: string, vars?: Vars): Block[] {
  const out: Block[] = []
  let para: string[] = [], list: { start: number | null; items: string[] } | null = null
  const flush = () => {
    if (para.length) out.push({ t: 'p', c: parseInline(para.join(' '), vars) })
    if (list) {
      const items = list.items.map(i => parseInline(i, vars))
      out.push(list.start === null ? { t: 'ul', items } : { t: 'ol', start: list.start, items })
    }
    para = []; list = null
  }
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      flush()
      const body: string[] = []
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i])
      out.push({ t: 'pre', s: fill(body.join('\n'), vars) })
      continue
    }
    const item = /^\s*(?:[-*]|(\d+)[.)])\s+(.*)$/.exec(line)
    if (item) {
      const start = item[1] === undefined ? null : Number(item[1])
      if (!list || (list.start === null) !== (start === null)) { flush(); list = { start, items: [] } }
      list.items.push(item[2])
    } else if (!line.trim()) flush()
    else if (list) list.items[list.items.length - 1] += ' ' + line.trim()
    else para.push(line.trim())
  }
  flush()
  return out
}

/** "ciw<Esc>" -> "ciw", then a key. Anything in angle brackets that is not a key name stays text. */
export function codeParts(s: string): ({ text: string } | { key: string })[] {
  const out: ({ text: string } | { key: string })[] = []
  let from = 0
  for (const m of s.matchAll(/<([^<>\s]+|[CMA]-[<>])>/gi)) {
    const key = normKey(m[1])
    if (!key) continue
    if (m.index > from) out.push({ text: s.slice(from, m.index) })
    out.push({ key })
    from = m.index + m[0].length
  }
  if (from < s.length) out.push({ text: s.slice(from) })
  return out
}

const inline = (nodes: Inline[]): ReactNode => nodes.map((n, i) => {
  if (n.t === 'text') return <Fragment key={i}>{n.s}</Fragment>
  if (n.t === 'bold') return <strong key={i}>{inline(n.c)}</strong>
  if (n.t === 'italic') return <em key={i}>{inline(n.c)}</em>
  if (n.t === 'link') return n.href.startsWith('#')
    ? <a key={i} href={n.href}>{inline(n.c)}</a>
    : <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">{inline(n.c)}</a>
  return <span key={i} className="k-code">{codeParts(n.s).map((p, j) => ('key' in p ? <Keycap key={j} k={p.key} size="sm" /> : <code key={j}>{p.text}</code>))}</span>
})

export function Md({ text, vars, className = '' }: { text: string; /** Values for {name} placeholders. Without it they are left alone. */ vars?: Vars; className?: string }) {
  return (
    <div className={`k-md ${className}`}>
      {parseMd(text, vars).map((b, i) =>
        b.t === 'p' ? <p key={i}>{inline(b.c)}</p>
          : b.t === 'pre' ? <pre key={i} tabIndex={0}><code>{b.s}</code></pre>
            : b.t === 'ul' ? <ul key={i}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ul>
              : <ol key={i} start={b.start}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ol>)}
    </div>
  )
}
