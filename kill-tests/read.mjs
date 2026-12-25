// Reads every test image with the app's own screen reader. node kill-tests/read.mjs <out.json>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ScreenReader } from '../src/main/reader.ts'
const dir = `${import.meta.dirname}/images`, r = new ScreenReader(), out = {}, ms = []
for (const f of readdirSync(dir).filter((x) => x.endsWith('.png'))) {
  const t = performance.now(), lines = await r.read({ toJPEG: () => readFileSync(`${dir}/${f}`) })
  ms.push(performance.now() - t)
  if (lines) out[f.slice(0, -4)] = lines.map((l) => `${l.x},${l.y},${l.h}\t${l.text}`).join('\n'); else console.log('failed', f)
}
r.stop()
writeFileSync(process.argv[2], JSON.stringify(out))
const s = ms.slice(1).sort((a, b) => a - b)
console.log(Object.keys(out).length, 'read, median', Math.round(s[s.length >> 1]), 'ms, worst', Math.round(s.at(-1)), 'ms, first', Math.round(ms[0]), 'ms')
