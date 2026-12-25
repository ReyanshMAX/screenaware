import { app } from 'electron'
import { runKill } from './killtests'
import { registerScheme, serveApp } from './protocol'

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

registerScheme()
app.whenReady().then(async () => {
  serveApp()
  const kill = arg('kill')
  if (kill) return runKill(kill, arg('out') ?? 'kill.json')
})
app.on('window-all-closed', () => app.quit())
