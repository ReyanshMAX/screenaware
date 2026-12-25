import { resolve } from 'node:path'
import { cpSync, existsSync } from 'node:fs'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// MediaPipe's WASM ships with the app, never from a CDN.
const wasm = resolve('src/renderer/public/mediapipe/wasm')
if (!existsSync(wasm)) cpSync(resolve('node_modules/@mediapipe/tasks-vision/wasm'), wasm, { recursive: true })

const page = (n: string) => resolve(`src/renderer/${n}.html`)

export default defineConfig({
  main: {},
  // Sandboxed preloads must be CommonJS.
  preload: { build: { rollupOptions: { input: { index: resolve('src/preload/index.ts'), webcam: resolve('src/preload/webcam.ts'), trial: resolve('src/preload/trial.ts') }, output: { format: 'cjs', entryFileNames: '[name].cjs' } } } },
  renderer: {
    plugins: [react()],
    build: { rollupOptions: { input: { index: page('index'), hud: page('hud'), webcam: page('webcam'), trial: page('trial') } } }
  }
})
