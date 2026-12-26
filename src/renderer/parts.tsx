import type { CSSProperties } from 'react'
import type { LiveStatus, Step } from '../shared/types'
import { CAMERA, hm, liveName } from './charts'

export const clock = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60; return `${h ? `${h}:` : ''}${h ? String(m).padStart(2, '0') : m}:${String(s).padStart(2, '0')}` }

/** What got done, newest first when live. Word counts are measured from the screen, so they are rounded. */
export function StepList({ steps, live = false }: { steps: Step[]; live?: boolean }) {
  const n = (w: number) => (w < 20 ? 'a few' : `about ${Math.round(w / 10) * 10}`)
  const list = live ? steps.slice(-5).reverse() : steps
  return <ul className="lines steps">{list.map((s) => <li key={s.t}><span>{s.text || (s.wrote ? `Wrote in ${s.place}` : `Read ${s.place}`)}</span><span className="num">{hm(s.t)}</span>
    <small>{s.wrote ? `${n(s.wrote)} new words typed` : `${n(s.read)} new words read`}, {s.place}</small></li>)}</ul>
}

export interface HudActions { act(a: 'back' | 'break' | 'switch' | 'snooze' | 'part_of_task'): void; toggleBreak(): void; end(): void; mark(app: string, v: 'on_task' | 'off_task'): void }

export function AlertButtons({ kind, act, head = false, cls = '' }: { kind: 'off_track' | 'stuck'; head?: boolean | undefined; act: HudActions['act']; cls?: string }) {
  const b = (a: Parameters<HudActions['act']>[0], n: string) => <button className={cls} onClick={() => act(a)}>{n}</button>
  return <div className="row">{b('back', 'Back to task')}{b('break', 'Break')}{b('snooze', 'Snooze 5 min')}{kind === 'off_track' && b('part_of_task', head ? 'I was working' : 'Part of my task')}{b('switch', 'Switch task')}</div>
}

export function HudView({ s, on }: { s: LiveStatus; on: HudActions }) {
  const unmarked = s.mode === 'off' && s.app && !s.marks[s.app] && !s.paused
  const what = s.approval === 'waiting_for_window' ? 'Open your work. You will approve what gets sent.'
    : s.approval === 'waiting_for_user' ? 'Waiting for your approval in the main window.'
    : s.state === 'private' ? 'Excluded window. Not captured.' : s.paused ? 'Capture is paused.'
    : s.activity || (s.classifying ? 'Reading this window' : s.app || 'No work window in front')
  const top = Math.max(s.offTrack, s.stuck)
  return <div className="hudbox" style={{ '--c': `var(--${s.state === 'locked_in' || s.state === 'drifting' || s.state === 'stuck' ? s.state : 'away'})` } as CSSProperties}>
    <div className="line">
      <span className="dot" /><span className="name">{liveName(s)}</span>
      <span className={`eye${s.capturing ? '' : ' no'}`} role="img" aria-label={s.capturing ? 'Watching the active window' : 'Not capturing'} title={s.capturing ? 'Watching the active window' : 'Not capturing'} />
      <time>{clock(s.elapsedSec)} / {s.plannedMin}m</time>
    </div>
    <div className="what" title={what}>{what}</div>
    {s.facing && <div className="what">{CAMERA[s.facing]}</div>}
    <div className="gauge" title={`Off-track ${Math.round(s.offTrack)}, stuck ${Math.round(s.stuck)}, alert at 100`}><i className={s.stuck > s.offTrack ? 'st' : ''} style={{ width: `${Math.min(100, top)}%` }} /></div>
    {s.aiError && <div className="warn">{s.aiError}</div>}
    {s.webcam === 'failed' && <div className="warn">Webcam unavailable. Carrying on without it.</div>}
    {s.titlesOnly && <div className="warn">Can't detect Incognito windows. Pause before opening one.</div>}
    {s.quietUntil > Date.now() && <div className="warn">Alerts are quiet until {hm(s.quietUntil)}.</div>}
    {s.alert ? <div className="alert" role="alert">
      <p>{s.alert.text}</p>
      <small>{s.alert.causes.map((c) => `${c.signal} (${c.value})`).join('; ')}</small>
      <AlertButtons kind={s.alert.kind} head={s.alert.head} act={on.act} />
    </div> : unmarked ? <div className="row"><span className="what">{s.app}:</span><button onClick={() => on.mark(s.app, 'on_task')}>On task</button><button onClick={() => on.mark(s.app, 'off_task')}>Off task</button></div>
      : <div className="row"><button onClick={on.toggleBreak}>{s.paused ? 'Resume' : 'Pause'}</button><button onClick={on.end}>End</button></div>}
  </div>
}
