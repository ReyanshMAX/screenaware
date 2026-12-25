import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { SessionRow, SettingsView } from '../shared/api'
import type { AiMode, LiveStatus, Receipt } from '../shared/types'
import { AlertButtons, Bar, clock, ReceiptView, STATE_NAME } from './parts'
import './ui.css'

const wr = window.wr
const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
type View = { at: 'contract' } | { at: 'live' } | { at: 'finish' } | { at: 'receipt'; r: Receipt } | { at: 'history' } | { at: 'settings' }

function App() {
  const [view, go] = useState<View>({ at: 'contract' })
  const [live, setLive] = useState<LiveStatus | null>(null)
  const [last, setLast] = useState<{ criteria: string[]; mode: AiMode }>({ criteria: [], mode: 'local' })
  useEffect(() => {
    void wr.getStatus().then((s) => { setLive(s); if (s) go({ at: 'live' }) })
    const a = wr.onStatus((s) => setLive(s))
    const b = wr.onNavigate((to) => go(to === 'end' ? { at: 'finish' } : { at: 'live' }))
    return () => { a(); b() }
  }, [])
  const home = () => go({ at: live ? 'live' : 'contract' })
  return <div className="app">
    <nav className="top"><strong>WorkReceipt</strong>
      <button className="plain" onClick={home}>{live ? 'Session' : 'New session'}</button>
      <button className="plain" onClick={() => go({ at: 'history' })}>Receipts</button>
      <button className="plain" onClick={() => go({ at: 'settings' })}>Settings and privacy</button></nav>
    <main>
      {view.at === 'contract' && <Contract started={(criteria, mode) => { setLast({ criteria, mode }); go({ at: 'live' }) }} />}
      {view.at === 'live' && (live ? <Live s={live} criteria={last.criteria} setCriteria={(criteria) => setLast({ ...last, criteria })} /> : <p>No session is running.</p>)}
      {view.at === 'finish' && <Finish {...last} done={(r) => go({ at: 'receipt', r })} />}
      {view.at === 'receipt' && <Done r={view.r} />}
      {view.at === 'history' && <History open={(r) => go({ at: 'receipt', r })} />}
      {view.at === 'settings' && <SettingsPage />}
    </main>
  </div>
}

function Criteria({ value, set }: { value: string[]; set(v: string[]): void }) {
  return <div className="stack" style={{ gap: 8 }}>
    {value.map((c, i) => <div className="crit" key={i}>
      <input aria-label={`Criterion ${i + 1}`} value={c} maxLength={160} onChange={(e) => set(value.map((x, j) => (j === i ? e.target.value : x)))} />
      <button aria-label={`Remove criterion ${i + 1}`} onClick={() => set(value.filter((_, j) => j !== i))}>Remove</button></div>)}
    {value.length < 5 && <div><button onClick={() => set([...value, ''])}>Add a criterion</button></div>}
  </div>
}

