// Head turned, face lost, and "I was working", through the whole app. The camera is Chromium's fake one and its readings are scripted.
// No model needed. Needs a build. node tests/tools/facing.mjs <turned|lost> <cdpPort> [screenshot folder] [path to a packaged app.asar]
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
const [, , kind, port, shots, asar] = process.argv
process.env.CDP = port
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-face-')), sim = join(data, 'sim.json')
const word = { app: 'Microsoft Word', title: 'Essay - Word', image: relative(data, join(root, 'kill-tests/images/prog1a.png')) }
writeFileSync(sim, JSON.stringify([{ sec: 15, ...word }, { sec: 999, ...word, idle: 0 }]))
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [asar ?? root, `--data=${data}`, `--remote-debugging-port=${port}`, '--use-fake-device-for-media-stream'], { env: { ...process.env, WR_SIM: sim }, stdio: 'ignore' })
let bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', `${kind}: ${n}`); if (!ok) bad++ }
const AHEAD = [true, -5, 19], AWAY = kind === 'lost' ? [false, 0, 0] : [true, -36, 5]
try {
  const p = await page('index.html'); await sleep(500)
  await p.ev(`window.wr.start({task:'Essay',criteria:[],plannedMin:5,mode:'off',webcam:true,paper:false,marks:{'Microsoft Word':'on_task'}})`)
  const cam = await page('webcam.html'), st = () => p.ev('window.wr.getStatus()')
  for (let i = 0; i < 25 && (await st()).webcam !== 'on'; i++) await sleep(300)
  // Replace the detector's readings with ours.
  await cam.ev(`(()=>{const top=setInterval(()=>{},1e6);for(let i=0;i<=top;i++)clearInterval(i);window.look=${JSON.stringify(AHEAD)};setInterval(()=>{const[p,y,h]=window.look;window.cam.send({present:p,yaw:y,pitch:h,t:Date.now()})},500)})()`)
  const look = (l) => cam.ev(`void(window.look=${JSON.stringify(l)})`)
  await sleep(14000)
  let s = await st()
  check(`facing the screen reads as facing (${s.facing}, ${s.state})`, s.facing === 'facing' && s.state === 'locked_in')
  await look(AWAY); const t0 = Date.now(); let drift = 0, alert = 0
  while (Date.now() - t0 < 45000 && !alert) { s = await st(); const t = Math.round((Date.now() - t0) / 1000); if (s.state === 'drifting') drift ||= t; if (s.alert) alert = t; await sleep(400) }
  check(`drifting after ${drift}s`, drift >= 4 && drift <= 10)
  check(`alert after ${alert}s: "${s.alert?.text}"`, alert >= 25 && alert <= 37 && s.alert.head)
  await sleep(4000); s = await st()
  check('the alert stays up while still looking away', !!s.alert)
  if (shots) { const h = await page('hud.html'); await h.shot(`${shots}/hud-${kind}.png`); await p.shot(`${shots}/live-${kind}.png`) }
  if (kind === 'lost') {
    await p.ev("window.wr.act('part_of_task')"); await sleep(9000); s = await st()
    check(`"I was working" turns it back into focus (${s.state})`, s.state === 'locked_in' && !s.segments.some((x) => x.state === 'drifting'))
  } else {
    await look(AHEAD); await sleep(4000); s = await st()
    check(`looking back clears it (${s.state})`, !s.alert && s.state === 'locked_in')
    const lost = s.segments.filter((x) => x.state === 'drifting')
    check(`the time is filed as "${lost[0]?.place}"`, lost.length === 1 && lost[0].place === 'Away from the screen')
  }
} catch (e) { check(String(e), false) }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad ? 1 : 0)
