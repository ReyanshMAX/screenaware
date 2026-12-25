import type { NativeImage } from 'electron'
import { EventEmitter } from 'node:events'
import { changedFraction, signature, type ActiveWin } from './capture'
import { startInput, stopInput, takeCounts } from './input'
import { PrivateCheck } from './private-check'
import type { Provider } from './provider'
import type { WindowSource } from './source'
import type { Store } from './store'
import { isExcluded } from '../shared/exclude'
import { alertText, placeName, windowKey } from '../shared/labels'
import { framePrompt, type Classification, type FrameContext } from '../shared/prompt'
import { isAway, ScoreEngine, VISION_HOLD } from '../shared/scoring'
import { Timeline } from '../shared/timeline'
import type { Alert, AlertAction, Contract, LiveStatus, Observation, State, Vision } from '../shared/types'

export const T = {
  switchSettle: 3000, lookEvery: 10000, minBetween: 45000, cacheFor: 300000,
  /** Share of the 128x80 signature that must move. A caret or a clock stays well below it. */
  moved: 0.0015,
  staleForStuck: 20000, maxSide: 1280, maxWaiting: 4,
  ignoredBeforeQuiet: 3, quiet: 600000, snooze: 300000
}

interface Frame { win: ActiveWin; key: string; img: NativeImage; sig: Uint8Array; t: number; since: number; changed: boolean }
interface Verdict { vision: Vision; mode: Classification['mode']; activity: string; key: string; t: number }
export interface FaceState { present: boolean; yaw: number; pitch: number; away: boolean; t: number }
export interface Preview { image: string; text: string }

export class Session extends EventEmitter {
  readonly id: number
  readonly startedAt = Date.now()
  readonly timeline = new Timeline()
  readonly alerts: Alert[] = []
  provider: Provider | null = null
  aiError: string | null = null
  webcam: LiveStatus['webcam'] = 'off'
  approval: LiveStatus['approval'] = 'not_needed'
  preview: Preview | null = null
  paused: 'break' | null = null

  private engine = new ScoreEngine()
  private timer: NodeJS.Timeout | null = null
  private busyTick = false
  private last = Date.now()
  private win: ActiveWin | null = null
  /** The last work window, so alert buttons still apply to it when our own window is in front. */
  private work: { key: string; app: string; title: string } | null = null
  private kind: 'normal' | 'private' | 'self' | 'none' = 'none'
  private key = ''
  private keySince = Date.now()
  private lookedAt = 0
  private sig: Uint8Array | null = null
  private anchor: Uint8Array | null = null
  private movedAt = Date.now()
  private unchanged = false
  private verdict: Verdict | null = null
  private cache = new Map<string, Verdict>()
  private judged = new Map<string, { t: number; sig: Uint8Array }>()
  private overrides = new Set<string>()
  private running: Frame | null = null
  /** At most one frame per window, so a short visit still gets judged after the user moves on. */
  private waiting = new Map<string, Frame>()
  private offSince = 0
  private state: State = 'unscored'
  private alert: Alert | null = null
  private quietUntil = 0
  private face: FaceState | null = null
  private apps = new Set<string>()
  private lastActivity = ''
  private savedAt = 0
  private over = false
  private priv = new PrivateCheck()

  contract: Contract
  private store: Store
  private excluded: () => string[]
  private source: WindowSource
  constructor(contract: Contract, store: Store, excluded: () => string[], source: WindowSource) {
    super()
    this.contract = contract
    this.store = store
    this.excluded = excluded
    this.source = source
    this.id = store.createSession(contract, this.startedAt)
    if (contract.mode === 'byok') this.approval = 'waiting_for_window'
  }

  start(): void {
    const err = startInput()
    if (err) this.store.event(this.id, Date.now(), 'input_hook_failed', err)
    this.timer = setInterval(() => void this.tick(), 1000)
  }

  end(): void {
    if (this.over) return
    this.over = true
    if (this.timer) clearInterval(this.timer)
    this.saveSignals(Date.now())
    stopInput()
    this.priv.stop()
    this.waiting.clear()
    this.preview = null
    this.store.saveSegments(this.id, this.timeline.segments())
    this.store.endSession(this.id, Date.now())
  }

  setFace(f: FaceState | null): void { this.face = f }

  toggleBreak(on = this.paused === null): void {
    this.paused = on ? 'break' : null
    this.store.event(this.id, Date.now(), on ? 'break_start' : 'break_end')
    if (!on) { this.movedAt = Date.now(); this.next() }
    this.push()
  }

