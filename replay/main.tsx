import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Trace, STATE_NAME } from '../src/renderer/charts'
import { clock, HudView } from '../src/renderer/parts'
import { SummaryView } from '../src/renderer/summary'
import type { LiveStatus, Segment, Summary } from '../src/shared/types'
import '../src/renderer/fonts'
import '../src/renderer/ui.css'
import './replay.css'
import data from './sample.json'

const sample = data as unknown as { model: string; machine: string; criteria: string[]; frames: LiveStatus[]; summary: Summary }
const { frames, summary } = sample
const SPEED = 12
const REPO = 'https://github.com/ReyanshMAX/screenaware'

const clip = (segs: Segment[], t: number) => segs.filter((s) => s.start < t).map((s) => ({ ...s, end: Math.min(s.end, t) }))
const same = (a?: LiveStatus, b?: LiveStatus) => a?.state === b?.state && a?.alert?.id === b?.alert?.id

function Replay() {
  const [i, setI] = useState(0), [play, setPlay] = useState(false)
  useEffect(() => {
    if (!play) return
    const id = setInterval(() => setI((n) => { if (n >= frames.length - 1) { setPlay(false); return n } return n + 1 }), 1000 / SPEED)
    return () => clearInterval(id)
  }, [play])
  const f = frames[i]!, over = i >= frames.length - 1
  const segs = useMemo(() => clip(summary.segments, f.startedAt + f.elapsedSec * 1000), [f])
  const log = useMemo(() => frames.slice(0, i + 1).filter((x, n, all) => n === 0 || !same(x, all[n - 1])).slice(-6), [i])
  return <main className="replay">
    <header><h1>One work session, start to finish</h1>
      <p>screenaware is a Windows app that checks what is on your screen against the task you declared. This page replays a <b>recorded sample session</b>: staged screenshots fed to the real app, running {sample.model} on {sample.machine}. It plays at {SPEED} times real speed.</p>
      <p className="row"><a className="btn go" href={`${REPO}/releases/latest`}>Download for Windows</a><a className="btn" href={REPO}>Source code</a></p></header>
    <section><h2>{summary.task}</h2><p className="hint">Planned {summary.plannedMin} minutes. Goals: {sample.criteria.join('; ')}.</p></section>
    <div className="row controls"><button className="btn" onClick={() => { if (over) setI(0); setPlay(!play) }}>{play ? 'Pause' : over ? 'Play again' : 'Play'}</button>
      <input type="range" aria-label="Position in the session" min={0} max={frames.length - 1} value={i} onChange={(e) => { setPlay(false); setI(Number(e.target.value)) }} />
      <button className="btn" onClick={() => { setPlay(false); setI(frames.length - 1) }}>Skip to summary</button></div>
    <Trace segments={segs} from={summary.start} to={summary.end} height={20} />
    <div className="stage">
      <section><p className="hint">Window in front</p><p className="title">{f.title || (f.state === 'private' ? 'Excluded window, not captured' : 'screenaware')}</p><p className="hint">{f.app}</p>
        <ol>{log.map((x) => <li key={x.elapsedSec}><time>{clock(x.elapsedSec)}</time><span>{x.alert ? <b>{x.alert.text}</b> : x.state === 'unscored' ? 'Checking the new window' : <>{STATE_NAME[x.state]}{x.activity ? `: ${x.activity}` : ''}</>}</span></li>)}</ol></section>
      <div inert><HudView s={{ ...f, quietUntil: 0 }} on={{ act() {}, toggleBreak() {}, end() {}, mark() {} }} /></div>
    </div>
    {over && <section className="end"><SummaryView s={summary} /></section>}
  </main>
}
createRoot(document.getElementById('root')!).render(<Replay />)
