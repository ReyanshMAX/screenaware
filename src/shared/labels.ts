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

const EDITOR = /^(microsoft )?(word|excel|powerpoint|onenote)\b|visual studio|\bcode\b|notepad|sublime|intellij|pycharm|webstorm|android studio|eclipse|obsidian|notion|libreoffice|photoshop|illustrator|figma|blender|premiere|after effects/i
const WEB_EDITOR = /\b(google (docs|sheets|slides)|overleaf|notion|figma|canva|replit|word online)\b/i
/** Somewhere things get made. Sitting still there means stuck sooner than sitting still on something to read. */
export const isEditor = (app: string, title: string): boolean => EDITOR.test(app) || WEB_EDITOR.test(title)

/** Same window for our purposes: ignores unread counts, unsaved dots and changing numbers. */
export const windowKey = (app: string, title: string): string => `${app}|${title.replace(/^[\s•●*]+/, '').replace(/^\(\d+\+?\)\s*/, '').replace(/\d+/g, '#')}`

export function spanText(sec: number): string {
  if (sec < 120) return `${sec < 60 ? Math.max(5, Math.round(sec / 5) * 5) : Math.round(sec / 10) * 10}s`
  return `${Math.round(sec / 60)} min`
}

export function alertText(kind: AlertKind, sec: number, place: string, headOnly = false): string {
  if (kind === 'stuck') return `Same section on screen for ${spanText(sec)}`
  return headOnly ? `Not facing the screen for ${spanText(sec)}` : `Off task about ${spanText(sec)} (${place})`
}
