// Real screen capture, text reading and key counting on a browser window this script opens. Every other window is ignored.
// One tab changes from the essay to shoe shopping with the same title. The status window is visible to capture, as when filming.
// Takes the foreground for about 70s. Needs a build and the model. node tests/tools/real.mjs <cdpPort>
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
process.env.CDP = process.argv[2]
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-real-')), MARK = 'screenaware real test'
const html = (n) => readFileSync(join(root, `kill-tests/images/html/${n}.html`), 'utf8').replace(/<div class=t>.*?<\/div>/, '')
const body = (s) => s.slice(s.indexOf('</style>') + 8)
const file = join(data, 'page.html')
writeFileSync(file, `<title>${MARK}</title>${html('s01')}<script>onclick=()=>{};window.go=()=>{document.body.innerHTML=${JSON.stringify(body(html('s02')))}};setTimeout(go,+new URLSearchParams(location.search).get('after')*1000)</script>`)
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [root, `--data=${data}`, `--remote-debugging-port=${process.argv[2]}`], { env: { ...process.env, WR_ONLY: MARK }, stdio: 'ignore' })
// F24 does nothing in any app. Without a key now and then, an empty chair counts as Away.
const keys = spawn('python', ['-c', 'import ctypes,time\nfor _ in range(45):\n    ctypes.windll.user32.keybd_event(0x87,0,0,0);ctypes.windll.user32.keybd_event(0x87,0,2,0);time.sleep(2)'], { stdio: 'ignore' })
let web, bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', n); if (!ok) bad++ }
try {
  const p = await page('index.html'); await sleep(500)
  await p.ev('window.wr.saveSettings({hudInRecordings:true})')
  const ai = await p.ev("window.wr.checkAi('local')"); if (!ai.ok) throw new Error(ai.message)
  await sleep(14000)
  await p.ev(`window.wr.start({task:'Write an essay on the causes of the French Revolution',criteria:[],plannedMin:5,mode:'local',webcam:false,paper:false,marks:{}})`)
  web = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [`--user-data-dir=${join(data, 'chrome')}`, '--no-first-run', '--start-maximized', `--app=${pathToFileURL(file)}?after=25`], { stdio: 'ignore' })
  const t0 = Date.now(); let on = 0, off = 0, last = '', seen = 0
  for (let i = 0; i < 50; i++) {
    const s = await p.ev('window.wr.getStatus()'), t = Math.round((Date.now() - t0) / 1000)
    if (s.app) seen++
    const l = `${s.app}|${s.state}|${s.activity}`; if (l !== last) console.log(`  ${t}s ${s.app || '(nothing allowed in front)'} ${s.state} "${s.activity}"`); last = l
    if (s.state === 'locked_in' && s.activity) on ||= t
    if (s.state === 'drifting') off ||= t
    await sleep(1000)
  }
  await p.ev('window.wr.requestEnd()'); const sum = await p.ev('window.wr.finish({pasted:null,selfReported:null})')
  check(`real key presses were counted (${sum.input.keys})`, sum.input.keys >= 15)
  check(`the test window was in front for ${seen} of 50 checks`, seen > 40)
  check(`essay judged on task after ${on}s`, on > 0)
  check(`shopping judged off task at ${off}s, page changed at about 25s`, off > 25)
} catch (e) { check(String(e), false) }
keys.kill()
if (web) spawnSync('taskkill', ['/PID', String(web.pid), '/T', '/F'])
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad ? 1 : 0)