  mark(app: string, v: 'on_task' | 'off_task' | null): void {
    if (v) this.contract.marks[app] = v
    else delete this.contract.marks[app]
    if (v) this.timeline.markApp(app, v)
    this.store.event(this.id, Date.now(), 'mark', { app, v })
  }

  editTask(task: string, criteria: string[]): void {
    this.contract.task = task
    this.contract.criteria = criteria
    this.cache.clear(); this.judged.clear(); this.overrides.clear()
    this.verdict = null
    this.engine.offTrack.reset(); this.engine.stuck.reset()
    this.store.updateTask(this.id, task, criteria)
    this.store.event(this.id, Date.now(), 'task_changed', { task })
  }

  act(a: AlertAction): void {
    const now = Date.now()
    if (this.alert) { this.alert.response = a; this.store.event(this.id, now, 'alert_response', { alert: this.alert.id, action: a }) }
    this.alert = null
    this.engine.offTrack.reset(); this.engine.stuck.reset()
    if (a === 'break') this.toggleBreak(true)
    if (a === 'snooze') this.quietUntil = now + T.snooze
    if (a === 'part_of_task' && this.work) {
      const { key, app, title } = this.work
      this.overrides.add(key)
      this.timeline.correct(key)
      this.verdict = { vision: 'on_task', mode: this.verdict?.mode ?? 'consuming', activity: this.verdict?.activity ?? '', key, t: now }
      this.offSince = 0
      this.store.event(this.id, now, 'part_of_task', { app, title })
    }
    this.push()
  }

  approve(ok: boolean): void {
    if (this.approval !== 'waiting_for_user') return
    this.preview = null
    this.approval = ok ? 'approved' : 'waiting_for_window'
    if (!ok) { this.provider = null; this.contract.mode = 'off'; this.approval = 'not_needed'; this.aiError = 'You declined, so nothing was sent. This session runs with AI off.' }
    this.store.event(this.id, Date.now(), ok ? 'payload_approved' : 'payload_declined')
    this.judged.clear()
  }

  private async tick(): Promise<void> {
    if (this.busyTick || this.over) return
    this.busyTick = true
    try {
      const now = Date.now()
      const gap = (now - this.last) / 1000
      this.last = now
      await this.watchWindow(now)
      if (this.over) return
      if (!this.paused && this.kind === 'normal') await this.look(now)
      if (this.over) return
      // After sleep or a stall, don't pretend we watched the gap.
      this.score(now, Math.min(gap, 3))
      if (now - this.savedAt >= 10000) {
        this.savedAt = now
        this.saveSignals(now)
        this.store.saveSegments(this.id, this.timeline.segments())
      }
      this.push()
    } catch (e) {
      this.emit('problem', e)
    } finally { this.busyTick = false }
  }

  private saveSignals(now: number): void {
    this.store.signal(this.id, now, takeCounts(), this.source.idle(), this.face ? { present: this.face.present, yaw: this.face.yaw, pitch: this.face.pitch } : null)
  }

  private async watchWindow(now: number): Promise<void> {
    const w = await this.source.active().catch(() => null)
    const kind = !w ? 'none' : w.processId === process.pid ? 'self' : isExcluded(this.excluded(), w.app, w.title) || (w.processId > 0 && this.priv.isPrivate(w.id, w.app)) ? 'private' : 'normal'
    const key = kind === 'normal' ? windowKey(w!.app, w!.title) : kind
    if (key !== this.key) {
      // Moving between work windows is visible movement, so it eases the stuck score like any other change.
      if (kind === 'normal' && this.kind === 'normal') this.engine.progress()
      this.key = key
      this.keySince = now
      this.sig = this.anchor = null
      this.lookedAt = 0
      this.unchanged = false
      this.movedAt = now
      const c = this.cache.get(key)
      if (c && now - c.t < T.cacheFor) this.setVerdict({ ...c, t: now }, now)
      if (kind === 'private') this.store.observe(this.id, { t: now, app: 'Private', title: '', latencyMs: 0, result: null, note: 'private, not captured' })
    }
    this.kind = kind
    this.win = kind === 'normal' ? w : null
    if (kind === 'normal') { this.apps.add(w!.app); this.work = { key, app: w!.app, title: w!.title } }
  }

