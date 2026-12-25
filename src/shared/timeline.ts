import type { FocusScore, Segment, State, Vision } from './types.ts'

interface Sec { t: number; state: State; vision: Vision; key: string; app: string; place: string; activity: string }

/** One entry per scored second, so late verdicts can label the seconds they describe. */
export class Timeline {
  secs: Sec[] = []

  add(s: Sec): void {
    this.secs.push(s)
    // The run-up to a drift was the same off-task spell, so it belongs to the episode.
    if (s.state === 'drifting') this.back((x) => x.state === 'unscored' && x.vision === 'off_task', (x) => { x.state = 'drifting' })
  }

  /**
   * A frame takes a while to classify. Labels the unjudged seconds on that same window since
   * `since` and returns how many there were.
   */
  verdict(key: string, vision: Vision, activity: string, since: number): number {
    let n = 0
    for (let i = this.secs.length - 1; i >= 0 && this.secs[i]!.t >= since; i--) {
      const x = this.secs[i]!
      if (x.key !== key || x.vision !== 'none') continue
      x.vision = vision
      x.activity = activity
      if (vision === 'on_task' && x.state === 'unscored') x.state = 'locked_in'
      n++
    }
    return n
  }

  private back(match: (s: Sec) => boolean, apply: (s: Sec) => void): void {
    let i = this.secs.length - 1
    while (i >= 0 && !match(this.secs[i]!)) { if (this.secs.length - i > 2) return; i-- }
    for (; i >= 0 && match(this.secs[i]!); i--) apply(this.secs[i]!)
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

/** Runs of a state, ignoring interruptions shorter than 15 seconds. */
export function episodes(segments: Segment[], state: State): number {
  let n = 0, lastEnd = -Infinity
  for (const s of segments) if (s.state === state) { if (s.start - lastEnd > 15000) n++; lastEnd = s.end }
  return n
}

export function switches(segments: Segment[]): number {
  let n = 0, app = ''
  for (const s of segments) { if (!s.app || s.state === 'private') continue; if (app && s.app !== app) n++; app = s.app }
  return n
}
