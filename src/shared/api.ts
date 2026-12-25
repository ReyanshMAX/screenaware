import type { AiMode, AlertAction, Contract, LiveStatus, Receipt, Settings } from './types.ts'

export interface AiCheck { ok: boolean; message: string }
export interface SessionRow { id: number; task: string; start: number; end: number | null; hasReceipt: boolean }
export type SettingsView = Settings & { hasKey: boolean }

export interface Api {
  getStatus(): Promise<LiveStatus | null>
  onStatus(cb: (s: LiveStatus | null) => void): () => void
  onNavigate(cb: (to: 'edit_task' | 'end') => void): () => void
  onVerifyProgress(cb: (p: { done: number; of: number }) => void): () => void
  checkAi(mode: AiMode): Promise<AiCheck>
  suggestCriteria(task: string): Promise<string[]>
  start(c: Contract): Promise<void>
  toggleBreak(): Promise<void>
  act(a: AlertAction): Promise<void>
  mark(app: string, v: 'on_task' | 'off_task' | null): Promise<void>
  editTask(task: string, criteria: string[]): Promise<void>
  requestEnd(): Promise<void>
  finish(p: { pasted: string | null; selfReported: boolean[] | null }): Promise<Receipt>
  getPreview(): Promise<{ image: string; text: string } | null>
  approve(ok: boolean): Promise<void>
  getSettings(): Promise<SettingsView>
  saveSettings(s: Partial<Settings>): Promise<SettingsView>
  setKey(key: string): Promise<SettingsView>
  sessions(): Promise<SessionRow[]>
  receipt(id: number): Promise<Receipt | null>
  deleteSession(id: number): Promise<void>
  deleteAll(): Promise<void>
  exportJson(id: number): Promise<boolean>
  exportImage(rect: { x: number; y: number; width: number; height: number }): Promise<boolean>
  hudHeight(h: number): void
}
declare global { interface Window { wr: Api } }
