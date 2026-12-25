// Fills a data folder with made-up sessions, for looking at the design. Never use its output as sample data.
// node tests/tools/seed.mjs <folder>
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Store } from '../../src/main/store.ts'
import { buildSummary } from '../../src/shared/summary.ts'
const dir = process.argv[2]
mkdirSync(dir, { recursive: true })
const db = new Store(join(dir, 'screenaware.sqlite'))
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const int = (a, b) => Math.floor(a + rnd() * (b - a + 1))
const TASKS = [['Write an essay on the causes of the French Revolution', ['Microsoft Word', 'Wikipedia'], ['Microsoft Word', 'Google Chrome']], ['Fix the bug in my CSV parser', ['Visual Studio Code', 'Stack Overflow'], ['Visual Studio Code', 'Google Chrome']], ['Study derivatives for my calculus test', ['OpenStax', 'YouTube'], ['Google Chrome', 'Google Chrome']], ['Finish the pendulum lab report', ['Microsoft Excel', 'Microsoft Word'], ['Microsoft Excel', 'Microsoft Word']]]
const PULL = ['YouTube', 'YouTube', 'Reddit', 'ESPN', 'eBay']
const today = new Date().setHours(0, 0, 0, 0), M = 60000
for (let d = 13; d >= 0; d--) {
  const n = d === 0 ? 2 : [0, 1, 1, 2, 2, 3][int(0, 5)]
  for (let k = 0; k < n; k++) {
    const [task, places, apps] = TASKS[int(0, 3)], start = today - d * 86400000 + (d === 0 ? [9, 13][k] : 10 + k * 4) * 3600000 + int(0, 50) * M
    if (start > Date.now()) continue
    const segments = []
    let t = start
    const add = (state, min, place, app, activity) => { segments.push({ state, start: t, end: t + min * M, app, place, activity }); t += min * M }
    const len = int(18, 95)
    add('unscored', .6, places[0], apps[0], '')
    while (t < start + len * M) {
      const i = int(0, 1)
      add('locked_in', int(5, 18), places[i], apps[i], 'Working on ' + task.toLowerCase())
      const r = rnd()
      if (r < .3) { const p = PULL[int(0, 4)]; add('drifting', int(2, 7), p, 'Google Chrome', 'Browsing ' + p) }
      else if (r < .45) add('stuck', int(2, 6), places[0], apps[0], 'Working on ' + task.toLowerCase())
      else if (r < .52) add('break', 5, '', '', '')
      else if (r < .57) add('private', 1, '', 'Private', '')
      else if (r < .62) add('away', 6, places[0], apps[0], '')
    }
    const criteria = ['States a clear thesis', 'Cites at least two sources', 'At least 100 words'], plannedMin = [25, 45, 60, 90][int(0, 3)]
    const id = db.createSession({ task, criteria, plannedMin, mode: 'local', webcam: false, paper: false, marks: {} }, start)
    db.saveSegments(id, segments); db.endSession(id, t)
    const drifts = segments.filter((s) => s.state === 'drifting')
    const alerts = drifts.map((s, i) => ({ id: i + 1, kind: 'off_track', t: s.start + 88000, text: `Off task about 90s (${s.place})`, streak: 1, causes: [{ signal: 'Screen looks off task', value: '+1.6/s' }] }))
    for (const a of alerts) db.alert(id, a)
    if (rnd() < .8) db.saveSummary(buildSummary({
      sessionId: id, task, mode: 'local', start, end: t, plannedMin, pasted: 'word '.repeat(int(120, 700)), uncheckedChars: 0, observed: ['Writing the second section'], alerts, segments, input: { keys: int(500, 4000), clicks: int(40, 300), scrolls: int(20, 400) },
      criteria: [{ criterion: criteria[0], status: 'met', quote: 'The Revolution was caused above all by a fiscal crisis the monarchy could not solve.', how: 'model', note: '' }, { criterion: criteria[1], status: rnd() < .5 ? 'unverified' : 'partial', quote: '', how: 'model', note: 'No supporting text found.' }, { criterion: criteria[2], status: 'met', quote: '', how: 'counted', note: '412 words counted' }]
    }))
  }
}
db.close()
