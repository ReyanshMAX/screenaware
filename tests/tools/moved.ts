// Measures the movement threshold that Stuck depends on. npx electron tests/tools/moved.ts
import { app, nativeImage } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { changedFraction, signature } from '../../src/main/capture.ts'
const LIMIT = 0.0015
const dir = join(import.meta.dirname, '../../kill-tests/images')
const sig = (n: string) => signature(nativeImage.createFromPath(join(dir, `${n}.png`)))
const pairs: [string, string, string, boolean][] = [
  ['paragraph added in Word', 'prog1a', 'prog1b', true], ['code rewritten', 'prog2a', 'prog2b', true], ['table filled in', 'prog3a', 'prog3b', true],
  ['one short sentence added', 'mv0', 'mv2', true], ['same document, captured twice', 'mv0', 'mv1', false],
  ['cursor moved in VS Code', 'same2a', 'same2b', false], ['other cell selected in Excel', 'same3a', 'same3b', false], ['scrolled 4 lines (counts as movement)', 'same1a', 'same1b', true]
]
void app.whenReady().then(() => {
  const out = pairs.map(([n, a, b, want]) => { const f = changedFraction(sig(a), sig(b)); return `${f >= LIMIT === want ? 'ok   ' : 'WRONG'} ${(f * 100).toFixed(3)}% ${n}` })
  writeFileSync(process.env['OUT'] ?? 'moved.txt', out.join('\n') + '\n')
  app.exit(0)
})
