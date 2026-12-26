import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Facing, LOOK_GRACE } from '../src/shared/facing.ts'
import { ScoreEngine, type Signals } from '../src/shared/scoring.ts'
import { LOOKING, Timeline } from '../src/shared/timeline.ts'

type Look = [present: boolean, yaw: number, pitch: number]
const AHEAD: Look = [true, -5, 19], TURNED: Look = [true, -36, 5], GONE: Look = [false, 0, 0]
/** Plays seconds of webcam readings at two a second. Returns the seconds away, once a second. */
function play(f: Facing, from: number, sec: number, look: Look, idle: (i: number) => number = () => 60, key: (i: number) => number = idle): (number | null)[] {
  const out: (number | null)[] = []
  for (let i = 0; i < sec; i++) {
    for (const half of [0, 500]) f.add({ present: look[0], yaw: look[1], pitch: look[2], t: (from + i) * 1000 + half })
    out.push(f.check((from + i) * 1000 + 600, idle(i), key(i)))
  }
  return out
}
const ready = (paper = false) => { const f = new Facing(paper); play(f, 1000, 12, AHEAD); return f }

test('turning away counts within a few seconds, and turning back stops it', () => {
  const f = ready(), away = play(f, 1012, 12, TURNED)
  assert.ok(away.at(-1)! >= 8, String(away))
  assert.equal(f.view, 'turned')
  assert.equal(play(f, 1024, 4, AHEAD).at(-1), 0)
})
test('turning so far that the face is lost counts too', () => {
  const f = ready(), away = play(f, 1012, 12, GONE)
  assert.ok(away.at(-1)! >= 8, String(away))
  assert.equal(f.view, 'unseen')
})
test('a lost face does not count while the mouse or keyboard is in use', () => {
  assert.ok(play(ready(), 1012, 40, GONE, (i) => i % 4).every((x) => x! < LOOK_GRACE))
})
test('typing while turned is work, and after a while that pose is learned', () => {
  const f = ready()
  assert.ok(play(f, 1012, 25, TURNED, () => 0).every((x) => x! < LOOK_GRACE))
  assert.equal(play(f, 1037, 20, TURNED).at(-1), 0)
})
test('"I was working" accepts the pose, or stops counting a face the camera cannot see', () => {
  for (const look of [TURNED, GONE]) {
    const f = ready(); play(f, 1012, 30, look); f.learn()
    assert.equal(play(f, 1042, 20, look).at(-1), 0)
  }
})
test('no camera, or one that never saw a face, says nothing', () => {
  assert.equal(new Facing().check(5000, 60, 60), null)
  assert.ok(play(new Facing(), 1000, 60, GONE).every((x) => x === null))
})
test('paper mode accepts looking down', () => {
  assert.ok(play(ready(false), 1012, 12, [true, -5, 52]).at(-1)! >= 8)
  assert.equal(play(ready(true), 1012, 12, [true, -5, 52]).at(-1), 0)
})
test('looking away from open work alerts about 15s in', () => {
  const f = ready(), e = new ScoreEngine()
  const s: Signals = { vision: 'on_task', mode: 'producing', screenUnchanged: true, noProgress: true, headAway: null, facePresent: true, idleSec: 0, unchangedSec: 0, paused: null, offMode: false }
  let at = 0, drift = 0
  for (let i = 1; i <= 60 && !at; i++) {
    const sec = play(f, 1011 + i, 1, TURNED, () => i)[0]!
    const r = e.step(1, { ...s, idleSec: i, headAway: sec >= LOOK_GRACE })
    if (r.state === 'drifting') drift ||= i
    if (r.fired) { assert.equal(r.fired.kind, 'off_track'); at = i }
  }
  assert.ok(drift >= 5 && drift <= 9, `drifting at ${drift}`)
  assert.ok(at >= 13 && at <= 18, `alert at ${at}`)
})
test('judging a window never relabels time spent looking away; leaving does', () => {
  const t = new Timeline()
  for (let i = 0; i < 20; i++) t.add({ t: i * 1000, state: 'drifting', vision: 'none', key: LOOKING.key, app: '', place: LOOKING.place, activity: '' })
  t.verdict('Word', 'on_task', 'essay', 0); t.markApp('Word', 'on_task')
  assert.deepEqual(t.segments().map((s) => s.state), ['drifting'])
  t.looked(0, 'away')
  assert.deepEqual(t.segments().map((s) => s.state), ['away'])
})
