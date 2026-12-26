// Two detours with work in between. Each must alert about 15s after the switch, and going back must clear it.
// Needs a build and, for "local", the model. node tests/tools/drift.mjs <local|off> <cdpPort> [path to a packaged app.asar]
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
const [, , mode, port, asar] = process.argv
process.env.CDP = port
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-drift-')), sim = join(data, 'sim.json')
const img = (n) => relative(data, join(root, `kill-tests/images/${n}.png`))
const word = { app: 'Microsoft Word', title: 'French Revolution essay - Word', image: img('prog1a') }, tube = { app: 'Google Chrome', title: 'Rick Astley - YouTube - Google Chrome', image: img('off01') }
writeFileSync(sim, JSON.stringify([{ sec: 30, ...word }, { sec: 23, ...tube }, { sec: 18, ...word }, { sec: 23, ...tube }, { sec: 999, ...word }]))
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [asar ?? root, `--data=${data}`, `--remote-debugging-port=${port}`], { env: { ...process.env, WR_SIM: sim }, stdio: 'ignore' })
let bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', `${mode}: ${n}`); if (!ok) bad++ }
try {
  const p = await page('index.html'); await sleep(500)
  await p.ev(`window.wr.start({task:'Write an essay on the causes of the French Revolution',criteria:[],plannedMin:5,mode:'${mode}',webcam:false,paper:false,marks:${mode === 'off' ? "{'Microsoft Word':'on_task','Google Chrome':'off_task'}" : '{}'}})`)
  const visits = []; let app0 = '', stray = false, end = Date.now() + 99000
  while (Date.now() < end) {
    const s = await p.ev('window.wr.getStatus()'), t = Date.now()
    if (s.app && s.app !== app0) { app0 = s.app; visits.push({ app: s.app, t, alert: 0, text: '', kept: false }) }
    const v = visits.at(-1)
    if (v?.app === 'Google Chrome' && s.alert && !v.alert) { v.alert = (t - v.t) / 1000; v.text = s.alert.text }
    if (v?.app === 'Microsoft Word') { if (s.alert && t - v.t > 8000) v.kept = true; if (s.state === 'drifting') stray = true }
    await sleep(400)
  }
  const off = visits.filter((v) => v.app === 'Google Chrome')
  check(`two detours seen (${off.length})`, off.length === 2)
  for (const v of off) check(`alert ${v.alert.toFixed(1)}s after the switch: "${v.text}"`, v.alert >= 12 && v.alert <= 22)
  check('work was never called drifting, and going back cleared the alert', !stray && !visits.some((v) => v.kept))
} catch (e) { check(String(e), false) }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad ? 1 : 0)
