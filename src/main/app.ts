import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, Notification, safeStorage, screen, session as esession, Tray } from 'electron'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { assertLocalModel, ensureOllama, restartOllama, stopOllama } from './ollama'
import { overlay } from './capture'
import { ollamaTransport, openAiTransport, Provider } from './provider'
import { ORIGIN, pageUrl } from './protocol'
import { Session } from './session'
import { onlySource, realSource, simSource } from './source'
import { Store } from './store'
import { countCriterion } from '../shared/paste'
import { buildSummary } from '../shared/summary'
import { DEFAULT_EXCLUDED } from '../shared/exclude'
import type { AiCheck, SettingsView } from '../shared/api'
import type { AiMode, Contract, CriterionResult, Summary, Settings } from '../shared/types'

const HOTKEY = 'Control+Alt+P'
const HUD = { width: 340, height: 92 }
const preload = (n: string) => join(import.meta.dirname, `../preload/${n}.cjs`)
const safePrefs = { contextIsolation: true, nodeIntegration: false, sandbox: true }

let store: Store
let main: BrowserWindow | null = null
let hud: BrowserWindow | null = null
let cam: BrowserWindow | null = null
/**
 * Where the HUD sits, kept here because getBounds() is rounded at fractional display scales.
 * Working the position out from it on every resize made the window creep down the screen.
 */
const hudAt = { x: 0, bottom: 0, height: 0 }
let tray: Tray | null = null
let live: Session | null = null
/** Ended, waiting for the paste step. */
let ended: Session | null = null
let quitting = false

const dataFile = (n: string) => join(app.getPath('userData'), n)
const DEFAULTS: Settings = { excluded: DEFAULT_EXCLUDED, model: 'qwen3-vl:4b-instruct', trackModel: '', ollamaUrl: '', byokUrl: 'https://api.openai.com/v1', byokModel: '', hudInRecordings: false }

function settings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(readFileSync(dataFile('settings.json'), 'utf8')) as Partial<Settings> } } catch { return { ...DEFAULTS } }
}
const view = (): SettingsView => ({ ...settings(), hasKey: existsSync(dataFile('key.bin')) })
function readKey(): string {
  try { return safeStorage.decryptString(readFileSync(dataFile('key.bin'))) } catch { return '' }
}

async function makeProvider(mode: AiMode): Promise<Provider | null> {
  const s = settings()
  // The start screen checks local AI first. If the user picks another mode, that server has no reason to run.
  if (mode !== 'local' && !live) stopOllama()
  if (mode === 'off') return null
  if (mode === 'byok') {
    if (!s.byokModel) throw new Error('Enter a model name in Settings.')
    return new Provider(openAiTransport(s.byokUrl, s.byokModel, readKey()))
  }
  const url = await ensureOllama(s.ollamaUrl)
  await assertLocalModel(url, s.model)
  const other = s.trackModel.trim()
  if (other) await assertLocalModel(url, other)
  return new Provider(ollamaTransport(url, s.model), async () => {
    console.warn(`model call failed, ${(await restartOllama(s.ollamaUrl)) ? 'restarted our Ollama' : 'not our Ollama, so left alone'}`)
  }, other ? ollamaTransport(url, other) : null)
}

function lockDown(): void {
  const ses = esession.defaultSession
  const dev = process.env['ELECTRON_RENDERER_URL']
  // Windows can only load the app's own files. Every outside call is made by the main process.
  ses.webRequest.onBeforeRequest((d, cb) => {
    const ok = d.url.startsWith(`${ORIGIN}/`) || /^(data|blob|devtools|file):/.test(d.url) || (!!dev && (d.url.startsWith(dev) || d.url.startsWith(dev.replace('http', 'ws'))))
    cb({ cancel: !ok })
  })
  ses.setPermissionRequestHandler((wc, p, cb) => cb(p === 'media' && wc === cam?.webContents))
  ses.setPermissionCheckHandler((wc, p) => p === 'media' && wc === cam?.webContents)
  app.on('web-contents-created', (_e, wc) => {
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e) => e.preventDefault())
  })
}

/** Window buttons, matching --ink and --alabaster in ui.css. */
const FRAME = { color: '#0d1b2a', symbolColor: '#e0e1dd', height: 40 }

