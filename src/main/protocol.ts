import { net, protocol } from 'electron'
import { join, normalize, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export const ORIGIN = 'app://workreceipt'
const root = join(import.meta.dirname, '../renderer')

export function registerScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

export function serveApp(): void {
  protocol.handle('app', (req) => {
    const file = normalize(join(root, decodeURIComponent(new URL(req.url).pathname)))
    if (!file.startsWith(root + sep)) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
}

export const pageUrl = (name: string): string => {
  const dev = process.env['ELECTRON_RENDERER_URL']
  return dev ? `${dev}/${name}.html` : `${ORIGIN}/${name}.html`
}
