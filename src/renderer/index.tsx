import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { SettingsView } from '../shared/api'
import type { AiMode, LiveStatus, SessionRecord, Summary } from '../shared/types'
import { splitOf } from '../shared/stats'
import { CAMERA, dur, hm, Key, liveName, Ticks, Trace } from './charts'
import { Home, LibraryPage, StatsPage } from './home'
import { AlertButtons, clock, StepList } from './parts'
import { Spine, toneOf, when } from './shelf'
import { SummaryView } from './summary'
import './fonts'
import './ui.css'

const wr = window.wr
const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
type View = { at: 'home' } | { at: 'new' } | { at: 'live' } | { at: 'finish' } | { at: 'summary'; s: Summary; back: 'home' | 'library' } | { at: 'stats' } | { at: 'library' } | { at: 'settings' }

/** Runs a screen change as a view transition, so the clicked book travels to the page it opens. */
function morph(change: () => void, book?: HTMLElement) {
  const el = book?.querySelector<HTMLElement>('.cover')
  if (document.hidden || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  if (el) el.style.viewTransitionName = 'book'
  document.startViewTransition(() => flushSync(() => { if (el) el.style.viewTransitionName = ''; change() }))
}

function App() {
  const [view, go] = useState<View>({ at: 'home' })
  const [live, setLive] = useState<LiveStatus | null>(null)
  const [last, setLast] = useState<{ criteria: string[]; mode: AiMode; task: string }>({ criteria: [], mode: 'local', task: '' })
  const [records, setRecords] = useState<SessionRecord[]>([])
  const load = useCallback(() => { void wr.history().then(setRecords) }, [])
  const status = useCallback((s: LiveStatus | null) => { setLive(s); if (s) setLast({ criteria: s.criteria, mode: s.mode, task: s.task }) }, [])
  useEffect(() => {
    void wr.getStatus().then((s) => { status(s); if (s) go({ at: 'live' }) })
    const a = wr.onStatus(status), b = wr.onNavigate((to) => go(to === 'end' ? { at: 'finish' } : { at: 'live' }))
    return () => { a(); b() }
  }, [status])
  useEffect(() => { load(); scrollTo(0, 0) }, [view, load])

  // The session in progress is saved as it goes. It joins the lists once it ends.
  const past = live ? records.filter((r) => r.start !== live.startedAt) : records
  const begin = () => go(live ? { at: 'live' } : { at: 'new' })
  const open = (back: 'home' | 'library') => (id: number, el: HTMLElement) => void wr.summary(id).then((s) => s && morph(() => go({ at: 'summary', s, back }), el))
  const nav = (at: 'home' | 'library' | 'stats' | 'settings', name: string) => <button className="nav" aria-current={view.at === at || (view.at === 'summary' && view.back === at) ? 'page' : undefined} onClick={() => go({ at })}>{name}</button>
  const narrow = view.at === 'new' || view.at === 'finish' || view.at === 'settings'
  return <><nav className="bar" aria-label="Main"><span className="brand">screenaware</span>{nav('home', 'Home')}{nav('library', 'Library')}{nav('stats', 'Stats')}{nav('settings', 'Settings')}
      {live ? view.at !== 'live' && <button className="btn go" onClick={() => go({ at: 'live' })}><b>{clock(live.elapsedSec)}</b> {liveName(live)}</button> : <button className="btn go" onClick={begin}>Start session</button>}</nav>
    <main className="page"><div className={narrow ? 'narrow' : ''}>
      {view.at === 'home' && <Home records={past} live={live} begin={begin} open={open('home')} goLive={() => go({ at: 'live' })} />}
      {view.at === 'library' && <LibraryPage records={past} open={open('library')} begin={begin} />}
      {view.at === 'new' && <NewSession started={() => go({ at: 'live' })} />}
      {view.at === 'live' && (live ? <Live s={live} /> : <div className="stack"><h1>No session is running</h1><div><button className="btn go" onClick={begin}>Start session</button></div></div>)}
      {view.at === 'finish' && <Finish {...last} done={(s) => go({ at: 'summary', s, back: 'home' })} />}
      {view.at === 'summary' && <Done s={view.s} back={view.back} leave={() => morph(() => go({ at: view.back }))} />}
      {view.at === 'stats' && <StatsPage records={past} begin={begin} />}
      {view.at === 'settings' && <SettingsPage any={past.length > 0} />}
    </div></main></>
}

function Criteria({ value, set, children }: { value: string[]; set(v: string[]): void; children?: React.ReactNode }) {
  return <div className="tight">
    {value.map((c, i) => <div className="crit" key={i}>
      <input className="input" aria-label={`Criterion ${i + 1}`} value={c} maxLength={160} onChange={(e) => set(value.map((x, j) => (j === i ? e.target.value : x)))} />
      <button className="btn quiet" aria-label={`Remove criterion ${i + 1}`} onClick={() => set(value.filter((_, j) => j !== i))}>Remove</button></div>)}
    <div className="row">{value.length < 5 && <button className="btn" onClick={() => set([...value, ''])}>Add a goal</button>}{children}</div>
  </div>
}

const MODES = [['local', 'Local AI', 'Stays on this machine'], ['byok', 'Your own key', 'Goes to your provider'], ['off', 'AI off', 'You mark apps yourself']] as const
function NewSession({ started }: { started(): void }) {
  const [task, setTask] = useState(''), [plan, setPlan] = useState(45), [criteria, setCriteria] = useState<string[]>([])
  const [mode, setMode] = useState<AiMode>('local'), [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null)
  const [startText, setStart] = useState(''), [webcam, setWebcam] = useState(false), [paper, setPaper] = useState(false)
  const [busy, setBusy] = useState<'' | 'suggest' | 'start'>(''), [err, setErr] = useState('')
  useEffect(() => { let on = true; setCheck(null); void wr.checkAi(mode).then((c) => on && setCheck(c)); return () => { on = false } }, [mode])
  const suggest = async () => { setBusy('suggest'); setErr(''); try { setCriteria(await wr.suggestCriteria(task)) } catch (e) { setErr(why(e)) } setBusy('') }
  const start = async () => {
    setBusy('start'); setErr('')
    try { await wr.start({ task, criteria: criteria.map((x) => x.trim()).filter(Boolean), plannedMin: plan, mode, webcam, paper: webcam && paper, marks: {}, ...(startText.trim() ? { startText } : {}) }); started() } catch (e) { setErr(why(e)); setBusy('') }
  }
  return <div className="stack" style={{ gap: 28 }}>
    <h1>What are you working on?</h1>
    <label className="field"><span>Task, in one sentence</span><input className="input" autoFocus value={task} maxLength={300} onChange={(e) => setTask(e.target.value)} placeholder="Draft the methods section of my lab report" /></label>
    <fieldset><legend>How long</legend><div className="row" style={{ marginTop: 8 }}><div className="seg">{[25, 45, 60, 90].map((m) => <label key={m}><input type="radio" name="plan" checked={plan === m} onChange={() => setPlan(m)} />{dur(m)}</label>)}</div>
      <label className="row hint">or<input className="input" style={{ width: 86 }} type="number" min={1} max={480} aria-label="Planned minutes" value={plan} onChange={(e) => setPlan(Math.min(480, Math.max(1, Number(e.target.value) || 1)))} />minutes</label></div></fieldset>
    <div className="tight"><h3>Goals</h3>
      <p className="hint">Optional. When you finish, the work you paste is checked against these.</p><Criteria value={criteria} set={setCriteria}>{mode === 'local' && <button className="btn" disabled={!task.trim() || !!busy || !check?.ok} onClick={() => void suggest()}>{busy === 'suggest' ? 'Thinking, about 15 seconds' : 'Suggest goals'}</button>}</Criteria></div>
    <fieldset><legend>Who reads your screen</legend><div className="modes">{MODES.map(([m, n, d]) => <label key={m}><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} /><b>{n}</b><span className="hint">{d}</span></label>)}</div>
      <p className={check && !check.ok ? 'err' : 'hint'} role="status" style={{ marginTop: 8 }}>{check ? check.message : 'Checking…'}</p></fieldset>
    <details><summary>More options</summary><div className="stack" style={{ marginTop: 14 }}>
      <label className="field"><span>Work you already have</span><span className="hint">Paste it to count only the words you add.</span><textarea className="input" value={startText} onChange={(e) => setStart(e.target.value)} /></label>
      <div className="tight"><label className="check"><input type="checkbox" checked={webcam} onChange={(e) => setWebcam(e.target.checked)} /><span>Use the webcam to tell if I'm there and facing the screen<br /><span className="hint">Video is never saved or sent. Look at the screen for the first 10 seconds. It tracks your head, not your eyes. You get an alert after about 30 seconds.</span></span></label>
        {webcam && <label className="check"><input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} /><span>I'm using paper notes<br /><span className="hint">Looking down then counts as working, though it can't tell notes from a phone.</span></span></label>}</div></div></details>
    {err && <p className="err" role="alert">{err}</p>}
    <div><button className="btn go" style={{ padding: '10px 22px' }} disabled={!task.trim() || !!busy || !check?.ok} onClick={() => void start()}>{busy === 'start' ? 'Starting…' : 'Start session'}</button></div>
  </div>
}

