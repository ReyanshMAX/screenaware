import { desktopCapturer, nativeImage, screen, type NativeImage, type Rectangle } from 'electron'
import { activeWindow } from 'get-windows'
import { createHash } from 'node:crypto'

/** Our own status window, when it is allowed to show up in recordings. Painted over, so we never read ourselves. */
export const overlay = { rect: (): Rectangle | null => null }

export interface ActiveWin {
  id: number
  app: string
  title: string
  processId: number
  path: string
  /** Physical pixels, as Windows reports them. */
  bounds: Rectangle
}

export async function getActiveWindow(): Promise<ActiveWin | null> {
  const w = await activeWindow()
  if (!w) return null
  return {
    id: w.id,
    app: w.owner.name,
    title: w.title,
    processId: w.owner.processId,
    path: w.owner.path,
    bounds: w.bounds
  }
}

/** Captures the display holding the window at full resolution, cropped to the window. */
export async function captureWindow(win: ActiveWin): Promise<NativeImage | null> {
  const dip = screen.screenToDipRect(null, win.bounds)
  const display = screen.getDisplayMatching(dip)
  const s = display.scaleFactor
  const full = { width: Math.round(display.size.width * s), height: Math.round(display.size.height * s) }
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: full })
  const src = sources.find((x) => x.display_id === String(display.id)) ?? (sources.length === 1 ? sources[0] : undefined)
  if (!src || src.thumbnail.isEmpty()) return null

  const got = src.thumbnail.getSize()
  const k = got.width / display.size.width
  const x0 = Math.max(0, Math.round((dip.x - display.bounds.x) * k))
  const y0 = Math.max(0, Math.round((dip.y - display.bounds.y) * k))
  const x1 = Math.min(got.width, Math.round((dip.x - display.bounds.x + dip.width) * k))
  const y1 = Math.min(got.height, Math.round((dip.y - display.bounds.y + dip.height) * k))
  if (x1 - x0 < 50 || y1 - y0 < 50) return null
  const img = src.thumbnail.crop({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 })
  const o = overlay.rect()
  return o ? paintOver(img, Math.round((o.x - display.bounds.x) * k) - x0, Math.round((o.y - display.bounds.y) * k) - y0, Math.round(o.width * k), Math.round(o.height * k)) : img
}

function paintOver(img: NativeImage, x: number, y: number, w: number, h: number): NativeImage {
  const s = img.getSize(), l = Math.max(0, x), r = Math.min(s.width, x + w), t = Math.max(0, y), b = Math.min(s.height, y + h)
  if (l >= r || t >= b) return img
  const px = Buffer.from(img.toBitmap())
  for (let row = t; row < b; row++) px.fill(0x80, (row * s.width + l) * 4, (row * s.width + r) * 4)
  return nativeImage.createFromBitmap(px, s)
}

const GW = 32
const GH = 20
/** Small greyscale signature. Insensitive to a caret or clock, sensitive to edited text. */
export function signature(img: NativeImage): Uint8Array {
  const b = img.resize({ width: GW * 4, height: GH * 4, quality: 'good' }).toBitmap()
  const out = new Uint8Array(GW * 4 * GH * 4)
  for (let i = 0; i < out.length; i++) out[i] = (b[i * 4]! + b[i * 4 + 1]! * 2 + b[i * 4 + 2]!) >> 2
  return out
}

/** Fraction of signature cells that moved by more than a few grey levels. */
export function changedFraction(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return 1
  let n = 0
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 6) n++
  return n / a.length
}

export const shortHash = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 8)
