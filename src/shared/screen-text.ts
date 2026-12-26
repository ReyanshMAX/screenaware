/** One line of text read off the screen. Kept in memory only: never stored, logged or sent anywhere but the local model. */
export interface Line { x: number; y: number; h: number; text: string }

export function parseLines(raw: string): Line[] {
  return raw.split('\n').flatMap((l) => {
    const m = /^(-?\d+),(-?\d+),(\d+)\t(.*)$/.exec(l)
    return m ? [{ x: +m[1]!, y: +m[2]!, h: +m[3]!, text: m[4]!.replace(/\s+/g, ' ').trim() }] : []
  })
}

/** Menus, icons and line numbers are mostly short scraps. Real content has a few letters in a row. */
const useful = (t: string): boolean => (t.match(/\p{L}/gu)?.length ?? 0) >= 4

/** Enough words to judge by? A game or a drawing may have none, and then the model has to see the picture. */
export const readable = (lines: Line[]): boolean => lines.filter((l) => useful(l.text)).reduce((n, l) => n + l.text.length, 0) >= 60

/** Wikipedia's donation appeal can fill the whole budget and hide the article. Drops the block of lines around it, unless nothing else is left. */
function withoutAppeal(lines: Line[]): Line[] {
  const blocks: Line[][] = []
  for (const l of [...lines].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = blocks.at(-1)
    if (last && l.y - last.at(-1)!.y <= l.h * 3) last.push(l)
    else blocks.push([l])
  }
  const kept = blocks.filter((b) => { const t = b.map((l) => l.text).join(' '); return !(/\bdonat(e|ion)/i.test(t) && /visiting Wikipedia|our nonprofit/i.test(t)) }).flat()
  return readable(kept) ? kept : lines
}

/** What the model gets to read. Half as much text is half the wait, and the choice was as good on the practice screens. */
export const SENT = 700

/** The most telling lines within a budget, in reading order. Longer lines and larger type win: that is the content, not the toolbar. */
export function digest(all: Line[], max = 1400): string {
  const lines = withoutAppeal(all)
  const picked = new Set<Line>()
  let n = 0
  for (const l of lines.filter((x) => useful(x.text)).sort((a, b) => b.text.length * b.h - a.text.length * a.h)) {
    if (n + l.text.length + 1 > max) continue
    picked.add(l); n += l.text.length + 1
  }
  return lines.filter((l) => picked.has(l)).sort((a, b) => a.y - b.y || a.x - b.x).map((l) => l.text).join('\n')
}
