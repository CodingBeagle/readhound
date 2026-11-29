/** Browser-side image work for quotes from page photos (design doc, Quotes from page photos). */
import { ocrOutputSize, type Rect } from '@/domain/pageCrop'
import type { ImageSource } from '@/ui/covers/image'

/**
 * Draws the selected passage for text recognition: scaled to a size
 * Tesseract reads well, in greys, with the levels stretched so faint print
 * on cream or yellowed paper comes out dark on white.
 */
export function renderForOcr(source: ImageSource, selection: Rect): HTMLCanvasElement {
  const size = ocrOutputSize(selection)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return canvas
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size.width, size.height)
  ctx.drawImage(source, selection.x, selection.y, selection.width, selection.height, 0, 0, size.width, size.height)
  const pixels = ctx.getImageData(0, 0, size.width, size.height)
  stretchGreys(pixels.data)
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

/** Greyscale, then maps the 2nd–98th percentile of brightness to black–white. Exported for tests. */
export function stretchGreys(data: Uint8ClampedArray) {
  const histogram = new Uint32Array(256)
  for (let i = 0; i < data.length; i += 4) {
    const grey = Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!)
    data[i] = grey
    histogram[grey]!++
  }
  const total = data.length / 4
  const percentile = (p: number) => {
    let count = 0
    for (let v = 0; v < 256; v++) {
      count += histogram[v]!
      if (count >= total * p) return v
    }
    return 255
  }
  const low = percentile(0.02)
  const high = percentile(0.98)
  const range = Math.max(1, high - low)
  for (let i = 0; i < data.length; i += 4) {
    const v = high - low < 24 ? data[i]! : ((data[i]! - low) * 255) / range
    data[i] = data[i + 1] = data[i + 2] = v
    data[i + 3] = 255
  }
}