  private async look(now: number): Promise<void> {
    if (now - this.keySince < T.switchSettle || now - this.lookedAt < T.lookEvery) return
    if (isAway(this.signals(now))) return
    this.lookedAt = now
    const win = this.win!, key = this.key
    const img = await this.source.capture(win)
    // The window may have changed while we were capturing. If so, this frame is of the wrong thing.
    const again = await this.source.active().catch(() => null)
    if (!img || !again || again.id !== win.id || windowKey(again.app, again.title) !== key || isExcluded(this.excluded(), again.app, again.title)) return

    const sig = signature(img)
    this.unchanged = this.sig !== null && changedFraction(this.sig, sig) < T.moved
    this.sig = sig
    if (!this.anchor || changedFraction(this.anchor, sig) >= T.moved) {
      if (this.anchor) this.engine.progress()
      this.anchor = sig
      this.movedAt = now
    }

    const before = this.judged.get(key)
    const changed = !before || changedFraction(before.sig, sig) >= T.moved
    if (!changed) {
      // Same picture, same verdict: keep it alive without asking the model again.
      if (this.verdict?.key === key) this.verdict.t = now
      return
    }
    if (before && now - before.t < T.minBetween) return
    if (this.contract.mode === 'off') { this.judged.set(key, { t: now, sig }); return }
    this.submit({ win, key, img, sig, t: now, since: this.keySince, changed: !!before })
  }

  private context(f: Frame): FrameContext {
    return { task: this.contract.task, criteria: this.contract.criteria, app: f.win.app, title: f.win.title, lastActivity: this.lastActivity, elapsedMin: (f.t - this.startedAt) / 60000, changed: f.changed }
  }

  private shrink(img: NativeImage): Buffer {
    const s = img.getSize(), k = T.maxSide / Math.max(s.width, s.height)
    return (k < 1 ? img.resize({ width: Math.round(s.width * k), height: Math.round(s.height * k), quality: 'best' }) : img).toPNG()
  }

  private submit(f: Frame): void {
    if (this.approval === 'waiting_for_window') {
      this.preview = { image: `data:image/png;base64,${this.shrink(f.img).toString('base64')}`, text: framePrompt(this.context(f)) }
      this.approval = 'waiting_for_user'
      this.emit('approval')
      return
    }
    if (this.approval === 'waiting_for_user' || !this.provider) return
    if (this.running) {
      this.waiting.delete(f.key)
      this.waiting.set(f.key, f)
      if (this.waiting.size > T.maxWaiting) this.waiting.delete(this.waiting.keys().next().value!)
      return
    }
    void this.classify(f)
  }

  private async classify(f: Frame): Promise<void> {
    this.running = f
    this.judged.set(f.key, { t: f.t, sig: f.sig })
    const obs: Observation = { t: f.t, app: f.win.app, title: f.win.title, latencyMs: 0, result: null }
    const task = this.contract.task
    try {
      obs.result = await this.provider!.classifyFrame(this.context(f), this.shrink(f.img))
      this.aiError = null
    } catch (e) {
      this.aiError = e instanceof Error ? e.message : String(e)
      obs.note = `unclear: ${this.aiError}`
      this.judged.delete(f.key)
    }
    obs.latencyMs = Date.now() - f.t
    this.running = null
    if (this.over) return
    if (task === this.contract.task) {
      this.store.observe(this.id, obs)
      this.apply(f, obs.result)
      this.emit('observation', obs)
    }
    this.next()
  }

  /** The window in front first, then the most recent of the others. Nothing is judged during a break. */
  private next(): void {
    const f = this.waiting.get(this.key) ?? [...this.waiting.values()].at(-1)
    if (!f || this.running || this.paused || !this.provider) return
    this.waiting.delete(f.key)
    void this.classify(f)
  }

  private apply(f: Frame, r: Classification | null): void {
    const now = Date.now()
    // Confidence is stored but not used as a cutoff: in kill test 1 the lowest scores (0.1, 0.2) were correct.
    const vision: Vision = this.overrides.has(f.key) ? 'on_task' : r ? r.state : 'unclear'
    const v: Verdict = { vision, mode: r?.mode ?? 'other', activity: r?.activity ?? '', key: f.key, t: now }
    if (r) { this.cache.set(f.key, v); this.lastActivity = r.activity }
    // The off-task time we spent waiting for this answer still counts, up to a minute of it,
    // unless the user has already left that window. Coming back on your own is not drifting.
    const waited = this.timeline.verdict(f.key, vision, v.activity, f.since)
    if (vision === 'off_task' && f.key === this.key) this.engine.creditOffTask(Math.min(60, waited))
    if (f.key === this.key) this.setVerdict(v, vision === 'off_task' && this.verdict?.vision !== 'off_task' ? f.since : now)
  }

