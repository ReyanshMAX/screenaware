import { headAway, PITCH_LIMIT, YAW_LIMIT } from '../shared/facing'
import { createFace, openCamera, type FaceSample } from './face'

declare global { interface Window { trial: { save(d: unknown): Promise<void> } } }
const $ = (id: string) => document.getElementById(id)!
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0
const say = (s: string) => new Promise<void>((r) => {
  const u = new SpeechSynthesisUtterance(s); u.onend = () => r(); setTimeout(r, 4000); speechSynthesis.speak(u)
})
type Label = 'read' | 'away' | 'left'
const PASSAGE = 'Read this paragraph normally. The Estates-General met in May 1789 for the first time since 1614. Its three orders could not agree on how to vote, and by June the Third Estate had declared itself a National Assembly.'
const LOOK = ['Look left, away from the screen', 'Look right, away from the screen', 'Look down at your lap', 'Look at the ceiling', 'Turn your head to the left']

$('go').onclick = async () => {
  ;($('go') as HTMLButtonElement).disabled = true
  try { await run() } catch (e) { $('big').textContent = 'Failed'; $('sub').textContent = String(e) }
}

async function run() {
  const v = $('v') as HTMLVideoElement
  $('sub').textContent = 'Loading the face model.'
  await openCamera(v)
  const detect = await createFace()
  const sample = async (ms: number) => {
    const out: FaceSample[] = [], end = performance.now() + ms
    while (performance.now() < end) { out.push(detect(v)); await sleep(100) }
    return out
  }
  $('big').textContent = 'Look at the screen'; $('sub').textContent = PASSAGE
  await say('Calibration. Sit normally and read the text on screen.')
  await sleep(1000)
  const c = (await sample(3000)).filter((s) => s.facePresent)
  if (c.length < 10) throw new Error('No face found during calibration. Check the camera and lighting, then restart.')
  const cal = { yaw: median(c.map((s) => s.yaw)), pitch: median(c.map((s) => s.pitch)) }

  // "Leave" trials run last, together, so there is less getting up and down mid-run.
  const order: Label[] = [...Array(10).fill('read'), ...Array(10).fill('away')]
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!] }
  order.push(...Array<Label>(10).fill('left'))

  const trials = []
  let look = 0
  for (const [i, label] of order.entries()) {
    const text = label === 'read' ? 'Read the screen' : label === 'away' ? LOOK[look++ % LOOK.length]! : 'Move fully out of the camera view'
    $('big').textContent = text; $('sub').textContent = PASSAGE; $('n').textContent = `${i + 1} of ${order.length}`
    await say(text)
    await sleep(label === 'left' ? 2500 : 1200)
    const s = await sample(2500)
    const none = s.filter((x) => !x.facePresent).length / s.length
    const away = s.filter((x) => x.facePresent && headAway(x, cal)).length / s.length
    const got: Label = none > 0.5 ? 'left' : away > (1 - none) / 2 ? 'away' : 'read'
    trials.push({ text, label, got, samples: s.map((x) => [x.facePresent ? 1 : 0, +x.yaw.toFixed(1), +x.pitch.toFixed(1)]) })
    if (label !== 'read') { await say(label === 'left' ? 'Come back' : 'Look back'); await sleep(label === 'left' ? 1500 : 500) }
  }
  const correct = trials.filter((t) => t.label === t.got).length
  await window.trial.save({ at: new Date().toISOString(), limits: { YAW_LIMIT, PITCH_LIMIT }, cal, correct, of: trials.length, trials })
  $('big').textContent = `${correct} of ${trials.length}`; $('sub').textContent = 'Saved. You can close this window.'; $('n').textContent = ''
  ;(v.srcObject as MediaStream).getTracks().forEach((t) => t.stop())
}
