import { DatabaseSync } from 'node:sqlite'
import type { Alert, Contract, Observation, Receipt, Segment } from '../shared/types'

export class Store {
  private db: DatabaseSync
  constructor(file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec(`
      pragma journal_mode = wal; pragma foreign_keys = on; pragma secure_delete = on;
      create table if not exists sessions(id integer primary key, task text, criteria text, planned_min real, mode text, start integer, end integer);
      create table if not exists observations(id integer primary key, session_id integer references sessions(id) on delete cascade, t integer, app text, title text, result text, note text, latency_ms integer);
      create table if not exists signals(session_id integer references sessions(id) on delete cascade, t integer, keys integer, clicks integer, scrolls integer, idle integer, face integer, yaw real, pitch real);
      create table if not exists events(id integer primary key, session_id integer references sessions(id) on delete cascade, t integer, kind text, data text);
      create table if not exists segments(session_id integer references sessions(id) on delete cascade, state text, start integer, end integer, app text, activity text);
      create table if not exists receipts(session_id integer primary key references sessions(id) on delete cascade, data text);`)
  }
  createSession(c: Contract, start: number): number {
    return Number(this.db.prepare('insert into sessions(task,criteria,planned_min,mode,start) values(?,?,?,?,?)').run(c.task, JSON.stringify(c.criteria), c.plannedMin, c.mode, start).lastInsertRowid)
  }
  endSession(id: number, end: number): void { this.db.prepare('update sessions set end=? where id=?').run(end, id) }
  updateTask(id: number, task: string, criteria: string[]): void { this.db.prepare('update sessions set task=?, criteria=? where id=?').run(task, JSON.stringify(criteria), id) }
  observe(id: number, o: Observation): void {
    this.db.prepare('insert into observations(session_id,t,app,title,result,note,latency_ms) values(?,?,?,?,?,?,?)').run(id, o.t, o.app, o.title, o.result ? JSON.stringify(o.result) : null, o.note ?? null, o.latencyMs)
  }
  signal(id: number, t: number, c: { keys: number; clicks: number; scrolls: number }, idle: number, face: { present: boolean; yaw: number; pitch: number } | null): void {
    this.db.prepare('insert into signals values(?,?,?,?,?,?,?,?,?)').run(id, t, c.keys, c.clicks, c.scrolls, idle, face ? Number(face.present) : null, face?.yaw ?? null, face?.pitch ?? null)
  }
  event(id: number, t: number, kind: string, data: unknown = null): void { this.db.prepare('insert into events(session_id,t,kind,data) values(?,?,?,?)').run(id, t, kind, JSON.stringify(data)) }
  alert(id: number, a: Alert): void { this.event(id, a.t, `alert:${a.kind}`, { text: a.text, causes: a.causes, streak: a.streak }) }
  saveSegments(id: number, segs: Segment[]): void {
    this.db.exec('begin')
    this.db.prepare('delete from segments where session_id=?').run(id)
    const ins = this.db.prepare('insert into segments values(?,?,?,?,?,?)')
    for (const s of segs) ins.run(id, s.state, s.start, s.end, s.app, s.activity)
    this.db.exec('commit')
  }
  saveReceipt(r: Receipt): void { this.db.prepare('insert or replace into receipts values(?,?)').run(r.sessionId, JSON.stringify(r)) }
  receipt(id: number): Receipt | null {
    const r = this.db.prepare('select data from receipts where session_id=?').get(id) as { data: string } | undefined
    return r ? (JSON.parse(r.data) as Receipt) : null
  }
  list(): { id: number; task: string; start: number; end: number | null; hasReceipt: boolean }[] {
    return this.db.prepare('select s.id, s.task, s.start, s.end, r.session_id is not null as has from sessions s left join receipts r on r.session_id=s.id order by s.start desc').all()
      .map((r) => ({ id: Number(r['id']), task: String(r['task']), start: Number(r['start']), end: r['end'] === null ? null : Number(r['end']), hasReceipt: !!r['has'] }))
  }
  onTaskActivities(id: number): string[] {
    const rows = this.db.prepare("select result from observations where session_id=? and result is not null order by t").all(id) as { result: string }[]
    return rows.map((r) => JSON.parse(r.result) as { state: string; mode: string; activity: string }).filter((r) => r.state === 'on_task' && r.mode === 'producing').map((r) => r.activity)
  }
  inputTotals(id: number): { keys: number; clicks: number; scrolls: number } {
    const r = this.db.prepare('select sum(keys) k, sum(clicks) c, sum(scrolls) s from signals where session_id=?').get(id)!
    return { keys: Number(r['k'] ?? 0), clicks: Number(r['c'] ?? 0), scrolls: Number(r['s'] ?? 0) }
  }
  exportSession(id: number): unknown {
    const all = (sql: string) => this.db.prepare(sql).all(id)
    return {
      exportedAt: new Date().toISOString(), note: 'Contains no screenshots, webcam video, key content or pasted text.',
      session: all('select * from sessions where id=?')[0], observations: all('select t,app,title,result,note,latency_ms from observations where session_id=? order by t'),
      signals: all('select t,keys,clicks,scrolls,idle,face,yaw,pitch from signals where session_id=? order by t'), events: all('select t,kind,data from events where session_id=? order by t'),
      segments: all('select state,start,end,app,activity from segments where session_id=? order by start'), receipt: this.receipt(id)
    }
  }
  delete(id: number): void { this.db.prepare('delete from sessions where id=?').run(id); this.shrink() }
  deleteAll(): void { this.db.exec('delete from sessions'); this.shrink() }
  private shrink(): void { this.db.exec('pragma wal_checkpoint(truncate); vacuum;') }
  close(): void { this.db.close() }
}
