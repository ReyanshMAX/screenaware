import { countWords, outputScore } from './paste.ts'
import { episodes, focusScore, LOOKING, switches } from './timeline.ts'
import type { AiMode, Alert, CriterionResult, Step, Summary, Segment } from './types.ts'

export interface SummaryInput {
  sessionId: number; task: string; mode: AiMode; start: number; end: number; plannedMin: number
  criteria: CriterionResult[]; startText?: string; pasted: string | null; uncheckedChars: number
  observed: string[]; alerts: Alert[]; segments: Segment[]; steps?: Step[]; input: Summary['input']
}

const mins = (m: number) => (m < 1 ? `${Math.round(m * 60)}s` : `${Math.round(m)} min`)

export function buildSummary(i: SummaryInput): Summary {
  const focus = focusScore(i.segments)
  const total = i.pasted ? countWords(i.pasted) : 0
  const r: Summary = {
    sessionId: i.sessionId, task: i.task, mode: i.mode, start: i.start, end: i.end, plannedMin: i.plannedMin,
    claimedMin: (i.end - i.start) / 60000, focus, output: outputScore(i.criteria, i.pasted !== null), criteria: i.criteria,
    words: i.pasted !== null ? { total, added: i.startText ? total - countWords(i.startText) : null } : null,
    uncheckedChars: i.uncheckedChars, observed: i.observed, ...(i.steps?.length ? { steps: i.steps } : {}),
    driftEpisodes: episodes(i.segments, 'drifting'), stuckEpisodes: episodes(i.segments, 'stuck'), switches: switches(i.segments),
    alerts: i.alerts, segments: i.segments, input: i.input, notes: [], change: ''
  }
  Object.assign(r, ruleNotes(r))
  return r
}

function longestRun(segs: Segment[]): { min: number } {
  let best = 0, start = 0, end = 0
  for (const s of segs) {
    if (s.state !== 'locked_in' && s.state !== 'stuck') continue
    if (s.start - end > 15000) start = s.start
    end = s.end
    best = Math.max(best, end - start)
  }
  return { min: best / 60000 }
}

/** Where the drifting happened, longest first. Sessions from before 0.3 have no place, so their alerts are used. */
function places(r: Summary): string[] {
  const m = new Map<string, number>()
  for (const s of r.segments) if (s.state === 'drifting' && s.place) m.set(s.place, (m.get(s.place) ?? 0) + s.end - s.start)
  const found = [...m].filter(([, ms]) => ms >= 15000).sort((a, b) => b[1] - a[1]).map(([p]) => p)
  return (found.length ? found : [...new Set(r.alerts.filter((a) => a.kind === 'off_track').map((a) => /\(([^)]+)\)$/.exec(a.text)?.[1]).filter((x): x is string => !!x))]).slice(0, 3)
}

function ruleNotes(r: Summary): Pick<Summary, 'notes' | 'change'> {
  const notes: string[] = []
  const long = longestRun(r.segments).min
  if (long >= 1) notes.push(`Longest focused stretch was ${mins(long)}.`)
  if (r.driftEpisodes) notes.push(`Off track ${r.driftEpisodes === 1 ? 'once' : `${r.driftEpisodes} times`}, ${mins(r.focus.driftingMin)} in all${places(r).length ? `, mostly ${places(r).map((p) => (p === LOOKING.place ? 'looking away from the screen' : p)).join(', ')}` : ''}.`)
  if (r.stuckEpisodes) notes.push(`Stuck ${r.stuckEpisodes === 1 ? 'once' : `${r.stuckEpisodes} times`}, for ${mins(r.focus.stuckMin)}.`)
  if (!notes.length) notes.push(r.focus.value === null ? 'Not enough of this session could be judged to say more.' : 'No drift or stuck episodes were recorded.')
  const open = r.criteria.find((c) => c.status === 'unverified')
  // An app that was mostly used for the task shouldn't be closed; name the side trip instead.
  const top = places(r)[0], at = (st: string[]) => r.segments.filter((s) => s.place === top && st.includes(s.state)).reduce((n, s) => n + s.end - s.start, 0)
  const trip = r.segments.filter((s) => s.place === top && s.state === 'drifting' && s.activity).sort((a, b) => b.end - b.start - (a.end - a.start))[0]?.activity
  const change = r.focus.driftingMin > r.focus.stuckMin && top ? (top === LOOKING.place ? 'Most of your lost time was spent not facing the screen. Keep only what the task needs within reach.' : at(['locked_in', 'stuck']) >= 15000 ? `${top} was part of your work and also where you drifted${trip ? ` ("${trip}")` : ''}. Keep side questions for a break.` : `Close ${top} before you start.`)
    : r.stuckEpisodes ? 'When the screen has not moved for a few minutes, write down the question you are stuck on.'
    : open ? `Start with "${open.criterion}", which nothing in this session showed as done.`
    : 'Keep the same setup and plan the next task the same way.'
  return { notes: notes.slice(0, 3), change }
}
