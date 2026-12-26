import type { FacingView } from './facing.ts'
import type { Classification } from './prompt.ts'

export type AiMode = 'local' | 'byok' | 'off'
export type State = 'locked_in' | 'drifting' | 'stuck' | 'away' | 'break' | 'private' | 'unscored'
export type Vision = 'on_task' | 'off_task' | 'unclear' | 'none'
export type AlertKind = 'off_track' | 'stuck'

export interface Contract {
  task: string
  criteria: string[]
  plannedMin: number
  mode: AiMode
  startText?: string
  webcam: boolean
  paper: boolean
  /** Off mode only: app name to on-task or off-task. */
  marks: Record<string, 'on_task' | 'off_task'>
}

export interface Cause { signal: string; value: string }

export interface Alert {
  id: number
  kind: AlertKind
  t: number
  text: string
  causes: Cause[]
  /** Position in a run of alerts the user did not act on, from 1. */
  streak: number
  response?: AlertAction | 'returned'
  /** Fired because the person was not facing the screen, whatever was on it. */
  head?: boolean
}

export type AlertAction = 'back' | 'break' | 'switch' | 'snooze' | 'part_of_task'

export interface Segment {
  state: State; start: number; end: number; app: string; activity: string
  /** The site or app, such as "YouTube". Missing in sessions recorded before 0.3. */
  place?: string
}

/** One entry in the log of what got done, about a minute apart. Word counts are measured; the wording is the model's. */
export interface Step { t: number; text: string; place: string; wrote: number; read: number }

export interface Observation {
  t: number
  app: string
  title: string
  latencyMs: number
  result: Classification | null
  note?: string
}

export interface LiveStatus {
  running: boolean
  state: State
  task: string
  criteria: string[]
  plannedMin: number
  startedAt: number
  elapsedSec: number
  activity: string
  app: string
  title: string
  offTrack: number
  stuck: number
  alert: Alert | null
  capturing: boolean
  classifying: boolean
  paused: 'break' | null
  quietUntil: number
  mode: AiMode
  aiError: string | null
  approval: 'not_needed' | 'waiting_for_window' | 'waiting_for_user' | 'approved'
  marks: Record<string, 'on_task' | 'off_task'>
  appsSeen: string[]
  /** The private-window check failed, so only titles are used. */
  titlesOnly: boolean
  webcam: 'off' | 'starting' | 'on' | 'failed'
  /** What the webcam makes of you right now. Null without one. */
  facing: FacingView | null
  segments: Segment[]
  /** The part of the task being worked on, from the slow check. */
  workingOn: string
  steps: Step[]
}

export type CriterionStatus = 'met' | 'partial' | 'unverified'
export interface CriterionResult {
  criterion: string
  status: CriterionStatus
  quote: string
  how: 'model' | 'counted' | 'self-reported' | 'none'
  note: string
}

export interface FocusScore {
  value: number | null
  lockedMin: number
  stuckMin: number
  driftingMin: number
  awayMin: number
  scoredMin: number
  notScoredMin: number
}

export interface OutputScore { value: number | null; points: number; of: number; label: string }

export interface Summary {
  sessionId: number
  task: string
  mode: AiMode
  start: number
  end: number
  plannedMin: number
  claimedMin: number
  focus: FocusScore
  output: OutputScore
  criteria: CriterionResult[]
  words: { total: number; added: number | null } | null
  uncheckedChars: number
  observed: string[]
  /** Missing in sessions from before 0.4. */
  steps?: Step[]
  driftEpisodes: number
  stuckEpisodes: number
  switches: number
  alerts: Alert[]
  segments: Segment[]
  notes: string[]
  change: string
  input: { keys: number; clicks: number; scrolls: number } | null
}

export interface SessionRecord {
  id: number; task: string; mode: AiMode; plannedMin: number; start: number; end: number
  segments: Segment[]
  /** Criteria points, or null when nothing was checked. */
  output: { points: number; of: number } | null
}

export interface Settings {
  excluded: string[]
  model: string
  /** For the slow check. Empty means the same model. */
  trackModel: string
  ollamaUrl: string
  byokUrl: string
  byokModel: string
  hudInRecordings: boolean
}