function Contract({ started }: { started(c: string[], m: AiMode): void }) {
  const [task, setTask] = useState(''), [plan, setPlan] = useState(45), [criteria, setCriteria] = useState<string[]>([])
  const [mode, setMode] = useState<AiMode>('local'), [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null)
  const [startText, setStart] = useState(''), [webcam, setWebcam] = useState(false), [paper, setPaper] = useState(false)
  const [busy, setBusy] = useState<'' | 'suggest' | 'start'>(''), [err, setErr] = useState('')
  useEffect(() => { let on = true; setCheck(null); void wr.checkAi(mode).then((c) => on && setCheck(c)); return () => { on = false } }, [mode])
  const suggest = async () => { setBusy('suggest'); setErr(''); try { setCriteria(await wr.suggestCriteria(task)) } catch (e) { setErr(why(e)) } setBusy('') }
  const start = async () => {
    setBusy('start'); setErr('')
    const c = criteria.map((x) => x.trim()).filter(Boolean)
    try { await wr.start({ task, criteria: c, plannedMin: plan, mode, webcam, paper: webcam && paper, marks: {}, ...(startText.trim() ? { startText } : {}) }); started(c, mode) } catch (e) { setErr(why(e)); setBusy('') }
  }
  return <div className="stack">
    <h1>What are you going to get done?</h1>
    <label className="field">Task, in one sentence<input autoFocus value={task} maxLength={300} onChange={(e) => setTask(e.target.value)} placeholder="Draft the methods section of my lab report" /></label>
    <label className="field" style={{ width: 150 }}>Planned minutes<input type="number" min={5} max={480} value={plan} onChange={(e) => setPlan(Math.min(480, Math.max(1, Number(e.target.value) || 1)))} /></label>
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend style={{ marginBottom: 6 }}>Who reads your screen</legend>
      <div className="modes">{([['local', 'Local AI', 'Stays on this machine'], ['byok', 'Your own key', 'Goes to your provider'], ['off', 'AI off', 'You mark apps yourself']] as const).map(([m, n, d]) =>
        <label key={m}><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} />{n}<small>{d}</small></label>)}</div>
      <p className={`hint${check && !check.ok ? ' err' : ''}`} role="status" style={{ marginTop: 6 }}>{check ? check.message : 'Checking…'}</p></fieldset>
    <div className="stack" style={{ gap: 8 }}><div className="row"><h2 style={{ marginRight: 'auto' }}>Done when</h2>
      {mode === 'local' && <button disabled={!task.trim() || !!busy || !check?.ok} onClick={suggest}>{busy === 'suggest' ? 'Thinking, about 15 seconds' : 'Suggest criteria'}</button>}</div>
      <p className="hint">Optional. At the end, your pasted work is checked against these.</p>
      <Criteria value={criteria} set={setCriteria} /></div>
    <details><summary>Paste work you already have, to count only what you add</summary><textarea aria-label="Existing work" value={startText} onChange={(e) => setStart(e.target.value)} style={{ marginTop: 8 }} /></details>
    <div><label className="row"><input type="checkbox" checked={webcam} onChange={(e) => setWebcam(e.target.checked)} />Use the webcam for presence and head direction</label>
      <p className="hint">Video is never saved or sent. Look at the screen for the first 10 seconds.</p>
      {webcam && <label className="row" style={{ marginTop: 6 }}><input type="checkbox" checked={paper} onChange={(e) => setPaper(e.target.checked)} />I'll be using paper notes. Looking down then counts as working, though it can't tell notes from a phone.</label>}</div>
    {err && <p className="err" role="alert">{err}</p>}
    <div><button className="primary" disabled={!task.trim() || !!busy || !check?.ok} onClick={start}>{busy === 'start' ? 'Starting…' : 'Start session'}</button></div>
  </div>
}

function Live({ s, criteria, setCriteria }: { s: LiveStatus; criteria: string[]; setCriteria(c: string[]): void }) {
  const [preview, setPreview] = useState<{ image: string; text: string } | null>(null)
  const [task, setTask] = useState(s.task), [crit, setCrit] = useState(criteria), [saved, setSaved] = useState(false)
  useEffect(() => { if (s.approval === 'waiting_for_user') void wr.getPreview().then(setPreview); else setPreview(null) }, [s.approval])
  if (preview) return <div className="stack preview">
    <h1>This is what would be sent</h1>
    <p>Nothing has been sent yet. If you approve, frames like this one go to your provider for the rest of this session, along with the text below. At the end, so do any work you paste, your criteria, and session totals. Your provider's own retention policy applies.</p>
    <div className="row"><button className="primary" onClick={() => void wr.approve(true)}>Approve and send for this session</button><button onClick={() => void wr.approve(false)}>Send nothing, continue with AI off</button></div>
    <img src={preview.image} alt="The window image that would be sent" /><pre>{preview.text}</pre></div>
  return <div className="stack">
    <h1>{s.task}</h1>
    <p>{STATE_NAME[s.state]}, {clock(s.elapsedSec)} of {s.plannedMin} minutes. {s.capturing ? 'Watching the active window.' : 'Not capturing right now.'} Pause any time with Ctrl+Alt+P.</p>
    {s.aiError && <p className="err">{s.aiError}</p>}
    {s.alert && <div className="stack" style={{ gap: 8 }}><h2>{s.alert.text}</h2><AlertButtons kind={s.alert.kind} act={(a) => void wr.act(a)} /></div>}
    {s.segments.length > 0 && <Bar segments={s.segments} />}
    {s.mode === 'off' && <div><h2>Which apps are part of this task?</h2><ul className="list">{s.appsSeen.map((a) => <li key={a}><span>{a}</span>
      {(['on_task', 'off_task'] as const).map((v) => <label key={v} className="row"><input type="radio" name={a} checked={s.marks[a] === v} onChange={() => void wr.mark(a, v)} />{v === 'on_task' ? 'On task' : 'Off task'}</label>)}</li>)}
      {!s.appsSeen.length && <li><span>Switch to an app and it will appear here.</span></li>}</ul></div>}
    <details><summary>Change the task</summary><div className="stack" style={{ marginTop: 10 }}>
      <label className="field">Task<input value={task} onChange={(e) => { setTask(e.target.value); setSaved(false) }} /></label><Criteria value={crit} set={(c) => { setCrit(c); setSaved(false) }} />
      <div className="row"><button disabled={!task.trim()} onClick={() => void wr.editTask(task, crit).then(() => { setCriteria(crit.map((x) => x.trim()).filter(Boolean)); setSaved(true) })}>Save task</button>{saved && <span role="status">Saved.</span>}</div></div></details>
    <div className="row"><button onClick={() => void wr.toggleBreak()}>{s.paused ? 'Resume' : 'Pause'}</button><button className="primary" onClick={() => void wr.requestEnd()}>End session</button></div>
  </div>
}

