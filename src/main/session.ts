import type { NativeImage } from 'electron'
import { EventEmitter } from 'node:events'
import { changedFraction, signature, type ActiveWin } from './capture'
import { startInput, stopInput, takeCounts } from './input'
import { PrivateCheck } from './private-check'
import type { Provider } from './provider'
import { ScreenReader } from './reader'
import type { WindowSource } from './source'
import type { Store } from './store'
import { isExcluded } from '../shared/exclude'
import { Facing, LOOK_GRACE, type Face } from '../shared/facing'
import { alertText, isEditor, placeName, windowKey } from '../shared/labels'
import { framePrompt, type Classification, type FrameContext } from '../shared/prompt'
import { gist, overlap, sameContent, Seen, wrote } from '../shared/progress'
import { digest, readable, SENT, type Line } from '../shared/screen-text'
import { isAway, ScoreEngine, VISION_HOLD } from '../shared/scoring'
import { LOOKING, PAGE, Timeline } from '../shared/timeline'
import type { Alert, AlertAction, Contract, LiveStatus, Observation, State, Step, Vision } from '../shared/types'

export const T = {
  /** When the model has to see the picture: about 31s a look, so only now and then. */
  slow: { settle: 3000, every: 10000, between: 45000 }, cacheFor: 300000,
  /** When it reads text: about 3s a look. The wait between checks of one window grows while the answer stays the same. */
  fast: { settle: 800, every: 4000, between: [8000, 8000, 15000, 30000] },
  /** How long an on-task spell must last before it eases the drift score, so one odd answer can't wipe it. */
  settleBack: 10000,
  trackEvery: 60000, typedALot: 30,
  /** Share of the 128x80 signature that must move. A caret or a clock stays well below it. */
  moved: 0.0015,
  staleForStuck: 20000, maxSide: 1280, maxWaiting: 8,
  ignoredBeforeQuiet: 3, quiet: 600000, snooze: 300000
}

