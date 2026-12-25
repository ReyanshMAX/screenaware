import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

/** "Local State" holds the key that Windows uses to unlock key.bin, so it has to move with it. */
const FILES: [from: string, to: string][] = [
  ['Local State', 'Local State'], ['settings.json', 'settings.json'], ['key.bin', 'key.bin'],
  ['workreceipt.sqlite-wal', 'screenaware.sqlite-wal'], ['workreceipt.sqlite-shm', 'screenaware.sqlite-shm'],
  ['workreceipt.sqlite', 'screenaware.sqlite']
]

/**
 * The app used to be called WorkReceipt. Moves its data over once, and removes the old folder so
 * "Delete everything" still means everything. Must run before Electron is ready.
 */
export function migrate(oldDir: string, newDir: string): boolean {
  if (!existsSync(join(oldDir, 'workreceipt.sqlite')) || existsSync(join(newDir, 'screenaware.sqlite'))) return false
  try {
    mkdirSync(newDir, { recursive: true })
    for (const [from, to] of FILES) if (existsSync(join(oldDir, from))) renameSync(join(oldDir, from), join(newDir, to))
  } catch (e) {
    console.error('could not move old data:', e instanceof Error ? e.message : e)
    return false
  }
  try { rmSync(oldDir, { recursive: true, force: true }) } catch { /* only caches are left in it */ }
  return true
}
