import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { STATE_NAME, Trace } from '../src/renderer/charts'
import { clock, HudView } from '../src/renderer/parts'
import { Shelf, Spine, toneOf, when } from '../src/renderer/shelf'
import { SummaryView } from '../src/renderer/summary'
import type { LiveStatus, Summary } from '../src/shared/types'
import { examples } from './examples'
import '../src/renderer/fonts'
import '../src/renderer/ui.css'
import './replay.css'
import data from './sample.json'

const { frames, summary } = data as unknown as { frames: LiveStatus[]; summary: Summary }
const REPO = 'https://github.com/ReyanshMAX/screenaware', GET = `${REPO}/releases/latest`
const SPEED = 12, LAST = frames.length - 1, AT = (sec: number) => Math.max(0, frames.findIndex((f) => f.elapsedSec >= sec))

/** The staged screens this session was recorded from, by when each came to the front. */
const SCREENS: [from: number, image: string | null, alt: string][] = [
  [0, 'essay-1', 'An essay on the French Revolution in Word'], [71, 'wikipedia', 'The Wikipedia article on the Estates General of 1789'],
  [130, 'essay-2', 'The essay in Word'], [166, 'youtube', 'A music video on YouTube'], [281, null, ''], [293, 'essay-3', 'The essay in Word, not moving'], [590, 'essay-4', 'The essay with a new paragraph']]
const CHAPTERS = [
  { at: 46, name: 'Writing', text: 'It read the essay on screen and matched it to the task. Locked in.' },
  { at: 104, name: 'Research', text: 'A browser is not a distraction by default. This article fits the essay, so it counts as work.' },
  { at: 199, name: 'YouTube', text: 'Same browser, different answer. A music video does not fit the task, and an alert says so by name.' },
  { at: 281, name: 'Bank site', text: 'Private and banking windows are skipped. Nothing was captured here.' },
  { at: 405, name: 'Stuck', text: 'Back on the essay, but nothing has moved for minutes. That is stuck, not distracted.' },
  { at: 591, name: 'Moving again', text: 'A new paragraph appears and the session picks up again.' }]

function Demo() {
  const [i, setI] = useState(AT(46)), [play, setPlay] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const box = useRef<HTMLDivElement>(null), seen = useRef(true)
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { seen.current = !!e?.isIntersecting })
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    if (!play) return
    const id = setInterval(() => { if (seen.current) setI((n) => Math.min(LAST, n + 1)) }, 1000 / SPEED)
    return () => clearInterval(id)
  }, [play])
  useEffect(() => { if (i >= LAST) setPlay(false) }, [i])
  const f = frames[i]!, sec = f.elapsedSec, screen = SCREENS.findLast((s) => sec >= s[0])!, now = CHAPTERS.findLast((c) => sec >= c.at) ?? CHAPTERS[0]!
  const pct = ((f.startedAt + sec * 1000 - summary.start) / (summary.end - summary.start)) * 100
  const go = (n: number) => { setPlay(false); setI(n) }
  return <section className="demo" id="demo" ref={box} aria-label="Recorded session">
    <div className="desk">
      {SCREENS.map(([from, image, alt]) => image && <img key={from} src={`./screens/${image}.webp`} width={1440} height={855} alt={screen[0] === from ? alt : ''} className={screen[0] === from ? 'on' : ''} />)}
      {!screen[1] && <p className="unseen">Excluded window. Not captured.</p>}
      <div className="hud" inert><HudView s={{ ...f, quietUntil: 0 }} on={{ act() {}, toggleBreak() {}, end() {}, mark() {} }} /></div>
    </div>
    <div className="player">
      <button className="btn toggle" onClick={() => { if (i >= LAST) setI(0); setPlay(!play) }}>{play ? 'Pause' : i >= LAST ? 'Replay' : 'Play'}</button>
      <div className="scrub"><Trace segments={summary.segments} from={summary.start} to={summary.end} height={32}><div className="ahead" style={{ left: `${pct}%` }} /><div className="now" style={{ left: `${pct}%` }} /></Trace>
        <input type="range" aria-label="Position in the session" aria-valuetext={`${clock(sec)}, ${STATE_NAME[f.state]}`} min={0} max={LAST} value={i} onChange={(e) => go(Number(e.target.value))} /></div>
    </div>
    <div className="chapters">{CHAPTERS.map((c) => <button key={c.at} aria-current={c === now ? 'step' : undefined} onClick={() => go(AT(c.at))}><span>{clock(c.at)}</span>{c.name}</button>)}</div>
    <p className="saying">{now.text}</p>
    <p className="hint">The real app, recorded on staged screens and played {SPEED} times faster. Personal details are covered. This is an early version that alerted after about 80 seconds; the current one takes about 15.</p>
  </section>
}

