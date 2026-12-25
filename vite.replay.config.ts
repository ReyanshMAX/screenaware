import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({ root: 'replay', base: './', plugins: [react()], publicDir: 'public', build: { outDir: '../dist-replay', emptyOutDir: true } })
