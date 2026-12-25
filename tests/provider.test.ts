import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHUNK, MAX_CHUNKS, openAiTransport, parseClassification, Provider } from '../src/main/provider.ts'
import { assertLoopback } from '../src/main/ollama.ts'
import { placeName, windowKey } from '../src/shared/labels.ts'
import { buildSummary } from '../src/shared/summary.ts'

const good = { evidence: 'x', activity: 'writing', mode: 'producing', state: 'on_task', progress_delta: 'none', confidence: 0.9 }
const frame = { task: 't', criteria: [], app: 'a', title: 'b', elapsedMin: 0, changed: false }

test('invalid JSON is retried once, then fails rather than guessing', async () => {
  let n = 0
  const flaky = new Provider(async () => (n++ ? JSON.stringify(good) : '{"evid'))
  assert.equal((await flaky.classifyFrame(frame, Buffer.alloc(0))).state, 'on_task')
  n = 0
  const bad = new Provider(async () => { n++; return 'nope' })
  await assert.rejects(bad.classifyFrame(frame, Buffer.alloc(0)))
  assert.equal(n, 2)
})
test('a timeout restarts the runner before the retry', async () => {
  let n = 0, restarts = 0
  const p = new Provider(async () => { if (!n++) throw new DOMException('slow', 'TimeoutError'); return JSON.stringify(good) }, async () => { restarts++ })
  assert.equal((await p.classifyFrame(frame, Buffer.alloc(0))).state, 'on_task')
  assert.equal(restarts, 1)
})
test('out-of-schema classifications are rejected', () => {
  assert.equal(parseClassification(JSON.stringify({ ...good, state: 'ON' })), null)
  assert.equal(parseClassification(JSON.stringify({ ...good, confidence: 'high' })), null)
})
test('a model that invents a quote gets unverified', async () => {
  const p = new Provider(async () => JSON.stringify({ quote: 'A passage that is nowhere in the work at all', status: 'met' }))
  const r = await p.verifyEvidence('t', ['Has a counterargument', 'At least 3 words'], 'One two three four.')
  assert.deepEqual(r.results.map((x) => x.status), ['unverified', 'met'])
  assert.deepEqual(r.results.map((x) => x.how), ['model', 'counted'])
})
test('a real quote that does not prove the claim is lowered, never raised', async () => {
  const run = (proof: string, status = 'met') => new Provider(async (a) => JSON.stringify(a.prompt.startsWith('CLAIM') ? { says: 'x', proof } : { quote: 'BUG: breaks on quoted commas', status }))
    .verifyEvidence('t', ['Handles quoted commas'], '# BUG: breaks on quoted commas').then((r) => r.results[0]!.status)
  assert.equal(await run('no'), 'unverified')
  assert.equal(await run('partly'), 'partial')
  assert.equal(await run('yes', 'partial'), 'partial')
})
test('text past the limit or in a failed part is reported as unchecked', async () => {
  const text = 'word '.repeat((CHUNK * (MAX_CHUNKS + 1)) / 5)
  const none = new Provider(async () => JSON.stringify({ quote: '', status: 'unverified' }))
  assert.ok((await none.verifyEvidence('t', ['Has a thesis'], text)).uncheckedChars > 0)
  const down = new Provider(async () => { throw new Error('offline') })
  const r = await down.verifyEvidence('t', ['Has a thesis'], 'short text here')
  assert.equal(r.results[0]!.status, 'unverified')
  assert.equal(r.uncheckedChars, 15)
})
test('local mode is loopback only', () => {
  assert.equal(assertLoopback('http://127.0.0.1:11434/'), 'http://127.0.0.1:11434')
  for (const u of ['http://192.168.1.5:11434', 'https://ollama.com', 'http://127.0.0.1.evil.com:11434', 'http://localhost@evil.com']) assert.throws(() => assertLoopback(u))
})
test('BYOK refuses plain http to a remote host', () => assert.throws(() => openAiTransport('http://example.com/v1', 'm', 'k')))
test('window labels', () => {
  assert.equal(placeName('Google Chrome', 'Rick Astley - Never Gonna Give You Up - YouTube - Google Chrome'), 'YouTube')
  assert.equal(placeName('Google Chrome', 'Hacker News - Google Chrome'), 'Hacker News')
  assert.equal(placeName('Google Chrome', 'x - YouTube - Google Chrome (Incognito)'), 'YouTube')
  assert.equal(placeName('Visual Studio Code', 'a.py - Visual Studio Code'), 'Visual Studio Code')
  assert.equal(windowKey('c', '(3) Inbox'), windowKey('c', '(12) Inbox'))
  assert.equal(windowKey('c', '● a.py'), windowKey('c', 'a.py'))
})
test('skipping the paste gives no Output number', () => {
  const r = buildSummary({ sessionId: 1, task: 't', mode: 'local', start: 0, end: 60000, plannedMin: 5, criteria: [{ criterion: 'c', status: 'unverified', quote: '', how: 'none', note: '' }], pasted: null, uncheckedChars: 0, observed: [], alerts: [], segments: [{ state: 'locked_in', start: 0, end: 60000, app: 'a', activity: '' }], input: null })
  assert.equal(r.output.value, null)
  assert.equal(r.output.label, 'unverified')
  assert.equal(r.focus.value, 100)
})
test('advice names where the drifting happened, even with no alert', () => {
  const seg = (state: 'locked_in' | 'drifting', a: number, b: number, place: string) => ({ state, start: a * 1000, end: b * 1000, app: 'Chrome', place, activity: '' })
  const r = buildSummary({ sessionId: 1, task: 't', mode: 'local', start: 0, end: 100000, plannedMin: 5, criteria: [], pasted: null, uncheckedChars: 0, observed: [], alerts: [], segments: [seg('locked_in', 0, 45, 'Word'), seg('drifting', 45, 92, 'YouTube'), seg('drifting', 92, 100, 'Reddit')], input: null })
  assert.equal(r.change, 'Close YouTube before you start.')
})
