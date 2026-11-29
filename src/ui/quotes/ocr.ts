/**
 * On-device text recognition for quotes from page photos (design doc, Quotes
 * from page photos). Tesseract.js loads only the first time it's needed,
 * from files the app serves itself under `ocr/` (see scripts/ocrAssets.ts),
 * so no photo or text ever leaves the device.
 */
import type { OcrLanguage } from '@/domain/ocr'

export type OcrStage = 'loading' | 'reading'

export interface OcrProgress {
  stage: OcrStage
  /** 0–1. */
  progress: number
}

export interface OcrResult {
  text: string
  /** Mean word confidence, 0–100. */
  confidence: number
}

export interface TextReader {
  read(image: Blob | HTMLCanvasElement, onProgress?: (p: OcrProgress) => void): Promise<OcrResult>
  close(): Promise<void>
}

/** Absolute URL of a file under the app's `ocr/` folder. */
const ocrUrl = (path: string) => new URL(`${import.meta.env.BASE_URL}ocr/${path}`, window.location.href).href

/** Starts a reader for one language. Progress covers loading the core and model, then reading. */
export async function createTextReader(language: OcrLanguage, onProgress?: (p: OcrProgress) => void): Promise<TextReader> {
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  let listener = onProgress
  const worker = await createWorker(language, OEM.LSTM_ONLY, {
    workerPath: ocrUrl('worker.min.js'),
    corePath: ocrUrl('core/'),
    langPath: ocrUrl('lang'),
    workerBlobURL: false,
    logger: (m) => listener?.({ stage: m.status === 'recognizing text' ? 'reading' : 'loading', progress: m.progress }),
  })
  // A passage of a page: one or more blocks of text, laid out however the photo was cropped.
  await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '0' })
  return {
    async read(image, progress) {
      if (progress) listener = progress
      const { data } = await worker.recognize(image)
      return { text: data.text, confidence: data.confidence }
    },
    async close() {
      await worker.terminate()
    },
  }
}
