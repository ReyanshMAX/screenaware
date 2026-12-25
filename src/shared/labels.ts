import type { AlertKind } from './types.ts'

const BROWSERS = /\s[-–—]\s(?:Google Chrome|Chromium|Brave|Vivaldi|Opera|Comet|Personal|Profile \d+|Microsoft\S*\s*Edge|Mozilla Firefox)(?:\s\(.*\))?\s*$/i

/** "Cute cats - YouTube - Google Chrome" becomes "YouTube". */
export function placeName(app: string, title: string): string {
  let t = title, browser = false
  for (let i = 0; i < 3 && BROWSERS.test(t); i++) { t = t.replace(BROWSERS, ''); browser = true }
  if (!browser) return app.replace(/\.exe$/i, '')
  const parts = t.split(/\s[-–—|•·]\s/).map((p) => p.trim()).filter(Boolean)
  const last = parts.at(-1) ?? app
  return last.length > 32 ? `${last.slice(0, 31)}…` : last
}

/** Same window for our purposes: ignores unread counts, unsaved dots and changing numbers. */
export const windowKey = (app: string, title: string): string => `${app}|${title.replace(/^[\s•●*]+/, '').replace(/^\(\d+\+?\)\s*/, '').replace(/\d+/g, '#')}`

export function spanText(sec: number): string {
  if (sec < 120) return `${Math.max(10, Math.round(sec / 10) * 10)}s`
  return `${Math.round(sec / 60)} min`
}

export function alertText(kind: AlertKind, sec: number, place: string, headOnly = false): string {
  if (kind === 'stuck') return `Same section on screen for ${spanText(sec)}`
  return headOnly ? `Looking away with nothing moving for ${spanText(sec)}` : `Off task about ${spanText(sec)} (${place})`
}
