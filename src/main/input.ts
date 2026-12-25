import { createRequire } from 'node:module'

export interface InputCounts { keys: number; clicks: number; scrolls: number }

const counts: InputCounts = { keys: 0, clicks: 0, scrolls: 0 }
/** Every key press since the app started, still only a count. */
let pressed = 0
export const keyTotal = (): number => pressed
let stopHook: (() => void) | null = null

/** Counts only. Handlers take no argument, so no key code is ever read. */
export function startInput(): string | null {
  if (stopHook) return null
  try {
    const { uIOhook } = createRequire(import.meta.url)('uiohook-napi') as typeof import('uiohook-napi')
    uIOhook.on('keydown', () => { counts.keys++; pressed++ })
    uIOhook.on('mousedown', () => { counts.clicks++ })
    uIOhook.on('wheel', () => { counts.scrolls++ })
    uIOhook.start()
    stopHook = () => { uIOhook.stop(); uIOhook.removeAllListeners() }
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

export function stopInput(): void {
  stopHook?.()
  stopHook = null
  takeCounts()
}

export function takeCounts(): InputCounts {
  const c = { ...counts }
  counts.keys = counts.clicks = counts.scrolls = 0
  return c
}