export function showMain(): void {
  if (main) { if (main.isMinimized()) main.restore(); main.show(); main.focus(); return }
  main = new BrowserWindow({
    width: 1160, height: 740, minWidth: 820, minHeight: 560, title: 'screenaware', autoHideMenuBar: true, backgroundColor: FRAME.color,
    titleBarStyle: 'hidden', titleBarOverlay: FRAME,
    webPreferences: { ...safePrefs, preload: preload('index') }
  })
  main.on('close', (e) => { if (live && !quitting) { e.preventDefault(); main?.hide() } })
  main.on('closed', () => { main = null; if (!live && !quitting) app.quit() })
  void main.loadURL(pageUrl('index'))
}

function showHud(): void {
  const a = screen.getPrimaryDisplay().workArea
  Object.assign(hudAt, { x: a.x + a.width - HUD.width - 16, bottom: a.y + a.height - 16, height: HUD.height })
  hud = new BrowserWindow({
    ...HUD, x: hudAt.x, y: hudAt.bottom - HUD.height, frame: false, transparent: true, resizable: false, alwaysOnTop: true,
    // Clicking it must not take focus from the work window, or capture would stop.
    skipTaskbar: true, focusable: false, show: false, maximizable: false, fullscreenable: false, title: 'screenaware',
    webPreferences: { ...safePrefs, preload: preload('index') }
  })
  hud.setAlwaysOnTop(true, 'screen-saver')
  hud.setContentProtection(!settings().hudInRecordings)
  hud.once('ready-to-show', () => hud?.showInactive())
  // will-move only fires for a drag by the user, so our own resizes never feed back into the anchor.
  let dragged = false
  hud.on('will-move', () => { dragged = true })
  hud.on('moved', () => {
    if (!dragged || !hud) return
    dragged = false
    const b = hud.getBounds()
    hudAt.x = b.x
    hudAt.bottom = b.y + b.height
  })
  hud.on('closed', () => { hud = null })
  overlay.rect = () => (hud && settings().hudInRecordings ? hud.getBounds() : null)
  void hud.loadURL(pageUrl('hud'))
}

function openCam(s: Session): void {
  s.webcam = 'starting'
  cam = new BrowserWindow({ show: false, width: 320, height: 240, webPreferences: { ...safePrefs, preload: preload('webcam'), backgroundThrottling: false } })
  void cam.loadURL(`${pageUrl('webcam')}${s.contract.paper ? '?paper=1' : ''}`)
}
function closeCam(): void { cam?.destroy(); cam = null }

function setTray(): void {
  const icon = nativeImage.createFromPath(join(import.meta.dirname, '../renderer/icon.png')).resize({ width: 16, height: 16 })
  tray ??= new Tray(icon)
  tray.removeAllListeners('click')
  tray.on('click', showMain)
  tray.setToolTip(live ? (live.paused ? 'screenaware: paused' : 'screenaware: session running, watching the active window') : 'screenaware: not watching')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open screenaware', click: showMain },
    ...(live ? [{ label: `${live.paused ? 'Resume' : 'Pause'} (Ctrl+Alt+P)`, click: togglePause }, { label: 'End session', click: requestEnd }] : []),
    { type: 'separator' as const },
    { label: 'Quit', click: () => { quitting = true; app.quit() } }
  ]))
}

function send(ch: string, v: unknown): void { for (const w of [main, hud]) if (w && !w.isDestroyed()) w.webContents.send(ch, v) }
function togglePause(): void { live?.toggleBreak(); setTray() }

function stopLive(): void {
  if (!live) return
  live.end()
  ended = live
  live = null
  closeCam()
  hud?.close()
  globalShortcut.unregister(HOTKEY)
  send('status', null)
  setTray()
}
function requestEnd(): void { if (!live) return; stopLive(); showMain(); main?.webContents.send('navigate', 'end') }

