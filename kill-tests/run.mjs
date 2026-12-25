// Kill test 1. node kill-tests/run.mjs <model> <dev|images|pairs> [port]
// Same model, image size and prompt for accuracy and timing. Resumable: one JSON line per frame.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { framePrompt, FRAME_SCHEMA } from '../src/shared/prompt.ts'

const [, , model, set, port = '11434'] = process.argv
const dir = import.meta.dirname
const cases = JSON.parse(readFileSync(`${dir}/cases.json`, 'utf8'))
const titles = JSON.parse(readFileSync(`${dir}/images/titles.json`, 'utf8'))
const log = `${dir}/results/raw/${model.replace(':', '_')}.${set}.jsonl`
const done = new Map(existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.name, r]) : [])

const resize = (name) => execFileSync('python', ['-c', `
import sys,io;from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB');k=1280/max(im.size)
if k<1: im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
b=io.BytesIO();im.save(b,'PNG');sys.stdout.buffer.write(b.getvalue())`, `${dir}/images/${name}.png`], { maxBuffer: 5e7 }).toString('base64')

async function ask(name, task, last, elapsedMin, changed) {
  if (done.has(name)) return done.get(name)
  const [t, criteria] = cases.tasks[task]
  const [app, title] = titles[name]
  const image = resize(name)
  const t0 = performance.now()
  const r = await (await fetch(`http://127.0.0.1:${port}/api/chat`, {
    method: 'POST',
    body: JSON.stringify({
      model, stream: false, format: FRAME_SCHEMA, keep_alive: '30m',
      options: { temperature: 0, num_ctx: 8192, num_predict: 220 },
      messages: [{ role: 'user', content: framePrompt({ task: t, criteria, app, title, lastActivity: last, elapsedMin, changed }), images: [image] }]
    })
  })).json()
  let out = null
  try { out = JSON.parse(r.message.content) } catch { /* recorded as invalid */ }
  const row = { name, sec: (performance.now() - t0) / 1000, load: (r.load_duration ?? 0) / 1e9, out, raw: out ? undefined : r }
  appendFileSync(log, JSON.stringify(row) + '\n')
  return row
}

const rows = []
if (set === 'pairs') {
  let ok = 0
  for (const [name, task, progress] of cases.pairs) {
    const a = await ask(name + 'a', task, undefined, 5, true)
    const b = await ask(name + 'b', task, a.out?.activity, 6, true)
    const said = !/^\s*(none|no\b|nothing|unchanged|n\/a)|^\s*$/i.test(b.out?.progress_delta ?? '')
    if (b.out && said === progress) ok++
    rows.push(a, b)
    console.log(name, said === progress ? 'ok   ' : 'WRONG', `"${a.out?.activity}" -> "${b.out?.progress_delta}"`)
  }
  console.log(`pairs ${ok}/${cases.pairs.length}`)
} else {
  const m = {}
  let ok = 0
  for (const [name, task, label] of cases[set]) {
    const r = await ask(name, task, undefined, 5, true)
    const got = r.out?.state ?? 'invalid'
    m[`${label}->${got}`] = (m[`${label}->${got}`] ?? 0) + 1
    if (got === label) ok++
    rows.push(r)
    console.log(name, got === label ? 'ok   ' : 'WRONG', r.sec.toFixed(1) + 's', JSON.stringify(r.out))
  }
  console.log(`${set} ${ok}/${cases[set].length}`, m)
}
const warm = rows.filter((r) => r.load < 1).map((r) => r.sec).sort((a, b) => a - b)
const cold = rows.filter((r) => r.load >= 1).map((r) => r.sec.toFixed(1))
if (warm.length) console.log(`warm n=${warm.length} median ${warm[warm.length >> 1].toFixed(1)}s worst ${warm.at(-1).toFixed(1)}s; cold ${cold.join(', ') || 'none'}`)