  private setVerdict(v: Verdict, since: number): void {
    if (v.vision === 'off_task' && this.offSince === 0) this.offSince = since
    if (v.vision === 'on_task') {
      this.offSince = 0
      this.engine.onTaskEvidence()
    }
    this.verdict = v
  }

  private visionNow(now: number): Vision {
    if (this.kind !== 'normal') return 'none'
    if (this.overrides.has(this.key)) return 'on_task'
    if (this.contract.mode === 'off') return this.contract.marks[this.win!.app] ?? 'none'
    const v = this.verdict
    return v && v.key === this.key && now - v.t < VISION_HOLD * 1000 ? v.vision : 'none'
  }

  private signals(now: number) {
    const face = this.face && now - this.face.t < 5000 ? this.face : null
    return {
      vision: this.visionNow(now), mode: this.verdict?.key === this.key ? this.verdict.mode : 'other' as const,
      screenUnchanged: this.unchanged, noProgress: this.unchanged && now - this.movedAt >= T.staleForStuck,
      headAway: face ? face.present && face.away : null, facePresent: face ? face.present : null,
      idleSec: this.source.idle(), unchangedSec: (now - this.movedAt) / 1000,
      paused: this.paused ?? (this.kind === 'private' ? 'private' as const : null), offMode: this.contract.mode === 'off'
    }
  }

  private score(now: number, dt: number): void {
    const s = this.signals(now)
    if (this.contract.mode === 'off') {
      if (s.vision === 'off_task') this.offSince ||= now
      else if (s.vision === 'on_task') { if (this.offSince) this.engine.onTaskEvidence(); this.offSince = 0 }
    }
    const { state, fired } = this.engine.step(dt, s)
    this.state = state
    if (this.alert?.kind === 'off_track' && s.vision === 'on_task') { this.alert.response = 'returned'; this.alert = null }
    if (this.alert?.kind === 'stuck' && !s.noProgress) { this.alert.response = 'returned'; this.alert = null }
    this.timeline.add({ t: now, state, vision: s.vision, key: this.key, app: this.kind === 'normal' ? this.win!.app : this.kind === 'private' ? 'Private' : '', place: this.kind === 'normal' ? placeName(this.win!.app, this.win!.title) : '', activity: this.kind === 'normal' && this.verdict?.key === this.key ? this.verdict.activity : '' })
    if (fired) this.fire(now, fired.kind, fired.causes, s.vision)
  }

  private fire(now: number, kind: Alert['kind'], causes: Alert['causes'], vision: Vision): void {
    const prev = this.alerts.at(-1)
    const streak = prev && !prev.response ? prev.streak + 1 : 1
    const sec = kind === 'stuck' ? (now - this.movedAt) / 1000 : this.offSince ? (now - this.offSince) / 1000 : this.source.idle()
    const a: Alert = { id: this.alerts.length + 1, kind, t: now, causes, streak, text: alertText(kind, sec, placeName(this.win?.app ?? '', this.win?.title ?? ''), kind === 'off_track' && vision !== 'off_task') }
    if (now < this.quietUntil) { this.store.event(this.id, now, 'alert_suppressed', { text: a.text }); return }
    this.alerts.push(a)
    this.store.alert(this.id, a)
    this.alert = a
    this.emit('alert', a)
    if (streak >= T.ignoredBeforeQuiet) {
      this.quietUntil = now + T.quiet
      this.store.event(this.id, now, 'went_quiet', { minutes: 10 })
      this.emit('quiet')
    }
  }

  private push(): void { this.emit('status', this.status()) }

  status(): LiveStatus {
    return {
      running: !this.over, state: this.state, task: this.contract.task, criteria: this.contract.criteria, plannedMin: this.contract.plannedMin, startedAt: this.startedAt,
      elapsedSec: Math.round((Date.now() - this.startedAt) / 1000),
      activity: this.kind === 'normal' && this.verdict?.key === this.key ? this.verdict.activity : '',
      app: this.win?.app ?? '', title: this.win?.title ?? '',
      offTrack: this.engine.offTrack.value, stuck: this.engine.stuck.value, alert: this.alert,
      capturing: !this.over && !this.paused && this.kind === 'normal', classifying: this.running !== null,
      paused: this.paused, quietUntil: this.quietUntil, mode: this.contract.mode, aiError: this.aiError, approval: this.approval,
      marks: { ...this.contract.marks }, appsSeen: [...this.apps], webcam: this.webcam, titlesOnly: this.priv.broken, segments: this.timeline.segments()
    }
  }
}
