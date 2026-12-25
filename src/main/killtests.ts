// Kill tests 2 and 3. Run with: screenaware.exe --kill=native | --kill=webcam --out=<file>
import { app, BrowserWindow, ipcMain, powerMonitor, screen } from 'electron'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { captureWindow, getActiveWindow, overlay } from './capture'
import { startInput, stopInput, takeCounts } from './input'
import { pageUrl } from './protocol'
import { ScreenReader } from './reader'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function runKill(kind: string, out: string): Promise<void> {
  if (kind === 'native') return native(out)
  if (kind === 'webcam') return webcam(out)
  app.exit(2)
}

async function native(out: string): Promise<void> {
  const r: Record<string, unknown> = { packaged: app.isPackaged, electron: process.versions.electron, node: process.versions.node }
  const win = new BrowserWindow({ width: 640, height: 400, title: 'screenaware self test' })
  await win.loadURL('data:text/html,<title>screenaware self test</title><body style="background:%2300ff00;font:24px Segoe UI"><p>The quick brown fox jumps</p><p style="position:fixed;bottom:0">Hidden under the status window</p>')
  win.focus()
  await sleep(1500)
  r['hookError'] = startInput()
  await sleep(300)
  takeCounts()
  const { uIOhook, UiohookKey } = createRequire(import.meta.url)('uiohook-napi') as typeof import('uiohook-napi')
  // F24 does nothing in any app the user might have in front.
  for (let i = 0; i < 5; i++) { uIOhook.keyTap(UiohookKey.F24); await sleep(60) }
  await sleep(300)
  r['countedOfFiveKeys'] = takeCounts().keys
  stopInput()
  try {
    const w = await getActiveWindow()
    const hwnd = win.getNativeWindowHandle().readInt32LE(0)
    // Only our own window's details are recorded.
    r['activeWindow'] = w ? (w.id === hwnd ? { ours: true, app: w.app, title: w.title, bounds: w.bounds } : { ours: false }) : null
    r['scale'] = screen.getPrimaryDisplay().scaleFactor
    if (w && w.id === hwnd) {
      const t = performance.now()
      const img = await captureWindow(w)
      r['captureMs'] = Math.round(performance.now() - t)
      r['captureSize'] = img?.getSize()
      if (img) {
        const s = img.getSize(), b = img.toBitmap(), i = (Math.floor(s.height / 2) * s.width + Math.floor(s.width / 2)) * 4
        r['centrePixelBGR'] = [b[i], b[i + 1], b[i + 2]]
        // The text reader, and that our own status window is painted out before anything is read.
        const reader = new ScreenReader(), read = async (x: typeof img) => (await reader.read(x))?.map((l) => l.text).join(' | ') ?? null
        r['read'] = await read(img)
        const own = win.getBounds()
        overlay.rect = () => ({ x: own.x, y: own.y + own.height - 90, width: own.width, height: 90 })
        const masked = await captureWindow(w)
        const t2 = performance.now()
        r['readWithStatusWindowMasked'] = masked && (await read(masked))
        r['readMs'] = Math.round(performance.now() - t2)
        reader.stop()
      }
    }
  } catch (e) { r['windowError'] = String(e) }
  r['idleSeconds'] = powerMonitor.getSystemIdleTime()
  try {
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(join(app.getPath('temp'), `wr-selftest-${process.pid}.db`))
    db.exec('create table t(x); insert into t values (42)')
    r['sqlite'] = db.prepare('select x from t').get()?.['x'] === 42
    db.close()
  } catch (e) { r['sqlite'] = String(e) }
  writeFileSync(out, JSON.stringify(r, null, 2))
  app.exit(0)
}

async function webcam(out: string): Promise<void> {
  const win = new BrowserWindow({
    width: 900, height: 640, title: 'Webcam trial', autoHideMenuBar: true,
    webPreferences: { preload: join(import.meta.dirname, '../preload/trial.cjs') }
  })
  win.webContents.session.setPermissionRequestHandler((_w, p, cb) => cb(p === 'media'))
  ipcMain.handle('trial:save', (_e, data: unknown) => { writeFileSync(out, JSON.stringify(data, null, 1)) })
  await win.loadURL(pageUrl('trial'))
}
