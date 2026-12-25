// The app's own Ollama: start, classify on the GPU, recover from a frozen runner, stop on quit.
// Needs port 11435 free and a build. node tests/tools/ollama-life.mjs <cdpPort> [exe]
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
process.env.CDP = process.argv[2]
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-life-')), sim = join(data, 'sim.json')
const img = (n) => relative(data, join(root, `kill-tests/images/${n}.png`))
writeFileSync(sim, JSON.stringify([{ sec: 90, app: 'Microsoft Word', title: 'French Revolution essay - Word', image: img('prog1a') }, { sec: 999, app: 'Google Chrome', title: 'Estates General of 1789 - Wikipedia - Google Chrome', image: img('on02') }]))
const url = 'http://127.0.0.1:11435'
const up = () => fetch(`${url}/api/version`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false)
const out = (c, a) => spawnSync(c, a, { encoding: 'utf8' }).stdout ?? ''
const listener = () => /127\.0\.0\.1:11435\s+\S+\s+LISTENING\s+(\d+)/.exec(out('netstat', ['-ano']))?.[1]
const runner = (parent) => out('powershell', ['-NoProfile', '-c', `(Get-CimInstance Win32_Process -Filter "Name='llama-server.exe' AND ParentProcessId=${parent}").ProcessId`]).trim()
let bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', n); if (!ok) bad++ }
if (await up()) { console.log('port 11435 is already in use'); process.exit(2) }
const t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(0)}s`
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [root, `--data=${data}`, `--remote-debugging-port=${process.argv[2]}`], { env: { ...process.env, WR_SIM: sim, WR_FRAME_TIMEOUT: '55000' }, stdio: ['ignore', 'pipe', 'pipe'] })
for (const s of [app.stdout, app.stderr]) s.on('data', (d) => { for (const l of String(d).split('\n')) if (/model call|ollama/i.test(l)) console.log(`      app: ${l.trim()} (${at()})`) })
try {
  const p = await page('index.html'); await sleep(500)
  await p.ev(`window.wr.start({task:'Write an essay on the causes of the French Revolution',criteria:[],plannedMin:5,mode:'local',webcam:false,paper:false,marks:{}})`)
  const pid = listener(); check(`app started its own server (${at()})`, !!pid)
  const wait = async (f, sec) => { for (let i = 0; i < sec; i++) { const s = await p.ev('window.wr.getStatus()'); if (f(s)) return s; await sleep(1000) } return null }
  const first = await wait((s) => s.activity && s.state !== 'unscored', 85)
  check(`first frame judged: ${first?.state}, "${first?.activity}" (${at()})`, first?.state === 'locked_in')
  const m = (await (await fetch(`${url}/api/ps`)).json()).models?.[0]
  check(`model is fully on the GPU (${m?.size_vram} of ${m?.size})`, !!m && m.size_vram >= m.size * 0.99)
  await wait((s) => s.app === 'Google Chrome' && s.classifying, 90)
  const r = runner(pid)
  out('python', ['-c', `import ctypes;h=ctypes.windll.kernel32.OpenProcess(0x1F0FFF,0,${r});print(ctypes.windll.ntdll.NtSuspendProcess(h))`])
  console.log(`      froze runner ${r} (${at()})`)
  const again = await wait((s) => s.app === 'Google Chrome' && s.activity, 130)
  console.log(`      server ${pid} -> ${listener()}, runner ${r} -> ${runner(listener())}`)
  check(`recovered and judged the frame: "${again?.activity}" (${at()})`, !!again && listener() !== pid)
  await p.ev('window.wr.requestEnd()'); await p.ev('window.wr.finish({pasted:null,selfReported:null})').catch(() => {})
  await p.ev('window.close()').catch(() => {})
  await sleep(4000)
  check('server is gone after quitting', !(await up()) && !out('tasklist', ['/FI', `PID eq ${app.pid}`]).includes('electron'))
} catch (e) { check(String(e), false) }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad ? 1 : 0)
