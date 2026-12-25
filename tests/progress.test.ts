import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gist, overlap, Seen, wrote } from '../src/shared/progress.ts'
import { digest, parseLines, readable, type Line } from '../src/shared/screen-text.ts'
import { PAGE, Timeline } from '../src/shared/timeline.ts'

const page = (...t: string[]): Line[] => t.map((text, i) => ({ x: 0, y: i * 20, h: 16, text }))

test('only text never seen before counts as new', () => {
  const s = new Seen()
  assert.equal(s.add(page('The crown was deeply in debt by 1788', 'and could not raise new taxes')).words, 0, 'the first screen is the starting point')
  assert.equal(s.add(page('and could not raise new taxes', 'The crown was deeply in debt by 1788')).words, 0, 'scrolling and reordering')
  const r = s.add(page('The crown was deeply in debt by 1788', 'and could not raise new taxes', 'Bread prices doubled in the spring of 1789'))
  assert.equal(r.words, 8)
  assert.equal(r.text, 'Bread prices doubled in the spring of 1789')
  assert.equal(s.add(page('Bread prices doubled in the spring', 'of 1789')).words, 0, 'rewrapped')
})

test('new words count as written only with keys to match', () => {
  assert.equal(wrote(50, 300), true)
  assert.equal(wrote(50, 12), false, 'scrolling with a few arrow keys')
  assert.equal(wrote(0, 300), false)
})

test('content match survives small edits but not a new subject', () => {
  const a = 'chain rule for derivatives of composite functions with practice problems'
  assert.ok(overlap(a + ' and answers', a) > 0.8)
  assert.ok(overlap('cheap sneakers under one hundred dollars', a) < 0.2)
  assert.equal(gist('Aptos (Body)\nBIU\nFood prices turned a political crisis into a popular one'), 'Food prices turned a political crisis into a popular one')
  assert.equal(gist('14.21\n15.55\n1.421'), '14.21\n15.55\n1.421', 'a table has no sentences')
  assert.equal(gist('short\na much longer line of text here', 34), 'a much longer line of text here')
})

test('digest prefers content over toolbars and keeps reading order', () => {
  const lines = parseLines('10,5,14\tFile\n10,90,16\tThe second long line of the document\n10,60,16\tThe first long line of the document\n10,99,14\t12')
  assert.equal(digest(lines, 75), 'The first long line of the document\nThe second long line of the document')
  assert.equal(readable(page('Play', '2048', 'New Game')), false)
})

test('a guess is corrected when the content is judged, and off-task seconds are not counted twice', () => {
  const t = new Timeline(), k = (n: string) => `chat${PAGE}${n}`
  const add = (from: number, to: number, key: string, vision: 'on_task' | 'none', guess = false) => { for (let i = from; i < to; i++) t.add({ t: i * 1000, state: vision === 'none' ? 'unscored' : 'locked_in', vision, key, app: 'Chrome', place: 'ChatGPT', activity: 'essay chat', ...(guess ? { guess } : {}) }) }
  add(0, 3, k('?'), 'none')
  t.rename(k('?'), k('1'))
  assert.equal(t.verdict(k('1'), 'on_task', 'essay chat', 0), 3)
  add(3, 8, k('2'), 'on_task', true)
  assert.equal(t.verdict(k('2'), 'off_task', 'sneakers', 3000), 5)
  assert.deepEqual(t.segments().map((s) => [s.state, s.activity, (s.end - s.start) / 1000]), [['locked_in', 'essay chat', 3], ['drifting', 'sneakers', 5]])
  t.correct('chat')
  assert.ok(t.secs.every((s) => s.state === 'locked_in'), '"Part of my task" covers the whole window')
})