function Finish({ criteria, mode, done }: { criteria: string[]; mode: AiMode; done(r: Receipt): void }) {
  const [text, setText] = useState(''), [ticks, setTicks] = useState(criteria.map(() => false)), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [prog, setProg] = useState('')
  useEffect(() => wr.onVerifyProgress((p) => setProg(`Checking part ${p.done + 1} of ${p.of}`)), [])
  const go = async (pasted: string | null) => {
    setBusy(true); setErr('')
    try { done(await wr.finish({ pasted, selfReported: mode === 'off' && ticks.some(Boolean) ? ticks : null })) } catch (e) { setErr(why(e)); setBusy(false) }
  }
  return <div className="stack"><h1>Paste what you made</h1>
    <p>It is counted and checked against your criteria, then dropped. Only counts and short quotes are kept.{mode === 'byok' ? ' The check goes to your provider.' : ''}</p>
    <textarea aria-label="Finished work" autoFocus rows={12} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
    {mode === 'off' && criteria.length > 0 && <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend>AI was off, so you can tick these yourself. The receipt will say self-reported.</legend>
      {criteria.map((c, i) => <label key={i} className="row"><input type="checkbox" checked={ticks[i] ?? false} onChange={(e) => setTicks(ticks.map((t, j) => (j === i ? e.target.checked : t)))} />{c}</label>)}</fieldset>}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="row"><button className="primary" disabled={busy || !text.trim()} onClick={() => void go(text)}>{busy ? 'Making your receipt…' : 'Check my work'}</button>
      <button disabled={busy} onClick={() => void go(null)}>Skip, no work to paste</button>{busy && <span role="status">{prog}</span>}</div></div>
}

function Done({ r }: { r: Receipt }) {
  const box = useRef<HTMLDivElement>(null), [msg, setMsg] = useState('')
  const image = async () => {
    const b = box.current!.getBoundingClientRect(), y = Math.max(0, b.top)
    if (b.height > innerHeight || b.top < 0) { document.body.style.zoom = String(Math.min(1, (innerHeight - 8) / b.height)); box.current!.scrollIntoView({ block: 'start' }); await new Promise((x) => setTimeout(x, 200)) }
    const c = box.current!.getBoundingClientRect()
    const ok = await wr.exportImage({ x: Math.floor(c.left), y: Math.floor(Math.max(0, c.top || y)), width: Math.ceil(c.width), height: Math.ceil(Math.min(c.height, innerHeight)) })
    document.body.style.zoom = ''
    setMsg(ok ? 'Image saved.' : '')
  }
  return <div className="stack"><div ref={box} style={{ width: 'min(460px, 100%)', margin: '0 auto' }}><ReceiptView r={r} /></div>
    <div className="row" style={{ justifyContent: 'center' }}><button onClick={() => void image()}>Save as image</button><button onClick={() => void wr.exportJson(r.sessionId).then((ok) => setMsg(ok ? 'JSON saved.' : ''))}>Save session as JSON</button><span role="status">{msg}</span></div></div>
}

