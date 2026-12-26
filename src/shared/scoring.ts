import type { AlertKind, Cause, State, Vision } from './types.ts'

export const FIRE = 100
export const REFRACTORY = 120
export const TAU = { off_track: 120, stuck: 300 }
export const DRIVE = { visionOff: 1.6, headAway: 4.4, idle: 0.5, producing: 0.6, consuming: 0.4 }
export const VISION_HOLD = 180
export const IDLE_DRIVE_AFTER = 30

/** Leaky integrate-and-fire. A steady drive settles at drive * tau. */
export class Lif {
  value = 0
  refractory = 0
  private tau: number
  constructor(tau: number) { this.tau = tau }

  step(dt: number, drive: number): boolean {
    if (this.refractory > 0) { this.refractory = Math.max(0, this.refractory - dt); return false }
    this.value = Math.max(0, this.value + dt * (drive - this.value / this.tau))
    if (this.value < FIRE) return false
    this.value = 0
    this.refractory = REFRACTORY
    return true
  }
  halve(): void { this.value /= 2 }
  reset(): void { this.value = 0 }
}

export interface Signals {
  vision: Vision
  mode: 'producing' | 'consuming' | 'other'
  /** No visible movement on screen since the last reading. */
  screenUnchanged: boolean
  /** Nothing has moved the task forward recently, so Stuck may build. */
  noProgress: boolean
  /** Not facing the screen for longer than a glance. Null without a webcam. */
  headAway: boolean | null
  facePresent: boolean | null
  idleSec: number
  unchangedSec: number
  paused: 'break' | 'private' | null
  offMode: boolean
}

export interface StepResult { state: State; fired: { kind: AlertKind; causes: Cause[] } | null }

export class ScoreEngine {
  offTrack = new Lif(TAU.off_track)
  stuck = new Lif(TAU.stuck)

  /** Call once per new verdict, not every second. */
  onTaskEvidence(): void { this.offTrack.halve() }
  progress(): void { this.stuck.halve(); this.stillSinceAlert = false }
  /** Nothing has moved since the last stuck alert. Once something does, that spell is over. */
  private stillSinceAlert = false
  /** Off-task seconds that passed while the model was still answering. Can raise the score, never fire it. */
  creditOffTask(sec: number): void {
    if (this.offTrack.refractory > 0) return
    this.offTrack.value = Math.min(FIRE - 1, this.offTrack.value + DRIVE.visionOff * sec)
  }

  step(dt: number, s: Signals): StepResult {
    const away = isAway(s)
    const quiet = s.paused !== null || away
    const off: Cause[] = [], stuck: Cause[] = []
    let offDrive = 0, stuckDrive = 0

    if (!quiet) {
      if (s.vision === 'off_task') { offDrive += DRIVE.visionOff; off.push({ signal: s.offMode ? 'App you marked off task' : 'Screen looks off task', value: `+${DRIVE.visionOff}/s` }) }
      // Whichever is stronger, not both: a page that is off task doesn't get worse by looking up from it.
      if (s.headAway) { offDrive = Math.max(offDrive, DRIVE.headAway); off.push({ signal: 'Not facing the screen', value: `+${DRIVE.headAway}/s` }) }
      if (s.idleSec >= IDLE_DRIVE_AFTER && s.screenUnchanged) { offDrive += DRIVE.idle; off.push({ signal: `No input for ${Math.round(s.idleSec)}s, screen unchanged`, value: `+${DRIVE.idle}/s` }) }
      if (s.vision === 'on_task' && s.noProgress && !s.headAway) {
        stuckDrive = s.mode === 'producing' && !s.offMode ? DRIVE.producing : DRIVE.consuming
        stuck.push({ signal: `On task, nothing moving for ${Math.round(s.unchangedSec)}s`, value: `+${stuckDrive}/s` })
      }
    }
    const offFired = this.offTrack.step(dt, offDrive)
    const stuckFired = this.stuck.step(dt, stuckDrive)
    if (stuckFired) this.stillSinceAlert = true
    const fired = offFired ? { kind: 'off_track' as const, causes: off } : stuckFired ? { kind: 'stuck' as const, causes: stuck } : null
    return { state: this.state(s, away), fired }
  }

  private state(s: Signals, away: boolean): State {
    if (s.paused) return s.paused
    if (away) return 'away'
    if (s.headAway) return 'drifting'
    const stuck = this.stuck.value >= FIRE / 2 || (this.stuck.refractory > 0 && this.stillSinceAlert && s.vision === 'on_task' && s.noProgress)
    // Sitting still on your own task also feeds the off-track score. That is stuck, not distracted.
    if (s.vision === 'on_task' && (stuck || (s.noProgress && this.offTrack.value >= FIRE / 2))) return 'stuck'
    // A high score left over from a detour must not label the work you came back to.
    if (s.vision === 'on_task') return 'locked_in'
    if (this.offTrack.value >= FIRE / 2 || (this.offTrack.refractory > 0 && s.vision === 'off_task')) return 'drifting'
    if (stuck) return 'stuck'
    return s.vision === 'off_task' ? 'drifting' : 'unscored'
  }
}

export const isAway = (s: Pick<Signals, 'facePresent' | 'idleSec' | 'screenUnchanged'>): boolean =>
  s.facePresent === null ? s.idleSec >= 300 && s.screenUnchanged : !s.facePresent && s.idleSec >= 120
