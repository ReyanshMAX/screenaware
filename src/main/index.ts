import { app } from 'electron'
import { startApp } from './app'
import { join } from 'node:path'
import { migrate } from './migrate'
import { runKill } from './killtests'
import { registerScheme, serveApp } from './protocol'

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
const kill = arg('kill'), data = arg('data')

if (data) app.setPath('userData', data)
const old = app.isPackaged ? undefined : process.env['WR_OLD_DATA']
if (!kill && (!data || old)) migrate(old ?? join(app.getPath('appData'), 'WorkReceipt'), app.getPath('userData'))
app.setAppUserModelId('app.workreceipt.desktop')
registerScheme()
if (!kill && !app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(async () => {
  serveApp()
  if (kill) return runKill(kill, arg('out') ?? 'kill.json')
  startApp()
})
app.on('window-all-closed', () => { if (kill) app.quit() })