const all = [summary, ...examples(summary.start).reverse()]
const records = all.map((s) => ({ id: s.sessionId, task: s.task, mode: s.mode, plannedMin: s.plannedMin, start: s.start, end: s.end, segments: s.segments, output: null }))

function Library() {
  const [id, setId] = useState(summary.sessionId), page = useRef<HTMLDivElement>(null)
  const s = all.find((x) => x.sessionId === id)!, real = s === summary, min = (s.end - s.start) / 60000
  const open = (n: number) => { setId(n); page.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  return <section id="shelf">
    <header className="lead"><h2>Every session becomes a book</h2><p>Lighter books were more focused. Wider books were longer. Open one to see where the time went.</p></header>
    <Shelf items={records} open={open} caption="The first book is the session above. The others are made up to fill the shelf." />
    <div className="open" ref={page}>
      <Spine className="spine" title={s.task} tone={toneOf(s.focus.value)} pct={`${s.focus.value}%`} min={min} seed={s.sessionId} />
      <div><h3 className="booktitle">{s.task}</h3><p className="hint bookmeta">{real ? 'Recorded session' : 'Made-up example'}, {when(s.start)}</p><SummaryView key={id} s={s} /></div>
    </div>
  </section>
}

function Site() {
  return <>
    <nav className="top"><a className="brand" href="#top">screenaware</a><a href="#how">How it works</a><a href="#shelf">Sessions</a><a href={REPO}>Source</a><a className="btn" href={GET}>Download</a></nav>
    <main id="top">
      <header className="hero"><h1>It knows when you drift, and when you’re just stuck</h1>
        <div><p>Tell screenaware what you’re working on. It reads the window in front of you, checks it against that task, and speaks up when the two stop matching.</p>
          <p className="row"><a className="btn go" href={GET}>Download for Windows</a><a className="btn" href={REPO}>Source code</a></p></div></header>
      <Demo />
      <section id="how" className="how"><h2>What happens in a session</h2>
        <ol>
          <li><h3>You name the task</h3><p>One line, how long you plan to spend, and what done looks like. Then you press start. Nothing is watched before that.</p></li>
          <li><h3>It reads what’s in front of you</h3><p>Every few seconds it reads the text in the active window, and a model on your own laptop decides whether it fits. One browser tab can be work and then not.</p></li>
          <li><h3>It tells you which problem you have</h3><div><p>About 15 seconds off task brings up an alert that names what it saw. If you’re on task but the screen hasn’t moved for about four minutes, it says stuck instead.</p>
            <div className="pair"><p className="alarm">Off task about 15s (YouTube)</p><p className="alarm stuck">Same section on screen for 4 min</p></div></div></li>
          <li><h3>It checks what you finished</h3><p>Paste your work and it looks for each goal, with a quote for every one it finds. In the session above it found three of four. No sources were cited, so that goal stayed unverified.</p></li>
        </ol></section>
      <Library />
      <section className="private"><h2>With local AI, your screen stays on your laptop</h2>
        <ul><li><b>Screenshots</b> are read in memory and never saved.</li><li><b>Keys</b> are counted. Which ones you press is never recorded.</li><li><b>Banking, password and incognito windows</b> are skipped.</li><li><b>The webcam</b> is optional. It follows your head, not your eyes, and no video is kept.</li></ul>
        <p className="hint">You can use your own API key instead. You see the first screenshot and approve it before anything is sent. <a href={`${REPO}/blob/main/docs/PRIVACY.md`}>Privacy details</a></p></section>
      <section className="get"><div><h2>Start with the next thing you have to do</h2><p>Windows 10 or 11. It isn’t signed yet, so Windows may warn you when you open the installer.</p><p className="row"><a className="btn go" href={GET}>Download for Windows</a></p></div>
        <dl><dt>Without AI</dt><dd>Nothing else to install. You mark which apps are part of your task.</dd><dt>With local AI</dt><dd>Install <a href="https://ollama.com">Ollama</a>, then get the 3.3 GB model:<code>ollama pull qwen3-vl:4b-instruct</code></dd></dl></section>
    </main>
    <footer><span>screenaware</span><a href={REPO}>Source</a><a href={`${REPO}/releases`}>All releases</a></footer>
  </>
}
createRoot(document.getElementById('root')!).render(<Site />)
