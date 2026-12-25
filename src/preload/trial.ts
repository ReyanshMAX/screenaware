import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('trial', { save: (d: unknown) => ipcRenderer.invoke('trial:save', d) })
