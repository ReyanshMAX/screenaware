import type { CriterionResult, CriterionStatus, OutputScore } from './types.ts'

export const countWords = (s: string): number => s.match(/[\p{L}\p{N}]+(?:['’.\-][\p{L}\p{N}]+)*/gu)?.length ?? 0

const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()

/** The quote must appear in the text, ignoring whitespace. Very short quotes prove nothing. */
export function quoteFound(quote: string, text: string): boolean {
  const q = norm(quote)
  return q.length >= 12 && norm(text).includes(q)
}

const UNITS: Record<string, (t: string) => number> = {
  word: countWords,
  paragraph: (t) => t.split(/\n\s*\n|\r?\n/).filter((p) => countWords(p) >= 8).length,
  line: (t) => t.split('\n').filter((l) => l.trim()).length
}

/** Countable criteria are checked in code. Returns null when a criterion needs judgement. */
export function countCriterion(criterion: string, text: string): CriterionResult | null {
  const m = /^\W*(?:(?:it )?(?:has|have|write|contains?|reach(?:es)?|is|must be|be)\s+)?(at least|minimum(?: of)?|min\.?|at most|no more than|under|up to|over|more than)?\s*([\d,]+)\+?\s*(?:or more\s+)?(word|paragraph|line)s?(?:\s+(?:long|total|minimum|written|or more|in total))?\W*$/i.exec(criterion)
  if (!m) return null
  const want = Number(m[2]!.replace(/,/g, '')), unit = m[3]!.toLowerCase(), cmp = (m[1] ?? 'at least').toLowerCase()
  const n = UNITS[unit]!(text)
  const ok = /most|no more|up to/.test(cmp) ? n <= want : /under/.test(cmp) ? n < want : /over|more than/.test(cmp) ? n > want : n >= want
  return { criterion, status: ok ? 'met' : 'unverified', quote: '', how: 'counted', note: `${n.toLocaleString('en-US')} ${unit}${n === 1 ? '' : 's'} counted` }
}

/** Keeps a model result only if its quote is really in the pasted text. */
export function checkResult(criterion: string, status: string, quote: string, text: string): CriterionResult {
  const none = (note: string): CriterionResult => ({ criterion, status: 'unverified', quote: '', how: 'model', note })
  if (status !== 'met' && status !== 'partial') return none('No supporting text found.')
  if (!quoteFound(quote, text)) return none('The model cited text that is not in your work, so this was not counted.')
  return { criterion, status, quote: norm(quote).slice(0, 240), how: 'model', note: '' }
}

const RANK: Record<CriterionStatus, number> = { met: 2, partial: 1, unverified: 0 }
export const better = (a: CriterionResult, b: CriterionResult): CriterionResult => (RANK[b.status] > RANK[a.status] ? b : a)

/** Splits on paragraph breaks where it can. */
export function chunk(text: string, size: number): string[] {
  const out: string[] = []
  let rest = text
  while (rest.length > size) {
    const cut = Math.max(rest.lastIndexOf('\n', size), rest.lastIndexOf('. ', size) + 1)
    const at = cut > size / 2 ? cut : size
    out.push(rest.slice(0, at)); rest = rest.slice(at)
  }
  if (rest.trim()) out.push(rest)
  return out
}

export function outputScore(results: CriterionResult[], pasted: boolean): OutputScore {
  if (results.some((r) => r.how === 'self-reported')) return { value: null, points: 0, of: results.length, label: 'self-reported' }
  if (!pasted || results.length === 0) return { value: null, points: 0, of: results.length, label: 'unverified' }
  const points = results.reduce((a, r) => a + RANK[r.status] / 2, 0)
  return { value: Math.round((points / results.length) * 100), points, of: results.length, label: `${results.filter((r) => r.status === 'met').length} of ${results.length} criteria met` }
}
