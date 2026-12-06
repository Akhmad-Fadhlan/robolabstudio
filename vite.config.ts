import { defineConfig, type Plugin } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

function robolabAssistantMiddleware(req: any, res: any, next: any) {
  const url = req.url || ''
  if (!url.startsWith('/api/assistant')) return next()

  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  let raw = ''
  req.on('data', (chunk: Buffer | string) => { raw += chunk })
  req.on('end', async () => {
    try {
      const parsed = raw ? JSON.parse(raw) : {}
      const resolved = require.resolve('./server/assistant-handler.cjs')
      delete require.cache[resolved]
      const { handleAssistantRequest } = require('./server/assistant-handler.cjs')
      const result = await handleAssistantRequest(parsed, req.headers.authorization || '')
      res.writeHead(result.status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result.json))
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Invalid JSON request' }))
    }
  })
}

function robolabCompilerPlugin() {
  return {
    name: 'robolab-cloud-compiler',
    configureServer(server: any) {
      server.middlewares.use(robolabAssistantMiddleware)
      try {
        const resolved = require.resolve('./server/compile-server.cjs')
        delete require.cache[resolved]
        const compilerServer = require('./server/compile-server.cjs')
        server.middlewares.use((req: any, res: any, next: any) => {
          if (!req.url || !req.url.startsWith('/api/') || req.url.startsWith('/api/assistant')) {
            return next()
          }
          const freshResolved = require.resolve('./server/compile-server.cjs')
          if (!(globalThis as any).__robolabActiveCompilePromise) {
            delete require.cache[freshResolved]
          }
          const freshServer = require('./server/compile-server.cjs')
          return freshServer.createApiMiddleware()(req, res, next)
        })
        compilerServer.startCompileServer(3001)
      } catch (err) {
        console.warn('[RoboLab Compiler Plugin] Failed to initialize:', err)
      }
    },
    configurePreviewServer(server: any) {
      server.middlewares.use(robolabAssistantMiddleware)
      try {
        const resolved = require.resolve('./server/compile-server.cjs')
        delete require.cache[resolved]
        const compilerServer = require('./server/compile-server.cjs')
        server.middlewares.use((req: any, res: any, next: any) => {
          if (req.url && req.url.startsWith('/api/assistant')) return next()
          return compilerServer.createApiMiddleware()(req, res, next)
        })
        compilerServer.startCompileServer(3001)
      } catch (err) {
        console.warn('[RoboLab Compiler Plugin] Failed to initialize in preview:', err)
      }
    },
  }
}

function verifyProductionAssets(): Plugin {
  return {
    name: 'robolab-verify-production-assets',
    apply: 'build',
    enforce: 'post',
    writeBundle({ dir }) {
      if (!dir) return

      const unexpected = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .filter(entry => {
          if (/\.(?:map|tsx?|jsx)$/i.test(entry.name) || /^\.env(?:\.|$)/i.test(entry.name)) return true
          if (!/\.(?:[cm]?js|css)$/i.test(entry.name)) return false

          const content = readFileSync(join(entry.parentPath, entry.name), 'utf8')
          return /(?:\n\s*\/\/[#@]\s*sourceMappingURL=|\/\*[#@]\s*sourceMappingURL=)[^\n]+\s*$/.test(content)
        })
        .map(entry => join(entry.parentPath, entry.name))

      if (unexpected.length) {
        this.error(`Build contains source files, environment files, or sourcemaps:\n${unexpected.join('\n')}`)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    robolabCompilerPlugin(),
    verifyProductionAssets(),
    react(),
    // @ts-ignore
    tailwindcss(),
  ],
  base: './', // Relative paths for Electron
  optimizeDeps: {
    include: ['react', 'react-dom', 'lucide-react', 'framer-motion', 'blockly', 'monaco-editor'],
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {},
  build: {
    minify: true,
    sourcemap: false,
    cssMinify: true
  }
})
