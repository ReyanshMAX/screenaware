// Webcam window starts, and app windows cannot reach the network. node tests/tools/lockdown.mjs <cdpPort>
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
process.env.CDP = process.argv[2]
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-lock-')), sim = join(data, 'sim.json')
writeFileSync(sim, JSON.stringify([{ sec: 999, app: 'Microsoft Word', title: 'Essay - Word', image: relative(data, join(root, 'kill-tests/images/prog1a.png')) }]))
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [root, `--data=${data}`, `--remote-debugging-port=${process.argv[2]}`, '--use-fake-device-for-media-stream'], { env: { ...process.env, WR_SIM: sim }, stdio: 'ignore' })
let bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', n); if (!ok) bad++ }
try {
  const p = await page('index.html'); await sleep(1000)
  check('window cannot reach the internet', await p.ev(`fetch('https://example.com',{mode:'no-cors'}).then(()=>false,()=>true)`))
  check('window cannot reach local servers', await p.ev(`fetch('http://127.0.0.1:11434/api/version',{mode:'no-cors'}).then(()=>false,()=>true)`))
  check('main window is refused the camera', await p.ev(`navigator.mediaDevices.getUserMedia({video:true}).then(()=>false,()=>true)`))
  check('no Node in the window', await p.ev(`typeof require==='undefined'&&typeof process==='undefined'`))
  await p.ev(`window.wr.start({task:'t',criteria:[],plannedMin:5,mode:'off',webcam:true,paper:false,marks:{'Microsoft Word':'on_task'}})`)
  let s; for (let i = 0; i < 20; i++) { s = await p.ev('window.wr.getStatus()'); if (s.webcam !== 'starting') break; await sleep(700) }
  check(`webcam window starts (${s.webcam})`, s.webcam === 'on')
  check('on-task mark gives Locked In', (await p.ev('window.wr.getStatus()')).state === 'locked_in')
  // A listening server or a child process counts. Closed connections left by the app's own probe do not.
  const net = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout.split('\n').filter((l) => l.includes('127.0.0.1:11435 ')).map((l) => l.trim().replace(/\s+/g, ' '))
  const kids = spawnSync('powershell', ['-NoProfile', '-c', `(Get-CimInstance Win32_Process -Filter "Name='ollama.exe' AND ParentProcessId=${app.pid}").ProcessId`], { encoding: 'utf8' }).stdout.trim()
  check(`Off mode runs no Ollama of its own (child: ${kids || 'none'}; port: ${net.join(' / ') || 'unused'})`, !kids && !net.some((l) => l.includes('LISTENING')))
  await p.ev('window.wr.toggleBreak()'); await sleep(1300); s = await p.ev('window.wr.getStatus()')
  check('pause stops capture', s.state === 'break' && !s.capturing)
} catch (e) { check(String(e), false) }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad ? 1 : 0)
