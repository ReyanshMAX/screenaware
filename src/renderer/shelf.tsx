import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { SessionRecord } from '../shared/types'
import { focusRate, splitOf } from '../shared/stats'
import { dur, hm } from './charts'

/** Shade is focus: lighter means more focused. The darkest shade is also used when nothing could be scored. */
export const toneOf = (focus: number | null) => `tone${focus === null ? 0 : focus >= 95 ? 5 : focus >= 88 ? 4 : focus >= 80 ? 3 : focus >= 70 ? 2 : focus >= 50 ? 1 : 0}`

/** Width is how long the session was. Height only varies so the row looks like real books. */
export function bookVars(min: number, seed: number): CSSProperties {
  return { '--bw': `${Math.round(Math.min(132, 50 + min * .5))}px`, '--bh': `${322 + (seed * 37 % 5) * 7}px` } as CSSProperties
}

export function Spine({ title, tone, pct, min, seed, className = '', children, as: Tag = 'div', ...rest }: { title: string; tone: string; pct: string; min: number; seed: number; className?: string; children?: ReactNode; as?: 'div' | 'button' } & Record<string, unknown>) {
  return <Tag className={`book ${tone} ${50 + min * .5 >= 60 ? 'wide' : ''} ${className}`} style={bookVars(min, seed)} {...rest}>
    <span className="cover">{children}<span className="t"><b>{title}</b></span><span className="p">{pct}</span></span></Tag>
}

export const when = (t: number) => `${new Date(t).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, ${hm(t)}`

export function Shelf({ items, open, small, caption, first }: { items: SessionRecord[]; open(id: number, el: HTMLElement): void; small?: boolean; caption?: string; first?: ReactNode }) {
  const [over, setOver] = useState<SessionRecord | null>(null), row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // A mouse wheel moves the shelf sideways, but only while there is more shelf in that direction.
    const el = row.current!
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      const max = el.scrollWidth - el.clientWidth
      if ((e.deltaY > 0 && el.scrollLeft < max - 1) || (e.deltaY < 0 && el.scrollLeft > 0)) { e.preventDefault(); el.scrollLeft += e.deltaY }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const s = over && splitOf(over.segments), rate = s && focusRate(s)
  return <div><div className={`shelf${small ? ' small' : ''}`}><div className="books" ref={row} onMouseLeave={() => setOver(null)}>{first}
    {items.map((r) => { const x = splitOf(r.segments), f = focusRate(x), min = (r.end - r.start) / 60000; return <Spine key={r.id} as="button" title={r.task} tone={toneOf(f)} pct={f === null ? '' : `${f}%`} min={min} seed={r.id}
      aria-label={`${r.task}. ${when(r.start)}. ${dur(min)}${f === null ? '' : `, ${f}% focus`}`} onMouseEnter={() => setOver(r)} onFocus={() => setOver(r)} onBlur={() => setOver(null)} onClick={(e: React.MouseEvent<HTMLElement>) => open(r.id, e.currentTarget)} /> })}</div></div>
    {caption !== undefined && <div className="caption">{over && s ? <><b>{over.task}</b><span className="hint">{when(over.start)}. {dur((over.end - over.start) / 60000)}{rate !== null ? `, ${rate}% focus` : ''}{s.drifting ? `, ${dur(s.drifting)} drifting` : ''}</span></> : <span className="hint">{caption}</span>}</div>}</div>
}
