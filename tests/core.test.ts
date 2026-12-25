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
  near(fireAt({ vision: 'off_task' }), 88)
  near(fireAt({ vision: 'off_task', headAway: true, facePresent: true }), 61)
  near(fireAt({ vision: 'on_task', noProgress: true }), 243)
  near(fireAt({ vision: 'on_task', noProgress: true, mode: 'consuming' }), 538)
  near(fireAt({ headAway: true, facePresent: true, idleSec: 60, screenUnchanged: true }), 215)
})
test('weak signals never fire alone', () => {
  assert.equal(fireAt({ headAway: true, facePresent: true }), null)
  assert.equal(fireAt({ idleSec: 60, screenUnchanged: true }), null)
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
test('late verdicts label the wait, and drift claims its run-up', () => {
  const t = new Timeline()
  for (let i = 0; i < 30; i++) t.add({ t: i * 1000, state: 'unscored', vision: 'none', key: 'a', app: 'Word', place: 'Word', activity: '' })
  t.verdict('a', 'on_task', 'writing', 0)
  assert.equal(focusScore(t.segments()).lockedMin, 0.5)
  for (let i = 30; i < 60; i++) t.add({ t: i * 1000, state: 'unscored', vision: 'off_task', key: 'b', app: 'Chrome', place: 'Chrome', activity: 'video' })
  t.add({ t: 60000, state: 'drifting', vision: 'off_task', key: 'b', app: 'Chrome', place: 'Chrome', activity: 'video' })
  const s = t.segments()
  assert.equal(s.length, 2)
  assert.equal(focusScore(s).value, 49)
  assert.equal(episodes(s, 'drifting'), 1)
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
