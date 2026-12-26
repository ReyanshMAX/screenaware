// The fast on-task check, using the app's own code. node kill-tests/fast.mjs <port> <ocr.json> <set...>
// ocr.json maps an image name to the text lines Windows read from it. Build it with kill-tests/read.mjs.
import { readFileSync } from 'node:fs'
import { digest, parseLines, SENT } from '../src/shared/screen-text.ts'
import { ollamaTransport, Provider } from '../src/main/provider.ts'
const [, , port, ocrFile, ...sets] = process.argv
const dir = import.meta.dirname, json = (f) => JSON.parse(readFileSync(f, 'utf8'))
const cases = json(`${dir}/cases.json`), titles = json(`${dir}/images/titles.json`), ocr = json(ocrFile)
const p = new Provider(ollamaTransport(`http://127.0.0.1:${port}`, process.env.MODEL ?? 'qwen3-vl:4b-instruct'))
for (const spec of sets) {
  const [set, part] = spec.split(':'), all = cases[set], half = Math.ceil(all.length / 2)
  const rows = part === 'a' ? all.slice(0, half) : part === 'b' ? all.slice(half) : all
  const sec = [], wrong = []
  for (const [name, task, label, src] of rows) {
    // Text-only cases carry their own window and words.
    const [app, title] = titles[name] ?? src, text = titles[name] ? digest(parseLines(ocr[name]), SENT) : src[2]
    const t0 = performance.now(), r = await p.glance(cases.tasks[task]?.[0] ?? task, { app, title, text })
    sec.push((performance.now() - t0) / 1000)
    if (r.state !== label) wrong.push(name)
    console.log(`  ${name} ${r.state === label ? 'ok   ' : 'WRONG'} ${sec.at(-1).toFixed(1)}s ${label} "${r.activity}"`)
  }
  sec.sort((a, b) => a - b)
  console.log(`${spec}: ${rows.length - wrong.length}/${rows.length}  median ${sec[sec.length >> 1].toFixed(1)}s worst ${sec.at(-1).toFixed(1)}s  wrong: ${wrong.join(' ') || 'none'}`)
}
