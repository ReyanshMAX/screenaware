import { buildSummary } from '../src/shared/summary.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, computeStats, dayStart, focusRate, working } from '../src/shared/stats.ts'
import type { Segment, SessionRecord, State } from '../src/shared/types.ts'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const seg = (state: State, a: number, b: number, place = 'Word'): Segment => ({ state, start: a, end: b, app: 'x', place, activity: '' })
const rec = (segments: Segment[], output: SessionRecord['output'] = null): SessionRecord => ({ id: 1, task: 't', mode: 'off', plannedMin: 1, start: segments[0]!.start, end: segments.at(-1)!.end, segments, output })

test('time lands on the right day and hour, across midnight', () => {
  const s = computeStats([rec([seg('locked_in', at(24, 23, 30), at(25, 0, 45))])], at(24, 0), at(25, 0))
  assert.deepEqual(s.days.map((d) => d.focused), [30, 45])
  assert.equal(s.hours[23]!.focused, 30)
  assert.equal(s.hours[0]!.focused, 45)
  assert.equal(s.longest, 75)
  assert.equal(s.sessions, 1)
})
test('focus rate matches the session score: stuck counts, breaks do not', () => {
  const s = computeStats([rec([seg('locked_in', at(24, 9), at(24, 9, 30)), seg('stuck', at(24, 9, 30), at(24, 9, 40)), seg('drifting', at(24, 9, 40), at(24, 9, 50), 'YouTube'), seg('break', at(24, 9, 50), at(24, 10, 50))])], at(24, 0), at(24, 0))
  assert.equal(working(s.total), 40)
  assert.equal(focusRate(s.total), 80)
  assert.deepEqual(s.places, [{ place: 'Word', working: 40, drifting: 0 }, { place: 'YouTube', working: 0, drifting: 10 }])
})
test('sessions outside the range are left out, and empty is empty', () => {
  const s = computeStats([rec([seg('locked_in', at(1, 9), at(1, 10))], { points: 1, of: 2 })], at(20, 0), at(26, 0))
  assert.equal(s.sessions, 0)
  assert.equal(s.output, null)
  assert.equal(focusRate(s.total), null)
  assert.equal(s.days.length, 7)
})
test('criteria points add up', () => {
  const x = [seg('locked_in', at(24, 9), at(24, 10))]
  assert.deepEqual(computeStats([rec(x, { points: 1.5, of: 3 }), rec(x, { points: 1, of: 1 }), rec(x)], at(24, 0), at(24, 0)).output, { points: 2.5, of: 4 })
})
test('days step by calendar, not by 24 hours', () => {
  const spring = new Date(2026, 2, 8).getTime()
  assert.equal(new Date(addDays(spring, 1)).getHours(), 0)
  assert.equal(computeStats([], dayStart(new Date(2026, 2, 1).getTime()), dayStart(new Date(2026, 2, 31).getTime())).days.length, 31)
})

test('an app used for the task is not one to close', () => {
  const seg = (state: 'locked_in' | 'drifting', from: number, to: number, place: string, activity: string) => ({ state, start: from * 1000, end: to * 1000, app: 'Chrome', place, activity })
  const make = (segments: ReturnType<typeof seg>[]) => buildSummary({ sessionId: 1, task: 't', mode: 'local', start: 0, end: 200000, plannedMin: 5, criteria: [], pasted: null, uncheckedChars: 0, observed: [], alerts: [], segments, input: null }).change
  assert.match(make([seg('locked_in', 0, 60, 'ChatGPT', 'thesis feedback'), seg('drifting', 60, 120, 'ChatGPT', 'cheap sneakers')]), /^ChatGPT was part of your work.*cheap sneakers/)
  assert.equal(make([seg('locked_in', 0, 60, 'Word', 'essay'), seg('drifting', 60, 120, 'YouTube', 'music')]), 'Close YouTube before you start.')
})
