// BYOK end to end against a mock provider. Needs a build. node tests/tools/byok.mjs <approve|decline> <cdpPort> <mockPort>
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [, , what, cdp, port] = process.argv
process.env.CDP = cdp
const { page, sleep } = await import('./cdp.mjs')
const root = join(import.meta.dirname, '../..'), data = mkdtempSync(join(tmpdir(), 'wr-byok-'))
const KEY = 'test-key-' + Math.random().toString(36).slice(2)
const seen = []
createServer((q, s) => { let b = ''; q.on('data', (d) => { b += d }); q.on('end', () => {
  seen.push({ url: q.url, auth: q.headers.authorization, body: b })
  const j = JSON.parse(b), pr = JSON.stringify(j.messages)
  const c = pr.includes('CLAIM about') ? { says: 'x', proof: 'yes' } : pr.includes('CRITERION:') ? { quote: 'A plain sentence that is really here', status: 'met' } : pr.includes('Facts about') ? { notes: ['You stayed on the task.'], change: 'Start earlier.' }
    : { evidence: 'e', activity: 'Writing the essay', mode: 'producing', state: 'on_task', progress_delta: 'none', confidence: 0.9 }
  s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(c) } }] }))
}) }).listen(Number(port), '127.0.0.1')
const sim = join(data, 'sim.json')
const { relative } = await import('node:path')
writeFileSync(sim, JSON.stringify([{ sec: 999, app: 'Microsoft Word', title: 'Essay - Word', image: relative(data, join(root, 'kill-tests/images/prog1a.png')) }]))
const app = spawn(join(root, 'node_modules/electron/dist/electron.exe'), [root, `--data=${data}`, `--remote-debugging-port=${cdp}`], { env: { ...process.env, WR_SIM: sim }, stdio: 'ignore' })
let bad = 0
const check = (n, ok) => { console.log(ok ? 'ok   ' : 'FAIL ', n); if (!ok) bad++ }
try {
  const p = await page('index.html'); await sleep(1200)
  await p.ev(`window.wr.saveSettings({byokUrl:'http://127.0.0.1:${port}/v1',byokModel:'mock'}).then(()=>window.wr.setKey('${KEY}'))`)
  await p.ev(`window.wr.start({task:'Write an essay',criteria:['Has a plain sentence'],plannedMin:5,mode:'byok',webcam:false,paper:false,marks:{}})`)
  let s; for (let i = 0; i < 25; i++) { s = await p.ev('window.wr.getStatus()'); if (s.approval === 'waiting_for_user') break; await sleep(1000) }
  check('asks for approval with a real frame', s.approval === 'waiting_for_user' && (await p.ev('window.wr.getPreview().then(x=>x.image.length)')) > 10000)
  await sleep(11000)
  check('nothing sent before the answer', seen.length === 0)
  await p.ev(`window.wr.approve(${what === 'approve'})`)
  await sleep(14000)
  s = await p.ev('window.wr.getStatus()')
  if (what === 'approve') { check('frames sent after approval', seen.length >= 1 && seen[0].body.includes('data:image/png')); check('state follows the reply', s.state === 'locked_in') }
  else check('nothing sent after declining', seen.length === 0 && s.mode === 'off')
  await p.ev('window.wr.requestEnd()')
  const r = await p.ev(`window.wr.finish({pasted:'A plain sentence that is really here, in my work.',selfReported:null})`)
  if (what === 'approve') check('paste check ran at the provider', r.criteria[0].status === 'met')
  else check('no paste check after declining', seen.length === 0 && r.criteria[0].status === 'unverified')
  check('key only in the Authorization header', seen.every((x) => x.auth === `Bearer ${KEY}` && !x.body.includes(KEY) && !x.url.includes(KEY)))
  await p.ev('window.close()'); await sleep(1500)
  const files = readdirSync(data, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name))
  const has = (n) => files.filter((f) => { try { return readFileSync(f).includes(n) } catch { return false } })
  check('key is not on disk in plain text', has(KEY).length === 0)
  check('pasted work is not on disk', has('in my work.').length === 0)
  check('no image written to disk', !files.some((f) => /\.(png|jpe?g|webp)$/i.test(f)) && has(Buffer.from('89504e470d0a1a0a', 'hex')).length === 0)
} catch (e) { check(String(e), false) }
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F'])
console.log(what, bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
