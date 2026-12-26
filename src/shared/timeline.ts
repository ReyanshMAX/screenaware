import type { FocusScore, Segment, State, Vision } from './types.ts'

interface Sec { t: number; state: State; vision: Vision; key: string; app: string; place: string; activity: string; /** Carried over from the last look at this window until this content is judged. */ guess?: boolean }

/** Separates a window from the content seen in it, so one tab can hold both work and a detour. */
export const PAGE = '\u0001'

/** Time spent not facing the screen belongs to no window, so judging or marking one never touches it. */
export const LOOKING = { key: '\u0002looking', place: 'Away from the screen' }

/** One entry per scored second, so late verdicts can label the seconds they describe. */
export class Timeline {
  secs: Sec[] = []

  add(s: Sec): void { this.secs.push(s) }

  /**
   * Fills in every second spent on this window before anyone could judge it, however long ago.
   * Returns how many of them fall after `since`, the wait for this answer.
   */
  verdict(key: string, vision: Vision, activity: string, since: number): number {
    return this.fill((x) => x.key === key && (x.vision === 'none' || x.vision === 'unclear' || !!x.guess), vision, activity, since)
  }

  /** The same for a whole app, when the user marks it. */
  markApp(app: string, vision: Vision): void { this.fill((x) => x.app === app && (x.vision === 'none' || x.vision === 'unclear'), vision, '', 0) }

  /** The content of a window is known a moment after it comes to the front. */
  rename(from: string, to: string): void { for (const x of this.secs) if (x.key === from) x.key = to }

  /** The user says this window was part of the task all along, so its drifting becomes focus. */
  correct(key: string): void {
    for (const x of this.secs) if ((x.key === key || x.key.startsWith(key + PAGE)) && (x.state === 'drifting' || x.state === 'unscored')) { x.vision = 'on_task'; x.state = 'locked_in' }
  }

  /** Looking away turned out to be fine, or turned out to be leaving. */
  looked(since: number, state: 'locked_in' | 'away'): void { for (const x of this.secs) if (x.key === LOOKING.key && x.t >= since && x.state === 'drifting') x.state = state }

  private fill(match: (s: Sec) => boolean, vision: Vision, activity: string, since: number): number {
    let n = 0
    for (const x of this.secs) {
      if (!match(x)) continue
      // Seconds already guessed as off task were counted when they happened.
      if (x.t >= since && (x.vision === 'none' || (x.guess && x.vision !== 'off_task'))) n++
      const wrong = x.guess && x.vision !== vision && (x.state === 'locked_in' || x.state === 'stuck' || x.state === 'drifting')
      if (x.guess) x.activity = activity
      delete x.guess
      x.vision = vision
      x.activity ||= activity
      if (x.state === 'unscored' || wrong) x.state = vision === 'on_task' ? 'locked_in' : vision === 'off_task' ? 'drifting' : 'unscored'
    }
    return n
  }

  segments(): Segment[] {
    const out: Segment[] = []
    for (const s of this.secs) {
      const last = out.at(-1)
      if (last && last.state === s.state && last.app === s.app && last.place === s.place && last.activity === s.activity && s.t - last.end <= 5000) last.end = s.t + 1000
      else out.push({ state: s.state, start: s.t, end: s.t + 1000, app: s.app, place: s.place, activity: s.activity })
    }
    return out
  }
}

const min = (ms: number) => ms / 60000

export function focusScore(segments: Segment[]): FocusScore {
  const sum = (...st: State[]) => min(segments.filter((s) => st.includes(s.state)).reduce((a, s) => a + s.end - s.start, 0))
  const locked = sum('locked_in'), stuck = sum('stuck'), drift = sum('drifting'), away = sum('away')
  const scored = locked + stuck + drift + away
  return {
    value: scored > 0 ? Math.round(((locked + stuck) / scored) * 100) : null,
    lockedMin: locked, stuckMin: stuck, driftingMin: drift, awayMin: away, scoredMin: scored,
    notScoredMin: sum('break', 'private', 'unscored')
  }
}

/** Runs of a state. Interruptions under 15 seconds don't split a run, and runs under 15 seconds are glances, not episodes. */
export function episodes(segments: Segment[], state: State): number {
  let n = 0, lastEnd = -Infinity, length = 0
  for (const s of segments) {
    if (s.state !== state) continue
    if (s.start - lastEnd > 15000) length = 0
    const before = length
    length += s.end - s.start
    if (before < 15000 && length >= 15000) n++
    lastEnd = s.end
  }
  return n
}

export function switches(segments: Segment[]): number {
  let n = 0, app = ''
  for (const s of segments) { if (!s.app || s.state === 'private') continue; if (app && s.app !== app) n++; app = s.app }
  return n
}
