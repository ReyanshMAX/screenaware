import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/api'

const call = (ch: string) => (...a: unknown[]) => ipcRenderer.invoke(ch, ...a)
const on = (ch: string) => (cb: (v: never) => void) => {
  const f = (_e: unknown, v: unknown) => cb(v as never)
  ipcRenderer.on(ch, f)
  return () => { ipcRenderer.off(ch, f) }
}
const methods = ['getStatus', 'checkAi', 'suggestCriteria', 'start', 'toggleBreak', 'act', 'mark', 'editTask', 'requestEnd', 'finish', 'getPreview', 'approve', 'getSettings', 'saveSettings', 'setKey', 'sessions', 'receipt', 'deleteSession', 'deleteAll', 'exportJson', 'exportImage'] as const

contextBridge.exposeInMainWorld('wr', {
  ...Object.fromEntries(methods.map((m) => [m, call(m)])),
  onStatus: on('status'), onNavigate: on('navigate'), onVerifyProgress: on('verify-progress'),
  hudHeight: (h: number) => ipcRenderer.send('hud-height', h)
} as unknown as Api)
