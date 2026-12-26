/** Is the person facing the screen? Works on numbers from the webcam window; no picture gets this far. */
export interface Face { present: boolean; yaw: number; pitch: number; t: number }
export type FacingView = 'learning' | 'facing' | 'turned' | 'unseen'
interface Pose { yaw: number; pitch: number }

/** Fixed before the trials of kill test 3 ran. */
export const YAW_LIMIT = 20
export const PITCH_LIMIT = 15
/** A glance shorter than this is ignored. */
export const LOOK_GRACE = 5
/** Typing this long while turned means the turn is part of the work, such as a second monitor. */
export const LEARN_AFTER = 20

export const headAway = (s: Pose, c: Pose): boolean => Math.abs(s.yaw - c.yaw) > YAW_LIMIT || Math.abs(s.pitch - c.pitch) > PITCH_LIMIT
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0

export class Facing {
  view: FacingView = 'learning'
  /** When the person last stopped facing the screen, 0 while they are facing it. */
  since = 0
  private poses: Pose[] = []
  private cal: Pose[] = []
  private recent: Face[] = []
  private typedTurned = 0
  private blind = false
  private paper: boolean
  constructor(paper = false) { this.paper = paper }

  /** One reading, about twice a second. The first 20 with a face set "straight ahead". */
  add(f: Face): void {
    this.recent.push(f)
    if (this.recent.length > 6) this.recent.shift()
    if (this.poses.length || !f.present) return
    this.cal.push(f)
    if (this.cal.length < 20) return
    const p = { yaw: median(this.cal.map((c) => c.yaw)), pitch: median(this.cal.map((c) => c.pitch)) }
    this.poses.push(p)
    // Paper mode accepts a head bowed towards the desk too. Looking at a lap measured +34 in kill test 3.
    if (this.paper) this.poses.push({ yaw: p.yaw, pitch: p.pitch + 30 })
  }

  /**
   * Seconds spent not facing the screen, or null when the camera can't say. Call once a second.
   * Turning far enough hides the face, so a missing face counts too, but only for as long as nothing has been touched.
   */
  check(now: number, idleSec: number, sinceKeySec: number): number | null {
    const last = this.recent.at(-1)
    if (!last || now - last.t > 5000) { this.since = 0; return null }
    const seen = this.recent.filter((r) => r.present), there = seen.length * 2 > this.recent.length
    const turned = there && this.poses.length > 0 && seen.filter((r) => this.poses.every((p) => headAway(r, p))).length > seen.length / 2
    this.view = !there ? 'unseen' : !this.poses.length ? 'learning' : turned ? 'turned' : 'facing'
    if (this.view === 'turned' && sinceKeySec < 3 && ++this.typedTurned >= LEARN_AFTER) { this.learn(); this.view = 'facing' }
    // A face never seen at all is a covered or badly placed camera, not someone looking away.
    if (this.view === 'facing' || this.view === 'learning' || !this.poses.length || (this.view === 'unseen' && this.blind)) { this.since = 0; return this.poses.length ? 0 : null }
    this.since ||= now
    return Math.min((now - this.since) / 1000, this.view === 'turned' ? sinceKeySec : idleSec)
  }

  /** The person says they were working: accept this pose, or stop counting a face the camera can't see. */
  learn(): void {
    const seen = this.recent.filter((r) => r.present)
    if (seen.length * 2 > this.recent.length) this.poses.push({ yaw: median(seen.map((r) => r.yaw)), pitch: median(seen.map((r) => r.pitch)) })
    else this.blind = true
    this.typedTurned = 0
    this.since = 0
  }

  pause(): void { this.since = 0 }
}
