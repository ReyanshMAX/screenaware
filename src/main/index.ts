import { app } from 'electron'
import { startApp } from './app'
import { runKill } from './killtests'
import { registerScheme, serveApp } from './protocol'

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const kill = arg('kill'), data = arg('data')

if (data) app.setPath('userData', data)
app.setAppUserModelId('app.workreceipt.desktop')
registerScheme()
if (!kill && !app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(async () => {
  serveApp()
  if (kill) return runKill(kill, arg('out') ?? 'kill.json')
  startApp()
})
app.on('window-all-closed', () => { if (kill) app.quit() })