async function start(c: Contract): Promise<void> {
  if (live) throw new Error('A session is already running.')
  const contract: Contract = { ...c, task: c.task.trim().slice(0, 300), criteria: c.criteria.map((x) => x.trim().slice(0, 160)).filter(Boolean).slice(0, 5) }
  if (!contract.task) throw new Error('Type a task first.')
  const provider = await makeProvider(contract.mode)
  const s = new Session(contract, store, () => settings().excluded, process.env['WR_SIM'] ? simSource(process.env['WR_SIM']) : process.env['WR_ONLY'] ? onlySource(process.env['WR_ONLY']) : realSource)
  s.provider = provider
  ended = null
  live = s
  s.on('status', (v) => send('status', v))
  // Dev only: records the status stream that the web replay plays back.
  const rec = app.isPackaged ? undefined : process.env['WR_RECORD']
  if (rec) s.on('status', ({ segments: _, ...v }) => appendFileSync(rec, `${JSON.stringify(v)}\n`))
  s.on('problem', (e) => console.error('session:', e instanceof Error ? e.message : e))
  s.on('approval', () => { showMain() })
  s.on('alert', (a: { streak: number; text: string }) => {
    if (a.streak >= 2 && Notification.isSupported()) new Notification({ title: 'screenaware', body: a.text, silent: true }).show()
  })
  s.start()
  showHud()
  if (contract.webcam) openCam(s)
  globalShortcut.register(HOTKEY, togglePause)
  setTray()
  main?.minimize()
}

async function finish(p: { pasted: string | null; selfReported: boolean[] | null }): Promise<Summary> {
  const s = ended
  if (!s) throw new Error('There is no ended session to finish.')
  const { task, criteria } = s.contract, text = p.pasted?.trim() || null
  let results: CriterionResult[], unchecked = 0
  if (p.selfReported) results = criteria.map((criterion, i) => ({ criterion, status: p.selfReported![i] ? 'met' : 'unverified', quote: '', how: 'self-reported', note: '' }))
  else if (text && s.provider) {
    const v = await s.provider.verifyEvidence(task, criteria, text, (done, of) => main?.webContents.send('verify-progress', { done, of }))
    results = v.results; unchecked = v.uncheckedChars
  } else results = criteria.map((c) => (text && countCriterion(c, text)) || { criterion: c, status: 'unverified', quote: '', how: 'none', note: text ? 'AI was off.' : 'No work was pasted.' })

  const segments = s.timeline.segments()
  const r = buildSummary({
    sessionId: s.id, task, mode: s.contract.mode, start: s.startedAt, end: segments.at(-1)?.end ?? Date.now(), plannedMin: s.contract.plannedMin, criteria: results,
    ...(s.contract.startText ? { startText: s.contract.startText } : {}), pasted: text, uncheckedChars: unchecked,
    observed: [...new Set(store.onTaskActivities(s.id))].slice(0, 6), alerts: s.alerts, segments, steps: s.steps, input: store.inputTotals(s.id)
  })
  store.saveSummary(r)
  ended = null
  return r
}

/** A session that ended without the paste step still has a timeline worth showing. */
function unfinished(id: number): Summary | null {
  const s = store.session(id)
  if (!s || id === live?.id) return null
  const segments = store.segments(id)
  return buildSummary({
    sessionId: id, task: s.task, mode: s.mode, start: s.start, end: segments.at(-1)?.end ?? s.end ?? s.start, plannedMin: s.plannedMin,
    criteria: s.criteria.map((criterion) => ({ criterion, status: 'unverified', quote: '', how: 'none', note: 'No work was pasted.' })),
    pasted: null, uncheckedChars: 0, observed: [...new Set(store.onTaskActivities(id))].slice(0, 6), alerts: store.alerts(id), segments, steps: store.steps(id), input: store.inputTotals(id)
  })
}

