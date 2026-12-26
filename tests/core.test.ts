import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ScoreEngine, type Signals } from '../src/shared/scoring.ts'
import { episodes, focusScore, Timeline } from '../src/shared/timeline.ts'
import { checkResult, chunk, countCriterion, countWords, outputScore, quoteFound } from '../src/shared/paste.ts'
import { DEFAULT_EXCLUDED, isExcluded } from '../src/shared/exclude.ts'

const base: Signals = { vision: 'none', mode: 'producing', screenUnchanged: false, noProgress: false, headAway: null, facePresent: null, idleSec: 0, unchangedSec: 0, paused: null, offMode: false }
const fireAt = (s: Partial<Signals>, limit = 3600) => {
  const e = new ScoreEngine()
  for (let t = 1; t <= limit; t++) { const r = e.step(1, { ...base, ...s }); if (r.fired) return { t, kind: r.fired.kind } }
  return null
}
const near = (r: { t: number } | null, want: number) => assert.ok(r && Math.abs(r.t - want) <= 3, `${r?.t} vs ${want}`)

test('fire times match ARCHITECTURE.md', () => {
  near(fireAt({ vision: 'off_task' }), 15)
  near(fireAt({ vision: 'off_task', headAway: true, facePresent: true }), 9)
  near(fireAt({ vision: 'on_task', noProgress: true }), 243)
  near(fireAt({ vision: 'on_task', noProgress: true, mode: 'consuming' }), 538)
  near(fireAt({ vision: 'on_task', headAway: true, facePresent: true }), 9)
})
test('sitting still never counts as drifting', () => {
  assert.equal(fireAt({ idleSec: 60, screenUnchanged: true }), null)
})
test('short detours do not add up once you are back at work, and each long one gets its own alert', () => {
  const e = new ScoreEngine(), off = (n: number) => { for (let i = 1; i <= n; i++) if (e.step(1, { ...base, vision: 'off_task' }).fired) return i; return 0 }
  for (let k = 0; k < 10; k++) { assert.equal(off(12), 0); e.backOnTask() }
  assert.ok(off(20) >= 13)
  assert.equal(off(60), 0)
  e.backOnTask()
  const again = off(20)
  assert.ok(again >= 13 && again <= 17, `second alert at ${again}`)
})
test('an unjudged window is not called drifting because of the one before it', () => {
  const e = new ScoreEngine()
  for (let i = 0; i < 12; i++) e.step(1, { ...base, vision: 'off_task' })
  assert.equal(e.step(1, base).state, 'unscored')
})
test('private, break, away and unclear add nothing', () => {
  assert.equal(fireAt({ vision: 'off_task', paused: 'break' }), null)
  assert.equal(fireAt({ vision: 'off_task', paused: 'private' }), null)
  assert.equal(fireAt({ vision: 'off_task', facePresent: false, idleSec: 130 }), null)
  assert.equal(fireAt({ vision: 'unclear' }), null)
})
test('states follow priority order', () => {
  const e = new ScoreEngine()
  assert.equal(e.step(1, { ...base, vision: 'on_task' }).state, 'locked_in')
  assert.equal(e.step(1, base).state, 'unscored')
  assert.equal(e.step(1, { ...base, idleSec: 301, screenUnchanged: true }).state, 'away')
  for (let i = 0; i < 40; i++) e.step(1, { ...base, vision: 'off_task' })
  assert.equal(e.step(1, { ...base, vision: 'off_task' }).state, 'drifting')
})
test('sitting still on the task reads as stuck, never as drifting', () => {
  for (const mode of ['producing', 'consuming'] as const) {
    const e = new ScoreEngine(), seen = new Set<string>()
    for (let i = 1; i <= 600; i++) seen.add(e.step(1, { ...base, vision: 'on_task', mode, noProgress: true, screenUnchanged: true, idleSec: Math.min(i, 290) }).state)
    assert.deepEqual([...seen], ['locked_in', 'stuck'])
  }
  const e = new ScoreEngine()
  let last = ''
  for (let i = 1; i <= 100; i++) last = e.step(1, { ...base, vision: 'on_task', noProgress: true, screenUnchanged: true, idleSec: i, headAway: true, facePresent: true }).state
  assert.equal(last, 'drifting')
})
test('moving again after a stuck alert ends the stuck spell', () => {
  const e = new ScoreEngine(), still = { ...base, vision: 'on_task' as const, noProgress: true }
  let r = e.step(1, still)
  while (!r.fired) r = e.step(1, still)
  assert.equal(e.step(1, still).state, 'stuck')
  e.progress()
  assert.equal(e.step(1, still).state, 'locked_in')
})
test('once a window is judged, all its earlier unjudged time is relabeled', () => {
  const t = new Timeline(), add = (from: number, to: number, key: string, vision: 'none' | 'off_task' = 'none') => { for (let i = from; i < to; i++) t.add({ t: i * 1000, state: vision === 'none' ? 'unscored' : 'drifting', vision, key, app: key, place: key, activity: '' }) }
  add(0, 20, 'word'); add(20, 40, 'youtube'); add(40, 70, 'word')
  // Judged on the second visit: the first visit is filled in too, but only the current wait is returned.
  assert.equal(t.verdict('word', 'on_task', 'writing', 40000), 30)
  t.verdict('youtube', 'unclear', '', 20000)
  assert.equal(t.verdict('youtube', 'off_task', 'video', 20000), 0)
  assert.deepEqual(t.segments().map((s) => [s.state, (s.end - s.start) / 1000]), [['locked_in', 20], ['drifting', 20], ['locked_in', 30]])
  assert.equal(focusScore(t.segments()).notScoredMin, 0)
  assert.equal(episodes(t.segments(), 'drifting'), 1)
  t.correct('youtube')
  assert.equal(focusScore(t.segments()).value, 100)
})
test('marking an app fills in its unjudged time but leaves judged time alone', () => {
  const t = new Timeline()
  t.add({ t: 0, state: 'unscored', vision: 'none', key: 'a', app: 'Chrome', place: '', activity: '' })
  t.add({ t: 1000, state: 'drifting', vision: 'off_task', key: 'b', app: 'Chrome', place: '', activity: '' })
  t.markApp('Chrome', 'on_task')
  assert.deepEqual(t.segments().map((s) => s.state), ['locked_in', 'drifting'])
})
test('a glance under 15 seconds is not an episode', () => {
  const g = (a: number, b: number) => ({ state: 'drifting' as const, start: a * 1000, end: b * 1000, app: '', activity: '' })
  assert.equal(episodes([g(0, 9), g(100, 130), g(135, 150)], 'drifting'), 1)
})
test('nothing scored gives no focus number', () => assert.equal(focusScore([]).value, null))
test('word counts', () => {
  assert.equal(countWords("Don't stop: 3.5 well-known words."), 5)
  assert.equal(countWords('  \n '), 0)
})
test('countable criteria are counted, others are not', () => {
  assert.equal(countCriterion('At least 5 words', 'one two three four five')?.status, 'met')
  assert.equal(countCriterion('At least 500 words', 'too short')?.status, 'unverified')
  assert.equal(countCriterion('500+ words', 'too short')?.status, 'unverified')
  assert.equal(countCriterion('under 3 words', 'one two')?.status, 'met')
  assert.equal(countCriterion('Has a clear thesis', 'x'), null)
  assert.equal(countCriterion('Explains 3 causes in 200 words with sources', 'x'), null)
})
test('invented and trivial quotes are rejected', () => {
  const text = 'The tax  system made\nthis worse for everyone.'
  assert.ok(quoteFound('The tax system made this worse', text))
  assert.ok(!quoteFound('the', text))
  assert.equal(checkResult('c', 'met', 'The king fled to Varennes in 1791', text).status, 'unverified')
  assert.equal(checkResult('c', 'met', 'tax system made this worse', text).status, 'met')
})
test('chunks lose nothing', () => {
  const s = 'Sentence number one. '.repeat(500)
  assert.equal(chunk(s, 1000).join(''), s)
})
test('output score', () => {
  const r = (status: 'met' | 'partial' | 'unverified') => ({ criterion: '', status, quote: '', how: 'model' as const, note: '' })
  assert.equal(outputScore([r('met'), r('partial'), r('unverified')], true).value, 50)
  assert.equal(outputScore([r('met')], false).value, null)
  assert.equal(outputScore([], true).label, 'unverified')
})
test('exclusions match whole words', () => {
  assert.ok(isExcluded(DEFAULT_EXCLUDED, 'Google Chrome', 'Chase Bank - Sign in - Google Chrome (Incognito)'))
  assert.ok(!isExcluded(DEFAULT_EXCLUDED, 'Word', 'Riverbanks and signalling.docx'))
})

test('work after a detour is labelled as work at once, while the alert score fades', () => {
  const e = new ScoreEngine(), s = (vision: 'on_task' | 'off_task'): Signals => ({ vision, mode: 'other', screenUnchanged: false, noProgress: false, headAway: null, facePresent: null, idleSec: 0, unchangedSec: 0, paused: null, offMode: false })
  for (let i = 0; i < 10; i++) e.step(1, s('off_task'))
  assert.ok(e.offTrack.value > 50)
  assert.equal(e.step(1, s('on_task')).state, 'locked_in')
  assert.ok(e.offTrack.value > 50)
  assert.equal(e.step(1, { ...s('on_task'), headAway: true }).state, 'drifting')
})
