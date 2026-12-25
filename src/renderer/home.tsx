import { useMemo, useState } from 'react'
import type { LiveStatus, SessionRecord } from '../shared/types'
import { addDays, computeStats, dayStart, focusRate, splitOf, working, type Day } from '../shared/stats'
import { ChartPanel, Columns, dur, Key, Places, type Column } from './charts'
import { clock } from './parts'
import { Shelf, Spine } from './shelf'

const hourName = (h: number) => new Date(2026, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }).replace(' ', '').toLowerCase()
const dayName = (t: number, o: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }) => new Date(t).toLocaleDateString([], o)
const dayRows = (days: Day[]) => days.map((d) => [dayName(d.day, { month: 'short', day: 'numeric' }), dur(working(d)), dur(d.drifting), focusRate(d) === null ? 'none' : `${focusRate(d)}%`])
type Open = (id: number, el: HTMLElement) => void

export function Home({ records, live, begin, open, goLive }: { records: SessionRecord[]; live: LiveStatus | null; begin(): void; open: Open; goLive(): void }) {
  const today = dayStart(Date.now()), week = useMemo(() => computeStats(records, addDays(today, -6), today), [records, today])
  const pull = [...week.places].sort((a, b) => b.drifting - a.drifting)[0], rate = focusRate(week.total)
  const now = live && <Spine as="button" className="now" tone="" title={live.task} pct={clock(live.elapsedSec)} min={live.elapsedSec / 60} seed={1} onClick={goLive} aria-label={`Session running: ${live.task}`} />
  return <div className="stack" style={{ gap: 18 }}>
    {week.sessions ? <div className="figs"><div className="fig lead"><strong>{dur(working(week.total))}</strong><span>worked in the last 7 days</span></div>
      <div className="fig"><strong>{rate === null ? 'None' : `${rate}%`}</strong><span>focus</span></div><div className="fig"><strong>{dur(week.longest)}</strong><span>longest stretch</span></div>
      <div className="fig"><strong>{week.sessions}</strong><span>{week.sessions === 1 ? 'session' : 'sessions'}</span></div>{pull && pull.drifting > 0 && <div className="fig"><strong>{dur(pull.drifting)}</strong><span>lost to {pull.place}</span></div>}</div>
      : <div className="tight"><h1>{records.length ? 'Nothing in the last 7 days' : live ? 'Your first book is being written' : 'Your shelf is empty'}</h1><p className="hint">{records.length ? 'Your older sessions are still on the shelf.' : 'Every session you finish becomes a book here. Open one to see how it went.'}</p>{!records.length && !live && <div style={{ marginTop: 10 }}><button className="btn go" onClick={begin}>Start your first session</button></div>}</div>}
    <Shelf items={records.slice(0, 40)} open={open} first={now} caption={records.length ? 'Wider books are longer sessions. Lighter books are more focused ones.' : ''} />
  </div>
}

export function LibraryPage({ records, open, begin }: { records: SessionRecord[]; open: Open; begin(): void }) {
  const [q, setQ] = useState(''), hit = records.filter((r) => r.task.toLowerCase().includes(q.trim().toLowerCase()))
  // One shelf per week, starting Monday.
  const shelves = new Map<number, SessionRecord[]>()
  for (const r of hit) { const d = dayStart(r.start), k = addDays(d, -((new Date(d).getDay() + 6) % 7)); shelves.set(k, [...(shelves.get(k) ?? []), r]) }
  const today = dayStart(Date.now()), monday = addDays(today, -((new Date(today).getDay() + 6) % 7))
  const name = (k: number) => (k === monday ? 'This week' : k === addDays(monday, -7) ? 'Last week' : `${dayName(k, { month: 'long', day: 'numeric' })} to ${dayName(addDays(k, 6), { month: 'long', day: 'numeric' })}`)
  return <div className="stack"><div className="row"><h1>Library</h1>{records.length > 0 && <input className="input push" style={{ width: 260 }} type="search" aria-label="Search your sessions" placeholder="Search your sessions" value={q} onChange={(e) => setQ(e.target.value)} />}</div>
    {!records.length && <div className="tight"><p className="hint">No sessions yet. Each one you finish is kept here, on this machine only.</p><div><button className="btn go" onClick={begin}>Start your first session</button></div></div>}
    {records.length > 0 && !hit.length && <p className="hint">No session matches "{q}".</p>}
    {[...shelves].map(([k, items]) => { const t = splitOf(items.flatMap((r) => r.segments)); return <section key={k}><div className="row" style={{ alignItems: 'baseline' }}><h2>{name(k)}</h2><span className="hint">{dur(working(t))} worked{focusRate(t) !== null ? `, ${focusRate(t)}% focus` : ''}</span></div><Shelf small items={items} open={open} caption="" /></section> })}</div>
}

