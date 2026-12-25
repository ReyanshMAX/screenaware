import type { Line } from './screen-text.ts'

const words = (t: string): string[] => t.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []

/** How much of this screen's wording was already on the other one, 0 to 1. Survives rewrapping and small misreadings. */
export function overlap(now: string, before: string): number {
  const a = new Set(words(now).filter((w) => w.length > 2)), b = new Set(words(before))
  if (!a.size) return 1
  let n = 0
  for (const w of a) if (b.has(w)) n++
  return n / a.size
}

/** Different words on this screen that were not on the other one. */
export function strangers(now: string, before: string): number {
  const b = new Set(words(before))
  return new Set(words(now).filter((w) => w.length > 2 && !b.has(w))).size
}

/**
 * Still the same content? A sidebar that never changes can make two chats look alike, so many new words also count as new content.
 * A needless check costs 3 seconds. A missed change would go unnoticed.
 */
export const sameContent = (now: string, before: string): boolean => overlap(now, before) >= 0.6 && strangers(now, before) < 12

/**
 * Everything read in one session, as runs of three words. Text counts as new only if it was never on screen before,
 * so scrolling back or switching windows is not progress. Memory only.
 */
export class Seen {
  private runs = new Set<string>()

  /** Adds a screen and returns the stretches of text on it that were not there before. */
  add(lines: Line[]): { words: number; text: string } {
    const all = lines.flatMap((l, i) => (l.text.match(/\S+/g) ?? []).map((raw) => ({ raw, line: i, key: words(raw).join('') }))).filter((w) => w.key)
    const fresh = new Array<boolean>(all.length).fill(true)
    const runs: string[] = []
    for (let i = 0; i + 2 < all.length; i++) {
      const r = `${all[i]!.key} ${all[i + 1]!.key} ${all[i + 2]!.key}`
      runs.push(r)
      if (this.runs.has(r)) fresh[i] = fresh[i + 1] = fresh[i + 2] = false
    }
    const first = this.runs.size === 0
    for (const r of runs) this.runs.add(r)
    // A lone odd word is usually a misreading, so only stretches of three or more count.
    const out: string[] = []
    let n = 0
    for (let i = 0; i < all.length;) {
      if (!fresh[i]) { i++; continue }
      let j = i
      while (j < all.length && fresh[j]) j++
      if (j - i >= 3) { n += j - i; out.push(all.slice(i, j).map((w, k, s) => (k && s[k - 1]!.line !== w.line ? `\n${w.raw}` : w.raw)).join(' ')) }
      i = j
    }
    return { words: first ? 0 : n, text: out.join('\n') }
  }
}

/**
 * The longest stretches of new text within a budget, in their own order.
 * Scraps from ribbons and menus go when there are real sentences to use instead.
 */
export function gist(text: string, max = 900): string {
  const lines = text.split('\n'), long = lines.filter((l) => l.split(' ').length >= 4)
  const all = long.join(' ').length >= text.length * 0.4 ? long : lines, keep = new Set<number>()
  let n = 0
  for (const [i, l] of [...all.entries()].sort((a, b) => b[1].length - a[1].length)) if (n + l.length < max) { keep.add(i); n += l.length + 1 }
  return all.filter((_, i) => keep.has(i)).join('\n')
}

/** Typed, or just looked at? Scrolling also brings up new text, so new words only count as written if there were keys to match. */
export const wrote = (newWords: number, keys: number): boolean => newWords >= 3 && keys >= newWords * 2
