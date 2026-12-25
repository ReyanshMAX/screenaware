// Turns a recorded status stream and its summary into replay/sample.json.
// node replay/make-sample.mjs <record.jsonl> <screenaware.sqlite>
import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { buildSummary } from '../src/shared/summary.ts'
const [, , rec, dbFile] = process.argv
const all = readFileSync(rec, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
const db = new DatabaseSync(dbFile, { readOnly: true })
const stored = JSON.parse(db.prepare('select data from receipts order by session_id desc limit 1').get().data)
const s = db.prepare('select criteria from sessions where id=?').get(stored.sessionId)
// One frame per second. Input counts are dropped: they were the developer's, not the sample's.
const bySec = new Map(all.filter((f) => f.startedAt === all.at(-1).startedAt).map((f) => [f.elapsedSec, f]))
const frames = [...bySec.values()].map(({ appsSeen: _a, marks: _m, ...f }) => ({ ...f, marks: {}, appsSeen: [] }))
// Same stored data, notes rewritten by the current rules.
const { notes, change } = buildSummary({ ...stored, pasted: null })
const { notesBy: _n, ...summary } = { ...stored, notes, change, input: null }
writeFileSync(new URL('./sample.json', import.meta.url), JSON.stringify({ model: 'qwen3-vl:4b-instruct', machine: 'a laptop with no graphics card', criteria: JSON.parse(s.criteria), frames, summary }))
console.log(frames.length, 'frames', summary.focus.value, summary.output.label)
