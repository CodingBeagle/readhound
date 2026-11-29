/**
 * Serves and bundles the files that on-device text recognition needs, so
 * quotes from page photos work without any CDN (design doc, Quotes from page
 * photos): the Tesseract worker, its WebAssembly core (LSTM-only builds, one
 * per CPU feature level; the worker picks one) and the English and Danish
 * models. They live under `<base>ocr/`, are not precached, and are cached by
 * the service worker the first time they're used.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import type { Plugin } from 'vite'

const require = createRequire(import.meta.url)
const dir = (pkg: string) => dirname(require.resolve(`${pkg}/package.json`))

/** Published path under `ocr/` → file on disk. */
export function ocrAssets(): Record<string, string> {
  const tesseract = dir('tesseract.js')
  const core = dir('tesseract.js-core')
  return {
    'worker.min.js': join(tesseract, 'dist/worker.min.js'),
    'core/tesseract-core-lstm.wasm.js': join(core, 'tesseract-core-lstm.wasm.js'),
    'core/tesseract-core-simd-lstm.wasm.js': join(core, 'tesseract-core-simd-lstm.wasm.js'),
    'core/tesseract-core-relaxedsimd-lstm.wasm.js': join(core, 'tesseract-core-relaxedsimd-lstm.wasm.js'),
    // "best_int" models: LSTM only, the accuracy of "best" at a fraction of the size.
    'lang/eng.traineddata.gz': join(dir('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz'),
    'lang/dan.traineddata.gz': join(dir('@tesseract.js-data/dan'), '4.0.0_best_int/dan.traineddata.gz'),
  }
}

const contentType = (path: string) => (path.endsWith('.gz') ? 'application/octet-stream' : 'text/javascript')

export function ocrAssetsPlugin(): Plugin {
  let base = '/'
  return {
    name: 'readhound-ocr-assets',
    configResolved(config) {
      base = config.base
    },
    configureServer(server) {
      const files = ocrAssets()
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        const prefix = `${base}ocr/`
        const file = path.startsWith(prefix) ? files[path.slice(prefix.length)] : undefined
        if (!file) return next()
        res.setHeader('Content-Type', contentType(file))
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [path, file] of Object.entries(ocrAssets())) this.emitFile({ type: 'asset', fileName: `ocr/${path}`, source: readFileSync(file) })
    },
  }
}
