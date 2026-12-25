import { countWords, outputScore } from './paste.ts'
import { episodes, focusScore, switches } from './timeline.ts'
import type { AiMode, Alert, CriterionResult, Receipt, Segment } from './types.ts'

export interface ReceiptInput {
  sessionId: number; task: string; mode: AiMode; start: number; end: number; plannedMin: number
  criteria: CriterionResult[]; startText?: string; pasted: string | null; uncheckedChars: number
  observed: string[]; alerts: Alert[]; segments: Segment[]; input: Receipt['input']
}

const mins = (m: number) => (m < 1 ? `${Math.round(m * 60)}s` : `${Math.round(m)} min`)

export function buildReceipt(i: ReceiptInput): Receipt {
  const focus = focusScore(i.segments)
  const total = i.pasted ? countWords(i.pasted) : 0
  const r: Receipt = {
    sessionId: i.sessionId, task: i.task, mode: i.mode, start: i.start, end: i.end, plannedMin: i.plannedMin,
    claimedMin: (i.end - i.start) / 60000, focus, output: outputScore(i.criteria, i.pasted !== null), criteria: i.criteria,
    words: i.pasted !== null ? { total, added: i.startText ? total - countWords(i.startText) : null } : null,
    uncheckedChars: i.uncheckedChars, observed: i.observed,
    driftEpisodes: episodes(i.segments, 'drifting'), stuckEpisodes: episodes(i.segments, 'stuck'), switches: switches(i.segments),
    alerts: i.alerts, segments: i.segments, input: i.input, notes: [], change: '', notesBy: 'rules'
  }
  Object.assign(r, ruleNotes(r))
  return r
}

/** What the summary model may use. Numbers are already rounded the way the receipt shows them. */
export function facts(r: Receipt): string {
  const longest = longestRun(r.segments)
  return [
    `Task: ${r.task}`,
    `Planned ${Math.round(r.plannedMin)} min, session lasted ${mins(r.claimedMin)}`,
    `Locked in ${mins(r.focus.lockedMin)}, stuck ${mins(r.focus.stuckMin)}, drifting ${mins(r.focus.driftingMin)}, away ${mins(r.focus.awayMin)}, not scored ${mins(r.focus.notScoredMin)}`,
    `Longest focused stretch: ${mins(longest.min)}`,
    `Off-track episodes: ${r.driftEpisodes}${places(r).length ? ` (${places(r).join('; ')})` : ''}`,
    `Stuck episodes: ${r.stuckEpisodes}`,
    `App switches: ${r.switches}`,
    ...r.criteria.map((c) => `Criterion "${c.criterion}": ${c.status}`),
    ...(r.words ? [`Words in the pasted work: ${r.words.total}`] : ['No work was pasted'])
  ].join('\n')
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

const places = (r: Receipt): string[] => [...new Set(r.alerts.filter((a) => a.kind === 'off_track').map((a) => /\(([^)]+)\)$/.exec(a.text)?.[1]).filter((x): x is string => !!x))].slice(0, 3)

function ruleNotes(r: Receipt): Pick<Receipt, 'notes' | 'change'> {
  const notes: string[] = []
  const long = longestRun(r.segments).min
  if (long >= 1) notes.push(`Longest focused stretch was ${mins(long)}.`)
  if (r.driftEpisodes) notes.push(`Off track ${r.driftEpisodes === 1 ? 'once' : `${r.driftEpisodes} times`}, ${mins(r.focus.driftingMin)} in all${places(r).length ? `, mostly ${places(r).join(', ')}` : ''}.`)
  if (r.stuckEpisodes) notes.push(`Stuck ${r.stuckEpisodes === 1 ? 'once' : `${r.stuckEpisodes} times`}, for ${mins(r.focus.stuckMin)}.`)
  if (!notes.length) notes.push(r.focus.value === null ? 'Not enough of this session could be judged to say more.' : 'No drift or stuck episodes were recorded.')
  const open = r.criteria.find((c) => c.status === 'unverified')
  const change = r.focus.driftingMin > r.focus.stuckMin && places(r).length ? `Close ${places(r)[0]} before you start.`
    : r.stuckEpisodes ? 'When the screen has not moved for a few minutes, write down the question you are stuck on.'
    : open ? `Start with "${open.criterion}", which nothing in this session showed as done.`
    : 'Keep the same setup and plan the next task the same way.'
  return { notes: notes.slice(0, 3), change }
}
