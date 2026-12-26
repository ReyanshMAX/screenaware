// Quick switches while a slow picture check is running. The window you land on must be judged first, and the rest afterwards.
// Needs a build and the model. node tests/tools/burst.mjs <cdpPort> <textless image> [app.asar]
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
process.env.CDP = process.argv[2]
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-burst-')), sim = join(data, 'sim.json')
const img = (n) => relative(data, join(root, `kill-tests/images/${n}.png`)), chrome = (title, n) => ({ app: 'Google Chrome', title: `${title} - Google Chrome`, image: img(n) })
writeFileSync(sim, JSON.stringify([
  { sec: 6, app: 'Some Game', title: 'Game', image: relative(data, process.argv[3]) },
  { sec: 4, ...chrome('csv docs', 'on04') }, { sec: 4, ...chrome('eBay', 'off02') }, { sec: 4, ...chrome('NBA', 'off03') }, { sec: 3, ...chrome('music', 'off01') }, { sec: 3, ...chrome('snake', 'off05') },
  { sec: 999, app: 'Microsoft Word', title: 'Essay - Word', image: img('on01') }
]))
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [process.argv[4] ?? root, `--data=${data}`, `--remote-debugging-port=${process.argv[2]}`], { env: { ...process.env, WR_SIM: sim }, stdio: 'ignore' })
let bad = 0
try {
  const p = await page('index.html'); await sleep(500)
  await p.ev("window.wr.checkAi('local')")
  await p.ev(`window.wr.start({task:'Write an essay on the causes of the French Revolution',criteria:[],plannedMin:5,mode:'local',webcam:false,paper:false,marks:{}})`)
  let word = 0, s
  for (;;) {
    s = await p.ev('window.wr.getStatus()')
    if (!word && s.app === 'Microsoft Word' && s.state === 'locked_in') word = s.elapsedSec
    const left = new Set(s.segments.filter((x) => x.state === 'unscored').map((x) => x.place || x.app))
    if ((word && !left.size && s.elapsedSec > 28) || s.elapsedSec > 85) { console.log(`all judged at ${s.elapsedSec}s, still blank: ${[...left].join(', ') || 'none'}`); break }
    await sleep(400)
  }
  console.log(word ? `${word <= 34 ? 'ok   ' : 'FAIL '} landed on Word at 24s, judged ${word - 24}s later` : 'FAIL  never judged')
  if (!word || word > 34 || s.segments.some((x) => x.state === 'unscored' && x.app && x.end - x.start > 1500)) bad = 1
} catch (e) { console.log('FAIL ', String(e)); bad = 1 }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
process.exit(bad)