const RANGES = [['7', '7 days'], ['30', '30 days'], ['all', 'All time']] as const
export function StatsPage({ records, begin }: { records: SessionRecord[]; begin(): void }) {
  const [range, setRange] = useState<'7' | '30' | 'all'>('7')
  const today = dayStart(Date.now())
  const s = useMemo(() => {
    const first = records.length ? dayStart(records.at(-1)!.start) : today
    return computeStats(records, range === 'all' ? Math.min(first, addDays(today, -6)) : addDays(today, 1 - Number(range)), today)
  }, [records, range, today])
  if (!records.length) return <div className="stack"><h1>Stats</h1><p className="hint">Stats start after your first session: how long you really worked, when you focus best, and what pulls you away.</p><div><button className="btn go" onClick={begin}>Start your first session</button></div></div>

  // Past two months a column per day is too thin to read, so group by week.
  const weekly = s.days.length > 62, groups: { key: number; days: Day[] }[] = []
  for (const [i, d] of s.days.entries()) { if (!weekly || i % 7 === 0) groups.push({ key: d.day, days: [] }); groups.at(-1)!.days.push(d) }
  const step = Math.ceil(groups.length / 9)
  const cols: Column[] = groups.map((g, i) => {
    const split = g.days.reduce((a, d) => ({ focused: a.focused + d.focused, stuck: a.stuck + d.stuck, drifting: a.drifting + d.drifting, away: a.away + d.away, other: a.other + d.other, unjudged: a.unjudged + d.unjudged }), { focused: 0, stuck: 0, drifting: 0, away: 0, other: 0, unjudged: 0 })
    return { key: g.key, split, name: weekly ? `Week of ${dayName(g.key, { month: 'long', day: 'numeric' })}` : dayName(g.key), label: (groups.length - 1 - i) % step ? '' : groups.length <= 7 ? dayName(g.key, { weekday: 'short' }) : dayName(g.key, { month: 'short', day: 'numeric' }), strong: g.key === today }
  })
  const hours: Column[] = s.hours.map((split, h) => ({ key: h, split, name: `${hourName(h)} to ${hourName((h + 1) % 24)}`, label: h % 3 ? '' : hourName(h) }))
  const best = s.hours.map((x, h) => ({ h, w: working(x) })).sort((a, b) => b.w - a.w)[0]!
  const pulls = s.places.filter((p) => p.drifting > 0).sort((a, b) => b.drifting - a.drifting), rate = focusRate(s.total)
  return <div className="stack" style={{ gap: 38 }}>
    <div className="row"><h1>Stats</h1><div className="seg push" role="radiogroup" aria-label="Time range">{RANGES.map(([v, n]) => <label key={v}><input type="radio" name="range" checked={range === v} onChange={() => setRange(v)} />{n}</label>)}</div></div>
    {s.sessions === 0 ? <p className="hint">No sessions in this range. Try a longer one.</p> : <>
      <section className="tight" style={{ gap: 18 }}><div className="figs">
        <div className="fig lead"><strong>{dur(working(s.total))}</strong><span>working</span></div>
        <div className="fig"><strong>{rate === null ? 'None' : `${rate}%`}</strong><span>focus</span></div>
        <div className="fig"><strong>{dur(s.longest)}</strong><span>longest stretch</span></div>
        <div className="fig"><strong>{s.sessions}</strong><span>{s.sessions === 1 ? 'session' : 'sessions'}</span></div>
        <div className="fig"><strong>{s.output ? `${s.output.points} of ${s.output.of}` : 'None'}</strong><span>goals met</span></div></div>
        <Key split={s.total} /></section>
      <ChartPanel title={weekly ? 'Week by week' : 'Day by day'} head={['Day', 'Working', 'Drifting', 'Focus']} rows={dayRows(s.days.filter((d) => working(d) + d.drifting > 0))}>
        <Columns items={cols} height={180} /><div style={{ marginTop: 10 }}><Key /></div></ChartPanel>
      <div className="cols">
        <ChartPanel title="Time of day" head={['Hour', 'Working', 'Drifting']} rows={s.hours.map((x, h) => [hourName(h), dur(working(x)), dur(x.drifting)]).filter((_, h) => working(s.hours[h]!) + s.hours[h]!.drifting > 0)}>
          <Columns items={hours} height={150} />{best.w > 0 && <p className="hint" style={{ marginTop: 8 }}>Most of your working time falls around {hourName(best.h)}.</p>}</ChartPanel>
        <ChartPanel title="Sites and apps" head={['Site or app', 'Working', 'Drifting']} rows={s.places.map((p) => [p.place, dur(p.working), dur(p.drifting)])}>
          <Places places={s.places} />{pulls[0] && <p className="hint" style={{ marginTop: 14 }}>{pulls[0].place} pulled you away the most: {dur(pulls[0].drifting)}.</p>}</ChartPanel>
      </div></>}
  </div>
}
