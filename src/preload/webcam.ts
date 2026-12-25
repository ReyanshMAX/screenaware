import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('cam', {
  send: (s: unknown) => ipcRenderer.send('face', s),
  state: (s: string) => ipcRenderer.send('face-state', s)
})
