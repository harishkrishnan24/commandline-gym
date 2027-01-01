import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { loadContent } from './src/game/load.ts'

/** Lessons are checked and bundled at build time, so a broken lesson fails the build instead of a learner. */
function lessons(): Plugin {
  const id = 'virtual:content', root = import.meta.dirname
  return {
    name: 'lessons',
    resolveId: s => (s === id ? '\0' + id : undefined),
    load(s) { if (s === '\0' + id) return `export default ${JSON.stringify(loadContent(root))}` },
    configureServer(server) {
      server.watcher.add([resolve(root, 'tracks'), resolve(root, 'public/photos')])
      server.watcher.on('all', (_e, file) => {
        if (!file.endsWith('.yaml')) return
        const mod = server.moduleGraph.getModuleById('\0' + id)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      })
    },
  }
}

export default defineConfig({
  // Relative, so the site works at any address, including /commandline-gym/ on GitHub Pages.
  base: './',
  plugins: [react(), lessons()],
  build: { target: 'es2023', sourcemap: true },
  test: { include: ['test/**/*.test.{ts,tsx}'], environment: 'node' },
})
