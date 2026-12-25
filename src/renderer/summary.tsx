import type { CriterionStatus, Summary } from '../shared/types'
import { splitOf } from '../shared/stats'
import { dur, hm, Key, Ticks, Trace } from './charts'
import { StepList } from './parts'

const MODE = { local: 'Judged by local AI. Nothing left this machine.', byok: 'Judged by AI through your own key.', off: 'AI was off. You marked the apps.' }
export function placesOf(s: Summary) {
  const m = new Map<string, { place: string; working: number; drifting: number }>()
  for (const x of s.segments) {
    const name = x.place || x.app
    if (!name || !['locked_in', 'stuck', 'drifting'].includes(x.state)) continue
    const p = m.get(name) ?? { place: name, working: 0, drifting: 0 }
    p[x.state === 'drifting' ? 'drifting' : 'working'] += (x.end - x.start) / 60000
    m.set(name, p)
  }
  return [...m.values()].sort((a, b) => b.working + b.drifting - a.working - a.drifting)
}

const STATUS: Record<CriterionStatus, string> = { met: 'Met', partial: 'Partly met', unverified: 'Unverified' }

/** One session's own stats. */
export function SummaryView({ s }: { s: Summary }) {
  const f = s.focus, o = s.output, split = splitOf(s.segments), places = placesOf(s), len = Math.max(1, s.end - s.start)
  const step = [60, 120, 300, 600, 900, 1800, 3600].find((x) => len / 1000 / x <= 7) ?? 7200
  const ticks = Array.from({ length: Math.floor(len / 1000 / step) + 1 }, (_, i) => s.start + i * step * 1000)
  return <article className="stack" style={{ gap: 36 }}>
    <div className="figs"><div className="fig"><div className={`big${f.value === null ? ' words' : ''}`}>{f.value === null ? 'Not scored' : `${f.value}%`}</div><span>focus, {dur(f.lockedMin + f.stuckMin)} working of {dur(f.scoredMin)} scored</span></div>
      <div className="fig"><strong>{dur(s.claimedMin)}</strong><span>long, {dur(s.plannedMin)} planned</span></div>
      <div className="fig"><strong>{dur(f.driftingMin)}</strong><span>drifting, {s.driftEpisodes} {s.driftEpisodes === 1 ? 'time' : 'times'}</span></div>
      <div className="fig"><strong>{!s.criteria.length ? 'None' : o.value === null ? (o.label === 'self-reported' ? 'Self-reported' : 'Unverified') : `${o.points} of ${o.of}`}</strong><span>{!s.criteria.length ? 'goals set' : o.value === null ? 'goals' : 'goals met'}</span></div></div>
    <section><Trace segments={s.segments} from={s.start} to={s.end} height={54} explore /><Ticks from={s.start} to={s.end} at={ticks} format={(t) => dur((t - s.start) / 60000)} /><div style={{ marginTop: 10 }}><Key split={split} /></div></section>
    {!!s.steps?.length && <section><h2>What you worked on</h2><StepList steps={s.steps} /><p className="hint" style={{ marginTop: 6 }}>Written by local AI from text on your screen. The word counts are measured. Only what you paste is checked against your goals.</p></section>}
    <div className="thirds">
      <section><h2>Where the time went</h2>{places.length ? <ul className="lines">{places.map((p) => <li key={p.place}><span className="name">{p.place}</span><span className={p.working ? '' : 'lostt'}>{p.working ? dur(p.working) : `${dur(p.drifting)} drifting`}</span>{p.working > 0 && p.drifting > 0 && <small>and {dur(p.drifting)} drifting</small>}</li>)}</ul> : <p className="hint">No app could be judged in this session.</p>}</section>
      <section><h2>Goals</h2>{s.criteria.length ? <ul className="lines">{s.criteria.map((c, i) => <li key={i}><span>{c.criterion}</span><span>{c.how === 'self-reported' ? (c.status === 'met' ? 'Ticked by you' : 'Not ticked') : STATUS[c.status]}</span>{c.quote && <q>{c.quote}</q>}{c.note && <small>{c.note}</small>}</li>)}</ul> : <p className="hint">No goals were set.</p>}
        {s.words && <p className="hint" style={{ marginTop: 6 }}>{s.words.total.toLocaleString()} words{s.words.added !== null ? `, ${s.words.added >= 0 ? '+' : ''}${s.words.added.toLocaleString()} this session` : ''}.</p>}
        {s.criteria.some((c) => c.quote) && <p className="hint" style={{ marginTop: 6 }}>Each quote is really in your work. Whether it proves the point is the model's judgement, so read it.</p>}
        {s.uncheckedChars > 0 && <p className="hint">{s.uncheckedChars.toLocaleString()} characters of the pasted work were not checked.</p>}</section>
      <section><h2>Alerts</h2>{s.alerts.length ? <ul className="lines">{s.alerts.map((a) => <li key={a.id}><span>{a.text}</span><span>{hm(a.t)}</span></li>)}</ul> : <p className="hint">None this session.</p>}
        <h2 style={{ marginTop: 28 }}>Next time</h2><p>{s.change}</p><ul className="hint" style={{ marginTop: 8 }}>{s.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>
    </div>
    <p className="hint">{MODE[s.mode]} Stuck time counts as working.{f.notScoredMin > 0 ? ` ${dur(f.notScoredMin)} was not scored: breaks, private windows, or not enough evidence.` : ''} {s.switches} app {s.switches === 1 ? 'switch' : 'switches'}{s.input ? `, ${s.input.keys.toLocaleString()} keys, ${s.input.clicks.toLocaleString()} clicks and ${s.input.scrolls.toLocaleString()} scrolls counted` : ''}.{s.observed.length ? ` Seen on screen, not verified: ${s.observed.join('; ')}.` : ''}</p>
  </article>
}
