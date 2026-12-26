import type { FacingView } from '../shared/facing'
import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { splitOf, working, type Place, type Split } from '../shared/stats'
import type { Segment, State } from '../shared/types'

export const STATE_NAME: Record<State, string> = { locked_in: 'Locked in', drifting: 'Drifting', stuck: 'Stuck', away: 'Away', break: 'Break', private: 'Private', unscored: 'Checking' }
/** What to call the current state. Time that can't be judged yet is never shown as a verdict of its own. */
export const liveName = (s: { state: State; app: string; mode: string }): string => (s.state !== 'unscored' ? STATE_NAME[s.state] : !s.app ? 'Waiting for your work' : s.mode === 'off' ? 'New app' : 'Checking')
/** What the webcam sees, so you can tell it is working. */
export const CAMERA: Record<FacingView, string> = { learning: 'Camera: look at the screen while it learns your position', facing: 'Camera: facing the screen', turned: "Camera: you're turned away", unseen: "Camera: can't see your face" }
export const hm = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
/** 0.5 becomes "30s", 95 becomes "1h 35m". */
export const dur = (min: number): string => {
  if (min > 0 && min < 1) return `${Math.max(1, Math.round(min * 60))}s`
  const m = Math.round(min)
  return m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`
}

interface Tip { x: number; y: number; body: ReactNode }
function Tooltip({ tip }: { tip: Tip | null }) {
  if (!tip) return null
  const left = Math.min(Math.max(8, tip.x + 14), innerWidth - 284)
  return createPortal(<div className="tip" role="status" style={tip.y > 130 ? { left, bottom: innerHeight - tip.y + 14 } : { left, top: tip.y + 18 }}>{tip.body}</div>, document.body)
}

export function merge(segments: Segment[]): Segment[] {
  const out: Segment[] = []
  for (const s of segments) {
    const l = out.at(-1)
    if (l && l.state === s.state && s.start - l.end < 5000) l.end = s.end; else out.push({ ...s })
  }
  return out
}

/** One or more sessions as a flat strip. Hover or arrow keys name each part, so it never relies on color alone. */
export function Trace({ segments, from, to, height, explore = false, children, label }: { segments: Segment[]; from: number; to: number; height: number; explore?: boolean; children?: ReactNode; label?: string }) {
  const [tip, setTip] = useState<(Tip & { at: number }) | null>(null)
  const pct = (t: number) => ((t - from) / Math.max(1, to - from)) * 100
  const show = (s: Segment | undefined, box: DOMRect) => setTip(s ? {
    at: s.start, x: box.left + (pct((s.start + s.end) / 2) / 100) * box.width, y: box.top,
    body: <><b>{STATE_NAME[s.state]}, {dur((s.end - s.start) / 60000)}</b>{s.state !== 'private' && (s.place || s.app) ? <>{s.place || s.app}<br /></> : null}{s.activity ? <>{s.activity}<br /></> : null}{hm(s.start)}</>
  } : null)
  const move = (e: MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), t = from + ((e.clientX - box.left) / box.width) * (to - from)
    show(segments.find((s) => t >= s.start && t < s.end && s.state !== 'unscored'), box)
  }
  const key = (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = segments.findIndex((s) => s.start === tip?.at)
    show(segments[i < 0 ? 0 : Math.min(segments.length - 1, Math.max(0, i + d))], e.currentTarget.getBoundingClientRect())
  }
  const on = explore ? { tabIndex: 0, onMouseMove: move, onMouseLeave: () => setTip(null), onKeyDown: key, onBlur: () => setTip(null) } : {}
  return <div className="trace" style={{ height }} role={children ? 'group' : 'img'} aria-label={label ?? describe(splitOf(segments))} {...on}>
    <div className="clip">{merge(segments).filter((s) => s.state !== 'unscored').map((s) => <i key={s.start} className={`t-${s.state}`} style={{ left: `${pct(s.start)}%`, width: `${pct(s.end) - pct(s.start)}%` }} />)}</div>
    {tip && <div className="cross" style={{ left: `${pct(tip.at)}%` }} />}
    {children}
    <Tooltip tip={tip} />
  </div>
}

const describe = (s: Split) => `Working ${dur(working(s))}, of which stuck ${dur(s.stuck)}. Drifting ${dur(s.drifting)}. Away ${dur(s.away)}.`

export function Ticks({ from, to, at, format }: { from: number; to: number; at: number[]; format(t: number): string }) {
  return <div className="ticks">{at.map((t) => { const p = ((t - from) / (to - from)) * 100; return <span key={t} className={p < 3 ? 'first' : p > 97 ? 'last' : ''} style={{ left: `${p}%` }}>{format(t)}</span> })}</div>
}

export function Key({ split, values = true }: { split?: Split; values?: boolean }) {
  const rows = [['locked_in', 'Locked in', split?.focused], ['stuck', 'Stuck', split?.stuck], ['drifting', 'Drifting', split?.drifting], ['away', 'Away', split?.away], ['other', 'Break or private', split?.other]] as const
  return <div className="key">{rows.filter(([k, , v]) => (split ? (v ?? 0) > 0 : k !== 'away' && k !== 'other')).map(([k, n, v]) => <span key={k}><i className={`c-${k}`} />{n}{values && v !== undefined ? <> <b>{dur(v)}</b></> : null}</span>)}</div>
}

const NICE = [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720, 960, 1440]
export interface Column { key: number; label: string; name: string; split: Split; strong?: boolean }

const PARTS = ['focused', 'stuck', 'drifting'] as const
const PART_CLASS = { focused: 'c-locked_in', stuck: 'c-stuck', drifting: 'c-drifting' }

/** Stacked columns in minutes: focused, stuck, drifting. */
export function Columns({ items, height }: { items: Column[]; height: number }) {
  const [tip, setTip] = useState<Tip | null>(null)
  const most = Math.max(5, ...items.map((i) => working(i.split) + i.split.drifting)), top = NICE.find((n) => n >= most) ?? most
  const show = (c: Column, el: HTMLElement) => {
    const b = el.getBoundingClientRect(), h = ((working(c.split) + c.split.drifting) / top) * height
    setTip({ x: b.left + b.width / 2, y: b.bottom - h, body: <><b>{c.name}</b>Focused {dur(c.split.focused)}<br />Stuck {dur(c.split.stuck)}<br />Drifting {dur(c.split.drifting)}</> })
  }
  return <div><div className="bars" style={{ height }}>
    {[1, .5].map((k) => <div key={k} className="grid" style={{ top: height * (1 - k) }}><span>{dur(top * k)}</span></div>)}<div className="grid base" style={{ top: height }} />
    {items.map((c) => <button type="button" key={c.key} className="slot" aria-label={`${c.name}: focused ${dur(c.split.focused)}, stuck ${dur(c.split.stuck)}, drifting ${dur(c.split.drifting)}`}
      onMouseEnter={(e) => show(c, e.currentTarget)} onMouseLeave={() => setTip(null)} onFocus={(e) => show(c, e.currentTarget)} onBlur={() => setTip(null)}>
      {PARTS.map((k) => c.split[k] > 0 && <i key={k} className={PART_CLASS[k]} style={{ height: Math.max(2, (c.split[k] / top) * height - 2) }} />)}
    </button>)}
  </div><div className="barlabels" aria-hidden>{items.map((c) => <span key={c.key} className={c.strong ? 'on' : ''}>{c.label}</span>)}</div><Tooltip tip={tip} /></div>
}

export function Places({ places, max = 6 }: { places: Place[]; max?: number }) {
  const rest = places.slice(max), rows = [...places.slice(0, max)]
  if (rest.length) rows.push(rest.reduce((a, p) => ({ place: a.place, working: a.working + p.working, drifting: a.drifting + p.drifting }), { place: `${rest.length} more`, working: 0, drifting: 0 }))
  const top = Math.max(...rows.map((p) => p.working + p.drifting))
  const [tip, setTip] = useState<Tip | null>(null)
  return <ul className="places" onMouseLeave={() => setTip(null)}>{rows.map((p) => <li key={p.place} onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, body: <><b>{p.place}</b>Working {dur(p.working)}<br />Drifting {dur(p.drifting)}</> })}>
    <span className="name">{p.place}</span>
    <span className="track">{p.working > 0 && <i className="c-locked_in" style={{ width: `${(p.working / top) * 78}%` }} />}{p.drifting > 0 && <i className="c-drifting" style={{ width: `${(p.drifting / top) * 78}%` }} />}<span>{dur(p.working + p.drifting)}</span></span>
  </li>)}<Tooltip tip={tip} /></ul>
}

/** A titled chart with its numbers one click away. */
export function ChartPanel({ title, head, rows, children }: { title: string; head: string[]; rows: (string | number)[][] | null; children: ReactNode }) {
  const [table, set] = useState(false)
  return <section className="sect"><header><h2>{title}</h2>{rows && <button className="btn quiet" onClick={() => set(!table)}>{table ? 'Show chart' : 'Show table'}</button>}</header>
    {table && rows ? <div className="scroll"><table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div> : children}</section>
}
