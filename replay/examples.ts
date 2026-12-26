import { buildSummary } from '../src/shared/summary'
import type { CriterionResult, Segment, State, Summary } from '../src/shared/types'

/** Made-up sessions, so the shelf has something on it. The page says so. */
const M = 60000
type Part = [State, number, string, string?]
const session = (id: number, daysBack: number, hour: number, task: string, plannedMin: number, goals: [string, CriterionResult['status']][], parts: Part[], end: number): Summary => {
  const start = new Date(end - daysBack * 86400000).setHours(hour, 10, 0, 0)
  let t = start
  const segments: Segment[] = parts.map(([state, min, place, activity = '']) => { const s = { state, start: t, end: t + min * M, app: place, place, activity }; t += min * M; return s })
  const alerts = segments.filter((s) => s.state === 'drifting' || s.state === 'stuck').map((s, i) => s.state === 'drifting'
    ? { id: i + 1, kind: 'off_track' as const, t: s.start + 15000, text: `Off task about 15s (${s.place})`, streak: 1, causes: [] }
    : { id: i + 1, kind: 'stuck' as const, t: s.start + 4000, text: 'Same section on screen for 4 min', streak: 1, causes: [] })
  return { ...buildSummary({ sessionId: id, task, mode: 'local', start, end: t, plannedMin, uncheckedChars: 0, observed: [], alerts, segments, input: null, pasted: '',
    criteria: goals.map(([criterion, status]) => ({ criterion, status, quote: '', how: 'model' as const, note: '' })) }), words: null }
}
const on = 'locked_in', off = 'drifting', stuck = 'stuck'

export const examples = (end: number): Summary[] => [
  session(101, 9, 16, 'Fix the bug in my CSV parser', 45, [['Handles quoted commas', 'met'], ['Tests pass', 'met']], [[on, 14, 'Visual Studio Code'], [stuck, 9, 'Visual Studio Code'], [on, 8, 'Stack Overflow'], [on, 21, 'Visual Studio Code']], end),
  session(102, 8, 19, 'Study derivatives for the calculus test', 60, [['Finish the chain rule problems', 'met'], ['Explain the product rule in my own words', 'unverified']], [[on, 16, 'OpenStax'], [off, 11, 'YouTube'], [on, 12, 'Khan Academy'], [off, 9, 'Reddit'], [on, 15, 'OpenStax']], end),
  session(103, 7, 17, 'Pendulum lab report', 90, [['Includes the error analysis', 'met'], ['Graph of period against length', 'met'], ['Conclusion answers the question', 'partial']], [[on, 38, 'Microsoft Excel'], [off, 4, 'YouTube'], [on, 51, 'Microsoft Word'], [stuck, 7, 'Microsoft Word'], [on, 18, 'Microsoft Word']], end),
  session(104, 6, 20, 'Read chapter 12 of Beloved', 40, [], [[on, 20, 'Kindle'], [off, 14, 'Instagram'], [on, 9, 'Kindle'], [off, 6, 'YouTube']], end),
  session(105, 5, 15, 'Practice USACO graph problems', 120, [['Solve two silver problems', 'met']], [[on, 46, 'USACO'], [stuck, 12, 'Visual Studio Code'], [on, 58, 'Visual Studio Code'], [off, 3, 'Discord'], [on, 19, 'Visual Studio Code']], end),
  session(106, 4, 18, 'Slides for the biology talk', 45, [['Six slides or fewer', 'met']], [[on, 17, 'Google Slides'], [off, 7, 'Pinterest'], [on, 16, 'Google Slides'], [off, 4, 'YouTube'], [on, 11, 'Google Slides']], end),
  session(107, 3, 10, 'Draft the club newsletter', 60, [['Lists every event in January', 'met'], ['Under 400 words', 'met']], [[on, 33, 'Google Docs'], [on, 12, 'Gmail'], [on, 24, 'Google Docs']], end),
  session(108, 2, 16, 'Spanish vocabulary, unit 5', 30, [], [[on, 9, 'Quizlet'], [off, 15, 'TikTok'], [on, 8, 'Quizlet'], [off, 5, 'YouTube']], end),
  session(109, 1, 14, 'Build the robotics club site', 90, [['Works on a phone', 'met'], ['Has the meeting times', 'met']], [[on, 41, 'Visual Studio Code'], [off, 6, 'Reddit'], [on, 37, 'Visual Studio Code'], [stuck, 6, 'Visual Studio Code'], [on, 22, 'Figma']], end)
]