function Live({ s }: { s: LiveStatus }) {
  const [preview, setPreview] = useState<{ image: string; text: string } | null>(null)
  const [task, setTask] = useState(s.task), [crit, setCrit] = useState(s.criteria), [saved, setSaved] = useState(false)
  useEffect(() => { if (s.approval === 'waiting_for_user') void wr.getPreview().then(setPreview); else setPreview(null) }, [s.approval])
  if (preview) return <div className="stack preview">
    <h1>This is what would be sent</h1>
    <p>Nothing has been sent yet. If you approve, frames like this one go to your provider for the rest of this session, along with the text below. At the end, so do any work you paste and your goals. Your provider's own retention policy applies.</p>
    <div className="row"><button className="btn go" onClick={() => void wr.approve(true)}>Approve and send for this session</button><button className="btn" onClick={() => void wr.approve(false)}>Send nothing, continue with AI off</button></div>
    <img src={preview.image} alt="The window image that would be sent" /><pre>{preview.text}</pre></div>
  const now = s.startedAt + s.elapsedSec * 1000, to = Math.max(now, s.startedAt + Math.min(s.plannedMin, Math.max(5, (s.elapsedSec / 60) * 1.35)) * 60000), len = (to - s.startedAt) / 60000
  const step = [1, 2, 5, 10, 15, 30, 60, 120].find((x) => len / x <= 7) ?? 240, tone = s.state === 'locked_in' || s.state === 'stuck' || s.state === 'drifting' ? s.state : 'other'
  const doing = s.state === 'private' ? 'An excluded window is in front. It is not captured.' : s.paused ? 'Capture is paused.' : s.activity || (s.classifying ? 'Reading this window' : s.app || 'Switch to your work to begin.')
  const lost = splitOf(s.segments).drifting
  return <div className="open"><Spine tone="tone0" className="spine" title={s.task} pct="" min={s.plannedMin} seed={1}><span className="fill" style={{ height: `${Math.min(100, (s.elapsedSec / 60 / s.plannedMin) * 100)}%` }} /></Spine>
    <div className="stack" style={{ gap: 32 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}><h1 style={{ flex: 1, minWidth: 240 }}>{s.task}</h1><button className="btn" onClick={() => void wr.toggleBreak()}>{s.paused ? 'Resume' : 'Take a break'}</button><button className="btn go" onClick={() => void wr.requestEnd()}>End session</button></div>
      {s.alert && <section className={`alarm ${s.alert.kind}`} role="alert"><h2>{s.alert.text}</h2><AlertButtons cls="btn" kind={s.alert.kind} head={s.alert.head} act={(a) => void wr.act(a)} /></section>}
      <div className="figs"><div className="fig"><div className="big num">{clock(s.elapsedSec)}</div><span>of {dur(s.plannedMin)} planned</span></div><div style={{ minWidth: 260 }}><div className="state"><i className={`c-${tone}`} />{liveName(s)}</div><p className="hint">{doing}</p>{s.facing && <p className="hint">{CAMERA[s.facing]}</p>}</div>{s.workingOn && <div style={{ minWidth: 220, maxWidth: 340 }}><div className="state" style={{ fontSize: 17 }}>{s.workingOn}</div><p className="hint">what you're working on</p></div>}{lost > 0 && !s.workingOn && <div className="fig"><strong>{dur(lost)}</strong><span>drifting so far</span></div>}</div>
      <section><Trace segments={s.segments} from={s.startedAt} to={to} height={54} explore><div className="now" style={{ left: `${((now - s.startedAt) / (to - s.startedAt)) * 100}%` }} /></Trace>
        <Ticks from={s.startedAt} to={to} at={Array.from({ length: Math.floor(len / step) + 1 }, (_, i) => s.startedAt + i * step * 60000)} format={(t) => dur((t - s.startedAt) / 60000)} /><div style={{ marginTop: 10 }}><Key split={splitOf(s.segments)} /></div></section>
      {(s.aiError || s.titlesOnly || s.webcam === 'failed') && <p className="err">{s.aiError ?? (s.titlesOnly ? "Can't detect Incognito windows. Pause before opening one." : 'Webcam unavailable. Carrying on without it.')}</p>}
      <div className="thirds">
        {s.mode === 'local' && <section><h2>Progress so far</h2>{s.steps.length ? <StepList steps={s.steps} live /> : <p className="hint">Updates about once a minute while you work on your task.</p>}</section>}
        <section className="stack" style={{ gap: 14 }}><h2 style={{ margin: 0 }}>Alert levels</h2>
          {([['Drifting', s.offTrack, 'drifting'], ['Stuck', s.stuck, 'stuck']] as const).map(([n, v, c]) => <div className="meter" key={n}><div className="row"><span>{n}</span><span className="push num hint">{Math.round(v)} of 100</span></div><div className="t"><i className={`c-${c}`} style={{ width: `${Math.min(100, v)}%` }} /></div></div>)}
          <p className="hint">You get an alert at 100. Pause any time with Ctrl+Alt+P.</p></section>
        <section>{s.mode === 'off' ? <><h2>Which apps are part of this?</h2><ul className="tight">{s.appsSeen.map((a) => <li key={a} className="row"><span>{a}</span><div className="seg push">{(['on_task', 'off_task'] as const).map((v) => <label key={v}><input type="radio" name={a} checked={s.marks[a] === v} onChange={() => void wr.mark(a, v)} />{v === 'on_task' ? 'Yes' : 'No'}</label>)}</div></li>)}{!s.appsSeen.length && <li className="hint">Switch to an app and it will appear here.</li>}</ul></>
          : <><h2>Goals</h2>{s.criteria.length ? <ul className="lines">{s.criteria.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="hint">No goals set. Add some below and your finished work can be checked.</p>}</>}
          <details style={{ marginTop: 14 }}><summary>Change task or goals</summary><div className="stack" style={{ marginTop: 12, gap: 14 }}><label className="field"><span>Task</span><input className="input" value={task} onChange={(e) => { setTask(e.target.value); setSaved(false) }} /></label><Criteria value={crit} set={(c) => { setCrit(c); setSaved(false) }} />
            <div className="row"><button className="btn" disabled={!task.trim()} onClick={() => void wr.editTask(task, crit).then(() => setSaved(true))}>Save task</button>{saved && <span role="status">Saved.</span>}</div></div></details></section>
      </div>
    </div>
  </div>
}

function Finish({ criteria, mode, task, done }: { criteria: string[]; mode: AiMode; task: string; done(s: Summary): void }) {
  const [text, setText] = useState(''), [ticks, setTicks] = useState(criteria.map(() => false)), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [prog, setProg] = useState('')
  useEffect(() => wr.onVerifyProgress((p) => setProg(`Checking part ${p.done + 1} of ${p.of}`)), [])
  const go = async (pasted: string | null) => {
    setBusy(true); setErr('')
    try { done(await wr.finish({ pasted, selfReported: mode === 'off' && ticks.some(Boolean) ? ticks : null })) } catch (e) { setErr(why(e)); setBusy(false) }
  }
  return <div className="stack"><div className="tight"><h1>What did you get done?</h1><p className="hint">{task}</p></div>
    <label className="field"><span>Paste your work</span><span className="hint">It is counted and checked against your goals, then dropped. Only counts and short quotes are kept.{mode === 'byok' ? ' The check goes to your provider.' : ''}</span>
      <textarea className="input" autoFocus rows={11} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} /></label>
    {criteria.length > 0 && (mode === 'off' ? <fieldset className="tight"><legend>Tick what you finished</legend><p className="hint">AI was off, so these are marked as self-reported.</p>{criteria.map((c, i) => <label key={i} className="check"><input type="checkbox" checked={ticks[i] ?? false} onChange={(e) => setTicks(ticks.map((t, j) => (j === i ? e.target.checked : t)))} />{c}</label>)}</fieldset>
      : <section className="tight"><h3>Your goals</h3><ul>{criteria.map((c) => <li key={c}>{c}</li>)}</ul></section>)}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="row"><button className="btn go" disabled={busy || !text.trim()} onClick={() => void go(text)}>{busy ? 'Checking your work…' : 'Check my work'}</button>
      <button className="btn" disabled={busy} onClick={() => void go(null)}>Skip to summary</button>{busy && <span role="status">{prog}</span>}</div></div>
}

function Done({ s, back, leave }: { s: Summary; back: 'home' | 'library'; leave(): void }) {
  const box = useRef<HTMLDivElement>(null), [msg, setMsg] = useState(''), [ask, setAsk] = useState(false)
  const image = async () => {
    const b = box.current!.getBoundingClientRect()
    setMsg((await wr.exportImage({ x: b.left + scrollX - 24, y: b.top + scrollY - 6, width: b.width + 48, height: b.height + 30 })) ? 'Image saved.' : '')
  }
  return <div className="open"><Spine tone={toneOf(s.focus.value)} className="spine" title={s.task} pct={s.focus.value === null ? '' : `${s.focus.value}%`} min={(s.end - s.start) / 60000} seed={s.sessionId} aria-hidden />
    <div className="stack" style={{ gap: 28 }}><div className="row" style={{ margin: '0 0 -14px -10px' }}><button className="btn quiet" onClick={leave}>Back to {back === 'home' ? 'home' : 'library'}</button><span role="status" className="hint push">{msg}</span><button className="btn quiet" onClick={() => void image()}>Save as image</button><button className="btn quiet" onClick={() => void wr.exportJson(s.sessionId).then((ok) => setMsg(ok ? 'Data saved.' : ''))}>Export data</button>
      {ask ? <button className="btn danger" onClick={() => void wr.deleteSession(s.sessionId).then(leave, (e) => setMsg(why(e)))}>Delete for good</button> : <button className="btn quiet" onClick={() => setAsk(true)}>Delete</button>}</div>
      <div ref={box} className="stack" style={{ gap: 28 }}><div><h1>{s.task}</h1><p className="hint" style={{ marginTop: 6 }}>{when(s.start)} to {hm(s.end)}</p></div><SummaryView s={s} /></div></div></div>
}

function SettingsPage({ any }: { any: boolean }) {
  const [ask, setAsk] = useState(false), [wiped, setWiped] = useState('')
  const [s, set] = useState<SettingsView | null>(null), [key, setKey] = useState(''), [msg, setMsg] = useState('')
  useEffect(() => { void wr.getSettings().then(set) }, [])
  if (!s) return null
  const save = async () => { try { let n = await wr.saveSettings({ ...s, excluded: s.excluded.map((x) => x.trim()).filter(Boolean) }); if (key.trim()) n = await wr.setKey(key); set(n); setKey(''); setMsg('Saved.') } catch (e) { setMsg(why(e)) } }
  const edit = (p: Partial<SettingsView>) => { set({ ...s, ...p }); setMsg('') }
  const field = (name: string, k: 'model' | 'trackModel' | 'ollamaUrl' | 'byokUrl' | 'byokModel', hint = '', ph = '') => <label className="field"><span>{name}</span><input className="input" value={s[k]} placeholder={ph} onChange={(e) => edit({ [k]: e.target.value })} />{hint && <span className="hint">{hint}</span>}</label>
  return <div className="stack" style={{ gap: 38 }}><h1>Settings</h1>
    <section className="tight"><h2>What it looks at</h2>
      <p>Only the window in front, and only during a session you start. The image and the text read from it are judged and dropped; neither is written to disk. Keys, clicks and scrolls are counted, and which keys you press is never read. Webcam video never leaves the app.</p>
      <p>Kept on this machine, unencrypted, until you delete it: app names and window titles, short notes on what you were doing that may quote your screen, the counts, and your summaries.</p></section>
    <section><label className="field"><h2>Never look at these</h2><span className="hint">One per line. If the app name or window title contains it, nothing is captured. A site with an unhelpful title can still slip through.</span>
      <textarea className="input" rows={7} value={s.excluded.join('\n')} onChange={(e) => edit({ excluded: e.target.value.split('\n') })} /></label></section>
    <section className="stack" style={{ gap: 14 }}><h2>Local AI</h2>{field('Ollama model', 'model')}{field('Model for progress notes', 'trackModel', 'qwen3-vl:8b-instruct describes your work a little better but needs about 8 GB more free memory.', 'Leave empty to use the same model')}{field('Ollama address', 'ollamaUrl', 'Must be on this machine. Cloud models are refused.', 'Leave empty to let the app run its own')}</section>
    <section className="stack" style={{ gap: 14 }}><h2>Your own key</h2>{field('Provider address (OpenAI-compatible)', 'byokUrl')}{field('Model', 'byokModel')}
      <label className="field"><span>API key</span><input className="input" type="password" autoComplete="off" value={key} placeholder={s.hasKey ? 'Saved. Type a new one to replace it.' : ''} onChange={(e) => setKey(e.target.value)} /><span className="hint">Encrypted with Windows. Other programs running as you may still be able to decrypt it.</span></label></section>
    <section><label className="check"><input type="checkbox" checked={s.hudInRecordings} onChange={(e) => edit({ hudInRecordings: e.target.checked })} />Show the status window in screen recordings, for filming</label></section>
    <div className="row"><button className="btn go" onClick={() => void save()}>Save settings</button><span role="status">{msg}</span></div>
    {(any || wiped) && <section className="tight"><h2>Your data</h2><p className="hint" role="status">{wiped || 'Deleting removes every session from this machine. It cannot be undone.'}</p>{!wiped && <div>{ask ? <button className="btn danger" onClick={() => void wr.deleteAll().then(() => setWiped('Every session is deleted.'), (e) => { setAsk(false); setMsg(why(e)) })}>Yes, delete every session</button> : <button className="btn" onClick={() => setAsk(true)}>Delete every session</button>}</div>}</section>}</div>
}

createRoot(document.getElementById('root')!).render(<App />)