function handlers(): void {
  const h = (ch: string, f: (...a: never[]) => unknown) => ipcMain.handle(ch, (e, ...a) => {
    if (e.sender !== main?.webContents && e.sender !== hud?.webContents) throw new Error('Not allowed')
    return f(...(a as never[]))
  })
  h('getStatus', () => live?.status() ?? null)
  h('checkAi', async (mode: AiMode): Promise<AiCheck> => {
    // Loading the model takes up to 50s from cold, so it starts while the task is being typed.
    try { const p = await makeProvider(mode); if (mode === 'local') void p?.warm(); return { ok: true, message: mode === 'local' ? `Ready: ${settings().model} on this machine` : mode === 'byok' ? `Will use ${settings().byokModel}` : 'AI is off' } } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) } }
  })
  h('suggestCriteria', async (task: string) => (await makeProvider('local'))!.suggestCriteria(task.slice(0, 300)))
  h('start', start)
  h('toggleBreak', togglePause)
  h('act', (a: Parameters<Session['act']>[0]) => {
    live?.act(a)
    if (a === 'switch') { showMain(); main?.webContents.send('navigate', 'edit_task') }
    setTray()
  })
  h('mark', (a: string, v: 'on_task' | 'off_task' | null) => live?.mark(a, v))
  h('editTask', (t: string, c: string[]) => live?.editTask(t.trim().slice(0, 300), c.map((x) => x.trim()).filter(Boolean).slice(0, 5)))
  h('requestEnd', requestEnd)
  h('finish', finish)
  h('getPreview', () => live?.preview ?? null)
  h('approve', (ok: boolean) => { live?.approve(ok); main?.minimize() })
  h('getSettings', view)
  h('saveSettings', (s: Partial<Settings>) => {
    const next = { ...settings() }
    for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) if (k in s) Object.assign(next, { [k]: s[k] })
    writeFileSync(dataFile('settings.json'), JSON.stringify(next, null, 2))
    hud?.setContentProtection(!next.hudInRecordings)
    return view()
  })
  h('setKey', (key: string) => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows could not encrypt the key, so it was not saved.')
    writeFileSync(dataFile('key.bin'), safeStorage.encryptString(key.trim()))
    return view()
  })
  h('history', () => store.history())
  h('summary', (id: number) => store.summary(id) ?? unfinished(id))
  h('deleteSession', (id: number) => { if (id === live?.id) throw new Error('End the session first.'); store.delete(id); if (ended?.id === id) ended = null })
  h('deleteAll', () => { if (live) throw new Error('End the session first.'); store.deleteAll(); ended = null })
  h('exportJson', async (id: number) => save(`screenaware-${id}.json`, 'JSON', 'json', () => Buffer.from(JSON.stringify(store.exportSession(id), null, 2))))
  h('exportImage', async (r: Electron.Rectangle) => {
    // The summary is taller than the window, which capturePage can't handle.
    const d = main!.webContents.debugger, mine = !d.isAttached()
    if (mine) d.attach('1.3')
    try {
      const { data } = await d.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 } }) as { data: string }
      return await save('screenaware.png', 'PNG image', 'png', () => Buffer.from(data, 'base64'))
    } finally { if (mine) d.detach() }
  })
  ipcMain.on('hud-height', (e, n: number) => {
    if (!hud || e.sender !== hud.webContents) return
    const height = Math.min(420, Math.max(60, Math.ceil(n)))
    if (height === hudAt.height) return
    hudAt.height = height
    hud.setBounds({ x: hudAt.x, y: hudAt.bottom - height, width: HUD.width, height })
  })
  ipcMain.on('face', (e, f) => { if (e.sender === cam?.webContents) live?.setFace(f) })
  ipcMain.on('face-state', (e, st) => { if (e.sender === cam?.webContents && live) { live.webcam = st; if (st === 'failed') { live.setFace(null); closeCam() } } })
}

async function save(name: string, label: string, ext: string, data: () => Buffer): Promise<boolean> {
  // Dev only: lets a test save without the dialog.
  const dir = app.isPackaged ? undefined : process.env['WR_SAVE_DIR']
  if (dir) { writeFileSync(join(dir, name), data()); return true }
  const r = await dialog.showSaveDialog(main!, { defaultPath: join(app.getPath('documents'), name), filters: [{ name: label, extensions: [ext] }] })
  if (r.canceled || !r.filePath) return false
  writeFileSync(r.filePath, data())
  return true
}

export function startApp(): void {
  store = new Store(dataFile('screenaware.sqlite'))
  lockDown()
  handlers()
  setTray()
  showMain()
  app.on('second-instance', showMain)
  app.on('before-quit', () => { quitting = true; if (live) stopLive() })
  app.on('will-quit', () => { globalShortcut.unregisterAll(); stopOllama(); store.close() })
}
