import { app, nativeImage, powerMonitor, type NativeImage } from 'electron'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { keyTotal } from './input'
import { captureWindow, getActiveWindow, type ActiveWin } from './capture'

export interface WindowSource {
  active(): Promise<ActiveWin | null>
  capture(w: ActiveWin): Promise<NativeImage | null>
  idle(): number
  /** Running count of key presses. */
  keys(): number
}

export const realSource: WindowSource = { active: getActiveWindow, capture: captureWindow, idle: () => powerMonitor.getSystemIdleTime(), keys: keyTotal }

/** Dev only: real capture, but blind to every window whose title lacks this text. Lets a test run without looking at the user's own windows. */
export function onlySource(title: string): WindowSource {
  if (app.isPackaged) throw new Error('This is a development tool.')
  return { ...realSource, active: async () => { const w = await realSource.active(); return w?.title.includes(title) ? w : null } }
}

interface Step { sec: number; app: string; title: string; image: string; idle?: number; /** Pretend key presses per second. */ keys?: number }

/** Dev only: plays staged windows from a script, so the loop can be tested without watching anyone's screen. */
export function simSource(file: string): WindowSource {
  if (app.isPackaged) throw new Error('Simulation is a development tool.')
  const steps = JSON.parse(readFileSync(file, 'utf8')) as Step[]
  const t0 = Date.now()
  const now = (): { s: Step; i: number; at: number } => {
    let left = (Date.now() - t0) / 1000
    for (const [i, s] of steps.entries()) { if (left < s.sec) return { s, i, at: left }; left -= s.sec }
    return { s: steps.at(-1)!, i: steps.length - 1, at: 0 }
  }
  return {
    active: async () => { const { s, i } = now(); return { id: i + 1, app: s.app, title: s.title, processId: -1, path: '', bounds: { x: 0, y: 0, width: 1, height: 1 } } },
    capture: async () => nativeImage.createFromPath(join(dirname(file), now().s.image)),
    keys: () => { const { i, at } = now(); return Math.round(steps.slice(0, i).reduce((n, s) => n + s.sec * (s.keys ?? 0), 0) + at * (steps[i]!.keys ?? 0)) },
    idle: () => { const { s, at } = now(); return s.idle === undefined ? 0 : s.idle + at }
  }
}
