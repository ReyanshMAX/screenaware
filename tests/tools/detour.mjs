// A short detour judged late must not penalise the window you came back to. Also: the HUD never takes focus.
// Needs a build and the model. node tests/tools/detour.mjs <cdpPort>
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
process.env.CDP = process.argv[2]
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-det-')), sim = join(data, 'sim.json')
const img = (n) => relative(data, join(root, `kill-tests/images/${n}.png`))
const word = { app: 'Microsoft Word', title: 'French Revolution essay - Word' }
writeFileSync(sim, JSON.stringify([{ sec: 50, ...word, image: img('prog1a') }, { sec: 9, app: 'Google Chrome', title: 'Rick Astley - YouTube - Google Chrome', image: img('off01') }, { sec: 999, ...word, image: img('prog1a') }]))
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [root, `--data=${data}`, `--remote-debugging-port=${process.argv[2]}`], { env: { ...process.env, WR_SIM: sim }, stdio: 'ignore' })
let bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', n); if (!ok) bad++ }
try {
  const p = await page('index.html'); await sleep(500)
  await p.ev(`window.wr.start({task:'Write an essay on the causes of the French Revolution',criteria:[],plannedMin:5,mode:'local',webcam:false,paper:false,marks:{}})`)
  await sleep(4000)
  const py = `import win32gui,win32process
def cb(h,_):
    if win32process.GetWindowThreadProcessId(h)[1]==${app.pid} and win32gui.IsWindowVisible(h):
        s=win32gui.GetWindowLong(h,-20)
        if s&8: print('topmost noactivate' if s&0x08000000 else 'topmost activatable')
win32gui.EnumWindows(cb,None)`
  const hud = spawnSync('python', ['-c', py], { encoding: 'utf8' }).stdout.trim()
  check(`HUD cannot take focus (${hud})`, hud === 'topmost noactivate')
  let max = 0, drift = false, alerted = false, judged = false, back = 0
  for (let i = 0; i < 125; i++) {
    const s = await p.ev('window.wr.getStatus()')
    const det = s.segments.some((x) => x.app === 'Google Chrome' && x.activity)
    if (det) judged = true
    if (s.alert) alerted = true
    if (s.app === 'Microsoft Word' && s.elapsedSec > 60) { max = Math.max(max, s.offTrack); drift ||= s.state === 'drifting'; if (judged) back++ }
    if (back > 6) break
    await sleep(1000)
  }
  check('the detour was judged after returning', judged)
  // 9 seconds off task are worth about 64 points. An alert needs 100.
  check(`off-track score stayed at ${max.toFixed(1)}, no alert, back at work never shown as drifting`, max < 100 && !drift && !alerted)
} catch (e) { check(String(e), false) }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad ? 1 : 0)