function History({ open }: { open(r: Receipt): void }) {
  const [rows, set] = useState<SessionRow[] | null>(null), [ask, setAsk] = useState<number | 'all' | null>(null), [err, setErr] = useState('')
  const load = () => void wr.sessions().then(set)
  useEffect(load, [])
  const del = async () => { try { await (ask === 'all' ? wr.deleteAll() : wr.deleteSession(ask as number)); setErr('') } catch (e) { setErr(why(e)) } setAsk(null); load() }
  return <div className="stack"><h1>Receipts</h1>{err && <p className="err" role="alert">{err}</p>}
    {rows?.length === 0 && <p>None yet. Finish a session and its receipt will be kept here.</p>}
    <ul className="list">{rows?.map((r) => <li key={r.id}><div><div>{r.task}</div><div className="hint">{new Date(r.start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</div></div>
      {r.hasReceipt ? <button onClick={() => void wr.receipt(r.id).then((x) => x && open(x))}>Open</button> : <span className="hint">No receipt</span>}
      {ask === r.id ? <button className="primary" onClick={() => void del()}>Delete for good</button> : <button onClick={() => setAsk(r.id)}>Delete</button>}</li>)}</ul>
    {!!rows?.length && <div>{ask === 'all' ? <button className="primary" onClick={() => void del()}>Yes, delete every session</button> : <button onClick={() => setAsk('all')}>Delete everything</button>}</div>}</div>
}

function SettingsPage() {
  const [s, set] = useState<SettingsView | null>(null), [key, setKey] = useState(''), [msg, setMsg] = useState('')
  useEffect(() => { void wr.getSettings().then(set) }, [])
  if (!s) return null
  const save = async () => { try { let n = await wr.saveSettings({ ...s, excluded: s.excluded.map((x) => x.trim()).filter(Boolean) }); if (key.trim()) n = await wr.setKey(key); set(n); setKey(''); setMsg('Saved.') } catch (e) { setMsg(why(e)) } }
  const edit = (p: Partial<SettingsView>) => { set({ ...s, ...p }); setMsg('') }
  return <div className="stack"><h1>Settings and privacy</h1>
    <section className="stack" style={{ gap: 8 }}><h2>What it looks at</h2>
      <p>Only the window in front, and only during a session you start. The image is judged and dropped; it is never written to disk. Keys, clicks and scrolls are counted, and which keys you press is never read. Webcam video never leaves the app.</p>
      <p>Kept on this machine, unencrypted, until you delete it: app names and window titles, short activity labels that may quote your screen, the counts, and your receipts.</p></section>
    <label className="field"><h2>Never look at these</h2><span className="hint">One per line. If the app name or window title contains it, nothing is captured. A site with an unhelpful title can still slip through.</span>
      <textarea rows={8} value={s.excluded.join('\n')} onChange={(e) => edit({ excluded: e.target.value.split('\n') })} /></label>
    <section className="stack" style={{ gap: 12 }}><h2>Local AI</h2><label className="field">Ollama model<input value={s.model} onChange={(e) => edit({ model: e.target.value })} /></label>
      <label className="field">Ollama address<input value={s.ollamaUrl} placeholder="Leave empty to let the app run its own" onChange={(e) => edit({ ollamaUrl: e.target.value })} /><span className="hint">Must be on this machine. Cloud models are refused.</span></label></section>
    <section className="stack" style={{ gap: 12 }}><h2>Your own key</h2><label className="field">Provider address (OpenAI-compatible)<input value={s.byokUrl} onChange={(e) => edit({ byokUrl: e.target.value })} /></label>
      <label className="field">Model<input value={s.byokModel} onChange={(e) => edit({ byokModel: e.target.value })} /></label>
      <label className="field">API key<input type="password" autoComplete="off" value={key} placeholder={s.hasKey ? 'Saved. Type a new one to replace it.' : ''} onChange={(e) => setKey(e.target.value)} /><span className="hint">Encrypted with Windows. Other programs running as you may still be able to decrypt it.</span></label></section>
    <label className="row"><input type="checkbox" checked={s.hudInRecordings} onChange={(e) => edit({ hudInRecordings: e.target.checked })} />Show the status window in screen recordings, for filming</label>
    <div className="row"><button className="primary" onClick={() => void save()}>Save settings</button><span role="status">{msg}</span></div></div>
}

createRoot(document.getElementById('root')!).render(<App />)
