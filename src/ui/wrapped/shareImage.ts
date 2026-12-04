import type { Wrapped } from '@/domain/stats'
import { t } from '@/i18n'
import { themeConfettiColors } from '@/ui/motion/bookAddedConfetti'
import { formatNumber } from '@/ui/stats/format'

const w = t.wrapped
const W = 1080
const H = 1350
const BG = '#17141f'
const INK = '#fafaf9'
const MUTED = '#b9b4c4'
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'
const SERIF = 'Georgia, "Times New Roman", serif'

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/** Splits text into at most `maxLines` lines that fit `maxWidth`, ending in … when cut short. */
export function wrapLines(measure: (s: string) => number, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ')
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!
    if (measure(next) <= maxWidth || !line) {
      line = next
      continue
    }
    lines.push(line)
    line = words[i]!
    if (lines.length === maxLines) {
      // Out of room: the last line takes an ellipsis.
      let last = lines.pop()!
      while (last.length > 1 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1)
      lines.push(`${last.trimEnd()}…`)
      return lines
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Draws Zico from his on-screen artwork, so he wears whatever he wears right now. */
async function zicoImage(svg: SVGSVGElement | null | undefined): Promise<HTMLImageElement | undefined> {
  if (!svg) return undefined
  try {
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', '512')
    clone.setAttribute('height', '512')
    clone.style.color = INK
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }))
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  } catch {
    return undefined
  }
}

/**
 * The Wrapped card: a 1080 × 1350 PNG (a portrait social-media size) with the
 * year's headline numbers, the top genre and author, the reader type, the
 * kept quote and Zico himself, in the active theme's chart colours.
 */
export async function renderWrappedImage(data: Wrapped, zico?: SVGSVGElement | null): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available.')
  const colors = themeConfettiColors()
  const accent = colors[0]!
  const pad = 88
  const text = (value: string, x: number, y: number, size: number, color = INK, weight = 400, maxWidth = W - pad * 2) => {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.fillStyle = color
    ctx.fillText(fit(ctx, value, maxWidth), x, y)
  }

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, W, H)
  // Soft glows in the theme's colours.
  const glows: [number, number, number][] = [
    [W * 0.9, 120, 520],
    [-40, H * 0.55, 480],
    [W * 0.75, H + 40, 560],
  ]
  glows.forEach(([x, y, r], i) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `${colors[i % colors.length]}66`)
    g.addColorStop(1, `${colors[i % colors.length]}00`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  })

  const img = await zicoImage(zico)
  if (img) ctx.drawImage(img, W - pad - 330, 70, 330, 330)

  text(w.name.toUpperCase(), pad, 150, 30, accent, 700, 560)
  text(String(data.year), pad, 300, 170, INK, 800, 560)

  // Headline numbers, two by two.
  const stats: [string, string][] = [
    [formatNumber(data.books), w.books.unit(data.books)],
    [formatNumber(data.pages), w.pages.unit],
    [formatNumber(data.readingDays), w.outro.readingDays(data.readingDays)],
    [formatNumber(data.streak.length), w.streak.unit(data.streak.length)],
  ]
  stats.forEach(([value, label], i) => {
    const x = pad + (i % 2) * 460
    const y = 520 + Math.floor(i / 2) * 170
    text(value, x, y, 96, colors[i % colors.length]!, 800, 420)
    text(label, x, y + 48, 32, MUTED, 500, 420)
  })

  // Top genre and author side by side, then the reader type and the kept quote.
  let y = 850
  const half = (W - pad * 2 - 40) / 2
  const labelled = (label: string, value: string, x: number, width: number) => {
    text(label, x, y, 28, MUTED, 600, width)
    text(value, x, y + 50, 44, INK, 700, width)
  }
  const genre = data.topGenres[0]?.name
  const author = data.topAuthors[0]?.name
  if (genre) labelled(w.genre.kicker, genre, pad, author ? half : W - pad * 2)
  if (author) labelled(w.author.kicker, author, genre ? pad + half + 40 : pad, genre ? half : W - pad * 2)
  if (genre || author) y += 120
  if (data.readerType) {
    labelled(w.readerType.kicker, w.readerType.names[data.readerType], pad, W - pad * 2)
    y += 120
  }

  if (data.quote) {
    ctx.font = `italic 400 36px ${SERIF}`
    const lines = wrapLines((s) => ctx.measureText(s).width, `“${data.quote.text}”`, W - pad * 2, 2)
    ctx.fillStyle = INK
    lines.forEach((line, i) => ctx.fillText(line, pad, y + 20 + i * 48))
    text(`— ${data.quote.title}`, pad, y + 20 + lines.length * 48 + 6, 28, MUTED, 500)
  }

  text('readhound.app', pad, H - 70, 30, MUTED, 600)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png'))
}

/** Shares the image where the device supports it (phones), otherwise downloads it. */
export async function shareOrDownload(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: 'image/png' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
