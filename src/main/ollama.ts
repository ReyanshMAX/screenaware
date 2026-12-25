import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const PORT = 11435
export const MANAGED_URL = `http://127.0.0.1:${PORT}`
const STOCK_URL = 'http://127.0.0.1:11434'
let child: ChildProcess | null = null

export function assertLoopback(url: string): string {
  const u = new URL(url)
  if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) throw new Error('Local mode only accepts an Ollama address on this machine.')
  return u.origin
}

const alive = async (url: string): Promise<boolean> => {
  try { return (await fetch(`${url}/api/version`, { signal: AbortSignal.timeout(1500), redirect: 'error' })).ok } catch { return false }
}

function findExe(): string | null {
  const local = join(process.env['LOCALAPPDATA'] ?? '', 'Programs', 'Ollama', 'ollama.exe')
  if (existsSync(local)) return local
  const w = spawnSync('where', ['ollama.exe'], { encoding: 'utf8', windowsHide: true })
  return w.status === 0 ? w.stdout.split(/\r?\n/)[0]!.trim() : null
}

/**
 * Runs our own Ollama process on loopback. Stock Ollama ignores Intel integrated GPUs unless
 * OLLAMA_IGPU_ENABLE is set, and OLLAMA_NO_CLOUD turns off its cloud models at the server.
 */
export function ensureOllama(custom: string): Promise<string> {
  // The start screen's check and Start can overlap. Two launches would fight over the port and we would track the loser.
  if (starting) return starting
  const p: Promise<string> = ensure(custom).finally(() => { if (starting === p) starting = null })
  starting = p
  return p
}
let starting: Promise<string> | null = null
/** Goes up on every stop, so a launch that is still under way knows it is no longer wanted. */
let stops = 0

async function ensure(custom: string): Promise<string> {
  const at = stops
  const wanted = () => { if (at !== stops) throw new Error('Local AI was switched off.') }
  if (custom) {
    const url = assertLoopback(custom)
    if (await alive(url)) return url
    throw new Error(`Ollama is not answering at ${url}.`)
  }
  if (await alive(MANAGED_URL)) return MANAGED_URL
  const exe = findExe()
  if (!exe) throw new Error('Ollama is not installed. Install it from ollama.com, or turn AI off.')
  wanted()
  const mine = spawn(exe, ['serve'], {
    windowsHide: true, stdio: 'ignore',
    env: { ...process.env, OLLAMA_HOST: `127.0.0.1:${PORT}`, OLLAMA_IGPU_ENABLE: '1', OLLAMA_NO_CLOUD: '1' }
  })
  child = mine
  const gone = () => { if (child === mine) child = null }
  mine.on('error', gone)
  mine.on('exit', gone)
  // Starting it can be slow on a busy machine. Giving up early means using the stock server, which ignores Intel graphics and holds a second copy of the model.
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 500))
    wanted()
    if (await alive(MANAGED_URL)) return MANAGED_URL
  }
  stopOllama()
  if (await alive(STOCK_URL)) return STOCK_URL
  throw new Error('Ollama did not start.')
}

/** Refuses models that Ollama would forward to a remote host. */
export async function assertLocalModel(url: string, model: string): Promise<void> {
  if (/cloud/i.test(model)) throw new Error('Ollama cloud models are not allowed in local mode.')
  const r = await fetch(`${url}/api/show`, { method: 'POST', body: JSON.stringify({ model }), signal: AbortSignal.timeout(10000), redirect: 'error' })
  if (r.status === 404) throw new Error(`Model ${model} is not installed. Run: ollama pull ${model}`)
  if (!r.ok) throw new Error(`Ollama could not open ${model}.`)
  const info = (await r.json()) as { remote_host?: string; remote_model?: string }
  if (info.remote_host || info.remote_model) throw new Error('Ollama cloud models are not allowed in local mode.')
}

/** Restarts our own server. Does nothing if the server in use is not ours. */
export async function restartOllama(custom: string): Promise<boolean> {
  if (!stopOllama()) return false
  for (let i = 0; i < 20 && (await alive(MANAGED_URL)); i++) await new Promise((r) => setTimeout(r, 250))
  await ensureOllama(custom)
  return true
}

/** Stops only the process this app started, including its model runner. */
export function stopOllama(): boolean {
  stops++
  starting = null
  if (!child?.pid) return false
  spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
  child = null
  return true
}
