import type { CSSProperties } from 'react'
import type { LiveStatus, Receipt, Segment, State } from '../shared/types'

export const STATE_NAME: Record<State, string> = { locked_in: 'Locked In', drifting: 'Drifting', stuck: 'Stuck', away: 'Away', break: 'Break', private: 'Private', unscored: 'Unscored' }
export const clock = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60; return `${h ? `${h}:` : ''}${h ? String(m).padStart(2, '0') : m}:${String(s).padStart(2, '0')}` }
export const mins = (m: number) => { const s = Math.round(m * 60); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` }
const hm = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function Bar({ segments }: { segments: Segment[] }) {
  const merged: Segment[] = []
  for (const s of segments) {
    const l = merged.at(-1)
    if (l && l.state === s.state) l.end = s.end; else merged.push({ ...s })
  }
  const used = [...new Set(merged.map((s) => s.state))]
  const label = used.map((st) => `${STATE_NAME[st]} ${mins(segments.filter((s) => s.state === st).reduce((a, s) => a + s.end - s.start, 0) / 60000)}`)
  return <>
    <div className="bar" role="img" aria-label={`Timeline: ${label.join(', ')}`}>
      {merged.map((s, i) => <i key={i} className={`s-${s.state}`} style={{ flexGrow: s.end - s.start }} title={`${STATE_NAME[s.state]}, ${hm(s.start)}, ${mins((s.end - s.start) / 60000)}`} />)}
    </div>
    <div className="key" style={{ marginTop: 8 }}>{used.map((st, i) => <span key={st}><i className={`s-${st}`} />{label[i]}</span>)}</div>
  </>
}

const MODE = { local: 'Local AI, nothing left this machine', byok: 'AI through your own key', off: 'AI off' }

export function ReceiptView({ r }: { r: Receipt }) {
  const f = r.focus, o = r.output
  return <article className="receipt" aria-label="Receipt">
    <h2>{r.task}</h2>
    <p className="meta">{new Date(r.start).toLocaleDateString([], { dateStyle: 'medium' })}, {hm(r.start)} to {hm(r.end)}<br />{MODE[r.mode]}</p>
    <section><Bar segments={r.segments} /></section>
    <section><dl>
      <dt>Planned</dt><dd>{mins(r.plannedMin)}</dd>
      <dt>Claimed (clock time)</dt><dd>{mins(r.claimedMin)}</dd>
      <dt>Focused</dt><dd>{mins(f.lockedMin + f.stuckMin)}</dd>
      <dt>Off-track episodes</dt><dd>{r.driftEpisodes}</dd>
      <dt>Stuck episodes</dt><dd>{r.stuckEpisodes}</dd>
      <dt>App switches</dt><dd>{r.switches}</dd>
      {r.input && <><dt>Keys / clicks / scrolls</dt><dd>{r.input.keys} / {r.input.clicks} / {r.input.scrolls}</dd></>}
    </dl></section>
    <section>
      <div className="big"><span>Focus</span><b className={f.value === null ? 'none' : ''}>{f.value === null ? 'not scored' : `${f.value}%`}</b></div>
      <small>({mins(f.lockedMin)} locked in + {mins(f.stuckMin)} stuck) of {mins(f.scoredMin)} scored. {mins(f.notScoredMin)} not scored: breaks, private windows, or not enough evidence.</small>
    </section>
    <section>
      <div className="big"><span>Output</span><b className={o.value === null ? 'none' : ''}>{o.value === null ? o.label : `${o.value}%`}</b></div>
      <small>{o.value !== null ? `${o.label}, ${o.points} of ${o.of} points.` : ''}{r.words ? ` ${r.words.total.toLocaleString()} words${r.words.added !== null ? `, ${r.words.added >= 0 ? '+' : ''}${r.words.added.toLocaleString()} this session` : ''}.` : ' No work was pasted.'}</small>
      {r.criteria.length > 0 && <ul style={{ marginTop: 12 }}>{r.criteria.map((c, i) => <li key={i} className="check">
        <span>{c.criterion}</span><span className={`tag ${c.status}`}>{c.how === 'self-reported' ? (c.status === 'met' ? 'ticked by you' : 'not ticked') : c.status}</span>
        {c.quote && <q>{c.quote}</q>}{c.note && <small>{c.note}</small>}
      </li>)}</ul>}
      {r.criteria.some((c) => c.quote) && <p style={{ marginTop: 10 }}><small>Each quote is really in your work. Whether it proves the point is the model's judgement, so read it.</small></p>}
      {r.uncheckedChars > 0 && <p><small>{r.uncheckedChars.toLocaleString()} characters of the pasted work were not checked.</small></p>}
    </section>
    {r.observed.length > 0 && <section><h3>Observed on screen, not verified</h3><ul style={{ gap: 2 }}>{r.observed.map((x) => <li key={x}>{x}</li>)}</ul></section>}
    <section><h3>Notes</h3><ul style={{ gap: 6 }}>{r.notes.map((n) => <li key={n}>{n}</li>)}</ul><p style={{ marginTop: 10 }}><b>Next time:</b> {r.change}</p>
      <p style={{ marginTop: 8 }}><small>{r.notesBy === 'model' ? 'Written by the model from the numbers above.' : 'Written by fixed rules from the numbers above.'}</small></p></section>
  </article>
}

export interface HudActions { act(a: 'back' | 'break' | 'switch' | 'snooze' | 'part_of_task'): void; toggleBreak(): void; end(): void; mark(app: string, v: 'on_task' | 'off_task'): void }

export function AlertButtons({ kind, act }: { kind: 'off_track' | 'stuck'; act: HudActions['act'] }) {
  return <div className="row"><button onClick={() => act('back')}>Back to task</button><button onClick={() => act('break')}>Break</button><button onClick={() => act('snooze')}>Snooze 5 min</button>
    {kind === 'off_track' && <button onClick={() => act('part_of_task')}>Part of my task</button>}<button onClick={() => act('switch')}>Switch task</button></div>
}

export function HudView({ s, on }: { s: LiveStatus; on: HudActions }) {
  const unmarked = s.mode === 'off' && s.app && !s.marks[s.app] && !s.paused
  const what = s.approval === 'waiting_for_window' ? 'Open your work. You will approve what gets sent.'
    : s.approval === 'waiting_for_user' ? 'Waiting for your approval in the main window.'
    : s.state === 'private' ? 'Excluded window. Not captured.' : s.paused ? 'Capture is paused.'
    : s.activity || (s.classifying ? 'Reading this window' : s.app || 'No work window in front')
  const top = Math.max(s.offTrack, s.stuck)
  return <div className="hudbox" style={{ '--c': `var(--${s.state})` } as CSSProperties}>
    <div className="line">
      <span className="state">{STATE_NAME[s.state]}</span>
      <span className={`eye${s.capturing ? '' : ' no'}`} role="img" aria-label={s.capturing ? 'Watching the active window' : 'Not capturing'} title={s.capturing ? 'Watching the active window' : 'Not capturing'} />
      <time>{clock(s.elapsedSec)} / {s.plannedMin}m</time>
    </div>
    <div className="what" title={what}>{what}</div>
    <div className="meter" title={`Off-track ${Math.round(s.offTrack)}, stuck ${Math.round(s.stuck)}, alert at 100`}><i className={s.stuck > s.offTrack ? 'st' : ''} style={{ width: `${Math.min(100, top)}%` }} /></div>
    {s.aiError && <div className="warn">{s.aiError}</div>}
    {s.webcam === 'failed' && <div className="warn">Webcam unavailable. Carrying on without it.</div>}
    {s.titlesOnly && <div className="warn">Can't detect Incognito windows. Pause before opening one.</div>}
    {s.quietUntil > Date.now() && <div className="warn">Alerts are quiet until {hm(s.quietUntil)}.</div>}
    {s.alert ? <div className="alert" role="alert">
      <p>{s.alert.text}</p>
      <small>{s.alert.causes.map((c) => `${c.signal} (${c.value})`).join('; ')}</small>
      <AlertButtons kind={s.alert.kind} act={on.act} />
    </div> : unmarked ? <div className="row"><span className="what">{s.app}:</span><button onClick={() => on.mark(s.app, 'on_task')}>On task</button><button onClick={() => on.mark(s.app, 'off_task')}>Off task</button></div>
      : <div className="row"><button onClick={on.toggleBreak}>{s.paused ? 'Resume' : 'Pause'}</button><button onClick={on.end}>End</button></div>}
  </div>
}
