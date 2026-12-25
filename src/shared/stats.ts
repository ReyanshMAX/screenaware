import type { Segment, SessionRecord, State } from './types.ts'

/** `other` is breaks and private windows. `unjudged` is time nothing could be said about. */
export interface Split { focused: number; stuck: number; drifting: number; away: number; other: number; unjudged: number }
const none = (): Split => ({ focused: 0, stuck: 0, drifting: 0, away: 0, other: 0, unjudged: 0 })
const KEY: Record<State, keyof Split> = { locked_in: 'focused', stuck: 'stuck', drifting: 'drifting', away: 'away', break: 'other', private: 'other', unscored: 'unjudged' }

/** Minutes the person was working, stuck included. Matches the Focus score. */
export const working = (s: Split): number => s.focused + s.stuck
export const scored = (s: Split): number => working(s) + s.drifting + s.away
export const focusRate = (s: Split): number | null => (scored(s) > 0 ? Math.round((working(s) / scored(s)) * 100) : null)

export function splitOf(segments: Segment[]): Split {
  const out = none()
  for (const s of segments) out[KEY[s.state]] += (s.end - s.start) / 60000
  return out
}

export const dayStart = (t: number): number => new Date(t).setHours(0, 0, 0, 0)
export const addDays = (t: number, n: number): number => { const d = new Date(t); d.setDate(d.getDate() + n); return d.setHours(0, 0, 0, 0) }

export interface Day extends Split { day: number }
export interface Place { place: string; working: number; drifting: number }
export interface Stats {
  total: Split
  sessions: number
  days: Day[]
  /** Index 0 to 23, local time. */
  hours: Split[]
  places: Place[]
  output: { points: number; of: number } | null
  longest: number
}

/** `from` and `to` are day starts, both included. Time is filed under the hour it happened in, even across midnight. */
export function computeStats(records: SessionRecord[], from: number, to: number): Stats {
  const end = addDays(to, 1), total = none(), hours = Array.from({ length: 24 }, none)
  const days: Day[] = []
  for (let d = dayStart(from); d <= to; d = addDays(d, 1)) days.push({ day: d, ...none() })
  const byDay = new Map(days.map((d) => [d.day, d])), places = new Map<string, Place>()
  let sessions = 0, longest = 0, points = 0, of = 0

  for (const r of records) {
    let used = false, runStart = 0, runEnd = -Infinity
    for (const s of r.segments) {
      const a0 = Math.max(s.start, from), b0 = Math.min(s.end, end)
      if (b0 <= a0) continue
      used = true
      const k = KEY[s.state]
      for (let a = a0; a < b0;) {
        const next = new Date(a).setMinutes(60, 0, 0), b = Math.min(b0, next), m = (b - a) / 60000
        total[k] += m
        hours[new Date(a).getHours()]![k] += m
        const day = byDay.get(dayStart(a))
        if (day) day[k] += m
        a = b
      }
      const name = s.place || s.app
      if (name && (k === 'focused' || k === 'stuck' || k === 'drifting')) {
        const p = places.get(name) ?? { place: name, working: 0, drifting: 0 }
        p[k === 'drifting' ? 'drifting' : 'working'] += (b0 - a0) / 60000
        places.set(name, p)
      }
      if (k === 'focused' || k === 'stuck') {
        if (a0 - runEnd > 15000) runStart = a0
        runEnd = b0
        longest = Math.max(longest, (runEnd - runStart) / 60000)
      }
    }
    if (used) { sessions++; if (r.output) { points += r.output.points; of += r.output.of } }
  }
  return { total, sessions, days, hours, places: [...places.values()].sort((a, b) => b.working + b.drifting - a.working - a.drifting), output: of ? { points, of } : null, longest }
}