/** Holds either the picture or the text read from it, never both. */
interface Frame { win: ActiveWin; base: string; key: string; img: NativeImage | null; text: string; sig: Uint8Array; t: number; since: number; changed: boolean }
/** One stretch of content seen in a window: a chat, an article, a file. Text stays in memory and goes when the session ends. */
interface Page { key: string; win: ActiveWin; text: string; /** As first read, and as last read. */ first: Line[]; lines: Line[]; since: number; asked: boolean; verdict: Verdict | null }
interface Fresh { place: string; how: 'wrote' | 'read'; words: number; text: string }
interface Verdict { vision: Vision; mode: Classification['mode']; activity: string; key: string; t: number }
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
  /** The window in front. `key` adds which content in it. */
  private base = ''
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
  private stopRunning: AbortController | null = null
  /** At most one frame per window, so a short visit still gets judged after the user moves on. */
  private waiting = new Map<string, Frame>()
  private reader = new ScreenReader()
  private pages = new Map<string, Page[]>()
  private page: Page | null = null
  private pageCount = 0
  private readSig: Uint8Array | null = null
  /** Nothing readable in this window, so the model has to see it. */
  private thin = false
  /** The last answer for this window, shown until its new content is judged. */
  private guess: Verdict | null = null
  private pace = new Map<string, { t: number; streak: number; vision: Vision }>()
  private keysAt = 0
  private lookStart = 0
  private typed = new Map<string, number>()
  private keysSince = new Map<string, number>()
  private seen = new Seen()
  private known = new Set<string>()
  private drafts = new Map<string, { base: string; place: string; lines: Line[] }>()
  private fresh: Fresh[] = []
  private trackedAt = Date.now()
  private tracking: AbortController | null = null
  private cutShort = 0
  private workingOn = ''
  readonly steps: Step[] = []
  private backSince = 0
  private owed = false
  private offSince = 0
  private state: State = 'unscored'
  private alert: Alert | null = null
  private quietUntil = 0
  private face: Face | null = null
  private facing: Facing
  private keyedAt = 0
  /** Seconds not facing the screen. Null when there is no camera to say. */
  private lookedAway: number | null = null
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
    this.facing = new Facing(contract.paper)
    this.id = store.createSession(contract, this.startedAt)
    if (contract.mode === 'byok') this.approval = 'waiting_for_window'
  }

  start(): void {
    const err = startInput()
    if (err) this.store.event(this.id, Date.now(), 'input_hook_failed', err)
    this.keysAt = this.source.keys()
    if (this.fast) { this.reader.open(); void this.provider!.warm() }
    this.timer = setInterval(() => void this.tick(), 1000)
  }

  end(): void {
    if (this.over) return
    this.over = true
    if (this.timer) clearInterval(this.timer)
    this.saveSignals(Date.now())
    stopInput()
    this.priv.stop()
    this.reader.stop()
    this.tracking?.abort()
    this.stopRunning?.abort()
    this.pages.clear(); this.drafts.clear(); this.fresh = []; this.seen = new Seen(); this.page = null
    this.waiting.clear()
    this.preview = null
    this.store.saveSegments(this.id, this.timeline.segments())
    this.store.endSession(this.id, Date.now())
  }

  setFace(f: Face | null): void { this.face = f; if (f) this.facing.add(f) }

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
    this.pages.clear(); this.pace.clear(); this.drafts.clear(); this.fresh = []; this.waiting.clear()
    this.page = this.readSig = this.guess = null
    this.workingOn = ''
    this.verdict = null
    this.engine.offTrack.reset(); this.engine.stuck.reset()
    this.store.updateTask(this.id, task, criteria)
    this.store.event(this.id, Date.now(), 'task_changed', { task })
  }

  act(a: AlertAction): void {
    const now = Date.now()
    const head = this.alert?.head
    if (this.alert) { this.alert.response = a; this.store.event(this.id, now, 'alert_response', { alert: this.alert.id, action: a }) }
    this.alert = null
    this.engine.offTrack.reset(); this.engine.stuck.reset()
    if (a === 'break') this.toggleBreak(true)
    if (a === 'snooze') this.quietUntil = now + T.snooze
    if (a === 'part_of_task' && head) {
      this.timeline.looked(this.lookStart, 'locked_in')
      this.facing.learn()
      this.store.event(this.id, now, 'facing_learned')
    } else if (a === 'part_of_task' && this.work) {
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
      this.countKeys()
      if (this.over) return
      if (!this.paused && this.kind === 'normal') await this.look(now)
      if (this.over) return
      // After sleep or a stall, don't pretend we watched the gap.
      this.score(now, Math.min(gap, 3))
      this.track(now)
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
    const base = kind === 'normal' ? windowKey(w!.app, w!.title) : kind
    if (base !== this.base) {
      // Moving between work windows is visible movement, so it eases the stuck score like any other change.
      if (kind === 'normal' && this.kind === 'normal') this.engine.progress()
      this.base = base
      // Which content it holds isn't known until it is read, so those first seconds get a placeholder.
      this.key = kind === 'normal' && this.fast ? `${base}${PAGE}?` : base
      this.keySince = now
      this.page = this.readSig = null
      this.thin = false
      this.guess = this.pages.get(base)?.at(-1)?.verdict ?? null
      this.sig = this.anchor = null
      this.lookedAt = 0
      this.unchanged = false
      this.movedAt = now
      const c = this.fast ? undefined : this.cache.get(this.key)
      if (c && now - c.t < T.cacheFor) this.setVerdict({ ...c, t: now }, now)
      if (kind === 'private') this.store.observe(this.id, { t: now, app: 'Private', title: '', latencyMs: 0, result: null, note: 'private, not captured' })
    }
    this.kind = kind
    this.win = kind === 'normal' ? w : null
    if (kind === 'normal') { this.apps.add(w!.app); this.work = { key: base, app: w!.app, title: w!.title } }
  }

  private async look(now: number): Promise<void> {
    const pace = this.fast ? T.fast : T.slow
    if (now - this.keySince < pace.settle || now - this.lookedAt < pace.every) return
    if (isAway(this.signals(now))) return
    this.lookedAt = now
    const win = this.win!, base = this.base
    const img = await this.source.capture(win)
    // The window may have changed while we were capturing. If so, this frame is of the wrong thing.
    const again = await this.source.active().catch(() => null)
    if (!img || !again || again.id !== win.id || windowKey(again.app, again.title) !== base || isExcluded(this.excluded(), again.app, again.title)) return

    const sig = signature(img)
    this.unchanged = this.sig !== null && changedFraction(this.sig, sig) < T.moved
    this.sig = sig
    if (!this.anchor || changedFraction(this.anchor, sig) >= T.moved) {
      if (this.anchor) this.engine.progress()
      this.anchor = sig
      this.movedAt = now
    }

    if (this.fast && (await this.readScreen(now, win, img, sig))) return
    if (this.over) return
    const key = this.key
    const before = this.judged.get(key)
    const changed = !before || changedFraction(before.sig, sig) >= T.moved
    if (!changed) {
      // Same picture, same verdict: keep it alive without asking the model again.
      if (this.verdict?.key === key) this.verdict.t = now
      return
    }
    if (before && now - before.t < T.slow.between) return
    if (this.contract.mode === 'off') { this.judged.set(key, { t: now, sig }); return }
    this.submit({ win, base, key, img, text: '', sig, t: now, since: this.keySince, changed: !!before })
  }

  /** Text judging needs a local model that is allowed to see it, and Windows' text recognition. */
  private get fast(): boolean { return this.contract.mode === 'local' && this.provider !== null && !this.reader.broken }

  private making(base: string, w: ActiveWin): boolean { return isEditor(w.app, w.title) || (this.typed.get(base) ?? 0) >= T.typedALot }

  private countKeys(): void {
    const n = this.source.keys(), d = n - this.keysAt
    this.keysAt = n
    if (d > 0) this.keyedAt = Date.now()
    if (d <= 0 || this.kind !== 'normal') return
    this.typed.set(this.base, (this.typed.get(this.base) ?? 0) + d)
    this.keysSince.set(this.base, (this.keysSince.get(this.base) ?? 0) + d)
  }

  /** Reads the window and works out which content it holds. False means it can't be judged by its text. */
  private async readScreen(now: number, win: ActiveWin, img: NativeImage, sig: Uint8Array): Promise<boolean> {
    if (this.readSig && changedFraction(this.readSig, sig) < T.moved) {
      if (this.thin) return false
      if (this.page?.verdict && this.verdict?.key === this.key) this.verdict.t = now
      else if (this.page && !this.page.asked) this.askAbout(this.page, now, sig)
      return true
    }
    const lines = await this.reader.read(img)
    if (this.over) return true
    if (!lines) return !this.reader.broken
    this.readSig = sig
    this.thin = !readable(lines)
    if (this.thin) {
      this.page = null
      this.settle(`${this.base}${PAGE}picture`)
      const c = this.cache.get(this.key)
      if (c && this.verdict?.key !== this.key && now - c.t < T.cacheFor) this.setVerdict({ ...c, t: now }, now)
      return false
    }
    const text = digest(lines), all = this.pages.get(this.base) ?? []
    const alike = all.map((p) => ({ p, k: overlap(text, p.text) })).sort((a, b) => b.k - a.k)[0]
    const page: Page = alike && sameContent(text, alike.p.text) ? alike.p : { key: `${this.base}${PAGE}${++this.pageCount}`, win, text, first: lines, lines, since: now, asked: false, verdict: null }
    this.pages.set(this.base, [...all.filter((p) => p !== page), page].slice(-8))
    page.lines = lines
    if (this.key !== page.key) page.since = this.key.endsWith(`${PAGE}?`) ? this.keySince : now
    this.page = page
    this.settle(page.key)
    if (page.verdict) { this.setVerdict({ ...page.verdict, t: now }, now); this.note(page) }
    else if (!page.asked) this.askAbout(page, now, sig)
    return true
  }

  private settle(key: string): void {
    if (key === this.key) return
    if (this.key.endsWith(`${PAGE}?`)) this.timeline.rename(this.key, key)
    else if (this.verdict?.key === this.key) this.guess = this.verdict
    this.key = key
  }

  private askAbout(p: Page, now: number, sig: Uint8Array): void {
    const last = this.pace.get(this.base)
    if (last && now - last.t < T.fast.between[Math.min(last.streak, 3)]!) return
    p.asked = true
    this.pace.set(this.base, { t: now, streak: last?.streak ?? 0, vision: last?.vision ?? 'none' })
    this.submit({ win: p.win, base: this.base, key: p.key, img: null, text: digest(p.lines, SENT), sig, t: now, since: p.since, changed: true })
  }

  private pageOf(f: Frame): Page | undefined { return this.pages.get(f.base)?.find((p) => p.key === f.key) }

  /** Keeps the latest on-task text for the log. Off-task screens never get here, so a detour can't become "what you're working on". */
  private note(p: Page): void {
    const base = p.key.slice(0, p.key.indexOf(PAGE)), place = placeName(p.win.app, p.win.title)
    if (!this.known.has(base)) {
      this.known.add(base)
      // Whatever a window already held when it was first read was not written now.
      const r = this.seen.add(p.first)
      if (r.words >= 5) this.fresh.push({ place, how: 'read', words: r.words, text: gist(r.text) })
    }
    this.drafts.set(p.key, { base, place, lines: p.lines })
  }

  /** The slow check: about once a minute, describe what is new. Skipped when nothing is, and gives way to the fast one. */
  private track(now: number): void {
    if (!this.fast || this.paused || this.running || this.waiting.size || this.tracking || now - this.trackedAt < T.trackEvery) return
    const by = new Map<string, Fresh>()
    for (const d of this.drafts.values()) {
      const r = this.seen.add(d.lines), x = by.get(d.base) ?? { place: d.place, how: 'read', words: 0, text: '' }
      x.words += r.words
      x.text = [x.text, r.text].filter(Boolean).join('\n')
      by.set(d.base, x)
    }
    for (const [base, x] of by) if (x.words >= 5) this.fresh.push({ ...x, how: wrote(x.words, this.keysSince.get(base) ?? 0) ? 'wrote' : 'read', text: gist(x.text) })
    this.drafts.clear()
    this.keysSince.clear()
    const minutes = (now - this.trackedAt) / 60000
    this.trackedAt = now
    if (this.fresh.length) void this.describe(this.fresh.slice(-4), minutes)
  }

  private async describe(items: Fresh[], minutes: number): Promise<void> {
    const stop = this.tracking = new AbortController(), task = this.contract.task
    try {
      const r = await this.provider!.track({ task, criteria: this.contract.criteria, before: this.workingOn, minutes, seen: items }, stop.signal)
      if (this.over || task !== this.contract.task) return
      const sum = (how: Fresh['how']) => items.filter((x) => x.how === how).reduce((n, x) => n + x.words, 0)
      const main = items.filter((x) => x.how === 'wrote').sort((a, b) => b.words - a.words)[0] ?? [...items].sort((a, b) => b.words - a.words)[0]!
      // The model must be talking about what was on screen. If it isn't, only the measured part is kept.
      const real = overlap(r.latest, items.map((x) => `${x.place} ${x.text}`).join(' ') + ' ' + task) >= 0.34
      const s: Step = { t: Date.now(), text: real ? r.latest : '', place: main.place, wrote: sum('wrote'), read: sum('read') }
      this.workingOn = r.working_on
      this.steps.push(s)
      const { t, ...rest } = s
      this.store.event(this.id, t, 'step', rest)
      this.fresh = this.fresh.filter((x) => !items.includes(x))
      this.cutShort = 0
    } catch {
      // Cut short or failed. What was new is still in `fresh`, so try again soon.
      this.trackedAt = Date.now() - T.trackEvery + 10000
    } finally {
      this.tracking = null
      this.next()
    }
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
      this.preview = { image: `data:image/png;base64,${this.shrink(f.img!).toString('base64')}`, text: framePrompt(this.context(f)) }
      this.approval = 'waiting_for_user'
      this.emit('approval')
      return
    }
    if (this.approval === 'waiting_for_user' || !this.provider) return
    if (this.running) {
      this.waiting.delete(f.key)
      this.waiting.set(f.key, f)
      if (this.waiting.size > T.maxWaiting) {
        const old = this.waiting.values().next().value!, p = this.pageOf(old)
        this.waiting.delete(old.key)
        if (p) p.asked = false
      }
      // What you are looking at now comes first. A check of something you already left stops and goes back in line.
      // Only with a local model: with your own key, a cancelled request has already been sent and paid for.
      if (this.contract.mode === 'local' && f.key === this.key && this.running.key !== f.key) this.stopRunning?.abort()
      return
    }
    // The log always gives way to something new on screen. To a recheck only twice, or it would never finish.
    const fresh = this.verdict?.key !== f.key && this.guess === null
    if (this.tracking && !this.tracking.signal.aborted && (fresh || this.cutShort < 2)) { this.cutShort++; this.tracking.abort() }
    void this.classify(f)
  }

  private async classify(f: Frame): Promise<void> {
    this.running = f
    const stop = this.stopRunning = new AbortController()
    this.judged.set(f.key, { t: f.t, sig: f.sig })
    const obs: Observation = { t: f.t, app: f.win.app, title: f.win.title, latencyMs: 0, result: null }
    const task = this.contract.task
    try {
      obs.result = f.img ? await this.provider!.classifyFrame(this.context(f), this.shrink(f.img), stop.signal) : await this.provider!.glance(task, { app: f.win.app, title: f.win.title, text: f.text }, stop.signal)
      if (!f.img) obs.result.mode = this.making(f.base, f.win) ? 'producing' : 'consuming'
      this.aiError = null
    } catch (e) {
      if (stop.signal.aborted) {
        this.running = null
        if (this.over) return
        // Newer content of the same window may already be waiting under its own key, so nothing is lost by putting this at the back.
        if (task === this.contract.task && this.waiting.size < T.maxWaiting) this.waiting = new Map<string, Frame>([[f.key, f], ...this.waiting])
        else {
          this.judged.delete(f.key)
          const p = this.pageOf(f)
          if (p) p.asked = false
        }
        this.next()
        return
      }
      this.aiError = e instanceof Error ? e.message : String(e)
      obs.note = `unclear: ${this.aiError}`
      this.judged.delete(f.key)
      const p = this.pageOf(f)
      if (p) p.asked = false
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

  /** The window in front first, then the most recent of the others, with slow picture checks last. Nothing is judged during a break. */
  private next(): void {
    const all = [...this.waiting.values()], f = this.waiting.get(this.key) ?? all.filter((x) => !x.img).at(-1) ?? all.at(-1)
    if (!f || this.running || this.paused || !this.provider) return
    this.waiting.delete(f.key)
    void this.classify(f)
  }

  private apply(f: Frame, r: Classification | null): void {
    const now = Date.now()
    // Confidence is stored but not used as a cutoff: in kill test 1 the lowest scores (0.1, 0.2) were correct.
    const vision: Vision = this.overrides.has(f.base) ? 'on_task' : r ? r.state : 'unclear'
    const v: Verdict = { vision, mode: r?.mode ?? 'other', activity: r?.activity ?? '', key: f.key, t: now }
    if (r) { this.cache.set(f.key, v); this.lastActivity = r.activity }
    const page = this.pageOf(f)
    if (r && page) {
      page.verdict = v
      const p = this.pace.get(f.base)
      if (p) this.pace.set(f.base, { ...p, streak: p.vision === vision ? p.streak + 1 : 0, vision })
      if (vision === 'on_task') this.note(page)
    }
    // The off-task time we spent waiting for this answer still counts, up to a minute of it,
    // unless the user has already left that window. Coming back on your own is not drifting.
    const waited = this.timeline.verdict(f.key, vision, v.activity, f.since)
    if (vision === 'off_task' && f.key === this.key) this.engine.creditOffTask(Math.min(60, waited))
    if (f.key === this.key) this.setVerdict(v, vision === 'off_task' && this.verdict?.vision !== 'off_task' ? f.since : now)
  }

  private setVerdict(v: Verdict, since: number): void {
    if (v.vision === 'off_task' && this.offSince === 0) this.offSince = since
    if (v.vision === 'on_task') this.offSince = 0
    this.verdict = v
  }

  private visionNow(now: number): Vision {
    if (this.kind !== 'normal') return 'none'
    if (this.overrides.has(this.base)) return 'on_task'
    if (this.contract.mode === 'off') return this.contract.marks[this.win!.app] ?? 'none'
    const v = this.verdict
    return v && v.key === this.key && now - v.t < VISION_HOLD * 1000 ? v.vision : this.guess?.vision ?? 'none'
  }

  private signals(now: number) {
    const face = this.face && now - this.face.t < 5000 ? this.face : null
    return {
      vision: this.visionNow(now), mode: this.fast && this.win && this.making(this.base, this.win) ? 'producing' as const : this.verdict?.key === this.key ? this.verdict.mode : 'other' as const,
      screenUnchanged: this.unchanged, noProgress: this.unchanged && now - this.movedAt >= T.staleForStuck,
      headAway: this.lookedAway === null ? null : this.lookedAway >= LOOK_GRACE, facePresent: face ? face.present : null,
      idleSec: this.source.idle(), unchangedSec: (now - this.movedAt) / 1000,
      paused: this.paused ?? (this.kind === 'private' ? 'private' as const : null), offMode: this.contract.mode === 'off'
    }
  }

  private score(now: number, dt: number): void {
    if (this.paused) this.facing.pause()
    this.lookedAway = this.paused ? null : this.facing.check(now, this.source.idle(), (now - this.keyedAt) / 1000)
    if (this.facing.since) this.lookStart = this.facing.since
    const s = this.signals(now)
    if (this.contract.mode === 'off') {
      if (s.vision === 'off_task') this.offSince ||= now
      else if (s.vision === 'on_task') this.offSince = 0
    }
    // Coming back to the task eases the drift score once per detour, and only after it lasts.
    if (s.vision === 'off_task' || s.headAway) { this.owed = true; this.backSince = 0 }
    else if (s.vision === 'on_task' && this.owed) {
      this.backSince ||= now
      if (now - this.backSince >= T.settleBack) { this.owed = false; this.backSince = 0; this.engine.onTaskEvidence() }
    }
    const { state, fired } = this.engine.step(dt, s)
    this.state = state
    if (state === 'away' && s.facePresent === false) this.timeline.looked(this.lookStart, 'away')
    if (this.alert?.kind === 'off_track' && !s.headAway && (this.alert.head || s.vision === 'on_task')) { this.alert.response = 'returned'; this.alert = null }
    if (this.alert?.kind === 'stuck' && !s.noProgress) { this.alert.response = 'returned'; this.alert = null }
    if (state === 'drifting' && s.headAway) this.timeline.add({ t: now, state, vision: 'none', key: LOOKING.key, app: '', place: LOOKING.place, activity: '' })
    else {
    const guess = this.kind === 'normal' && this.verdict?.key !== this.key && this.guess !== null && !this.overrides.has(this.base)
    this.timeline.add({ ...(guess ? { guess } : {}), t: now, state, vision: s.vision, key: this.key, app: this.kind === 'normal' ? this.win!.app : this.kind === 'private' ? 'Private' : '', place: this.kind === 'normal' ? placeName(this.win!.app, this.win!.title) : '', activity: this.kind === 'normal' && this.verdict?.key === this.key ? this.verdict.activity : '' })
    }
    if (fired) this.fire(now, fired.kind, fired.causes, fired.kind === 'off_track' && !!s.headAway && s.vision !== 'off_task')
  }

  private fire(now: number, kind: Alert['kind'], causes: Alert['causes'], head: boolean): void {
    const prev = this.alerts.at(-1)
    const streak = prev && !prev.response ? prev.streak + 1 : 1
    const sec = head ? this.lookedAway ?? 0 : kind === 'stuck' ? (now - this.movedAt) / 1000 : this.offSince ? (now - this.offSince) / 1000 : this.source.idle()
    const a: Alert = { id: this.alerts.length + 1, kind, t: now, causes, streak, text: alertText(kind, sec, placeName(this.win?.app ?? '', this.win?.title ?? ''), head), ...(head ? { head } : {}) }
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
      marks: { ...this.contract.marks }, appsSeen: [...this.apps], webcam: this.webcam, facing: this.webcam === 'on' && !this.paused ? this.facing.view : null, titlesOnly: this.priv.broken, segments: this.timeline.segments(), workingOn: this.workingOn, steps: this.steps
    }
  }
}
