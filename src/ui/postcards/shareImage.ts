import type { Postcard, PostcardPalette } from '@/domain/postcards'
import { t } from '@/i18n'
import { wrapLines } from '@/ui/wrapped/shareImage'

import { FRONT_H, FRONT_W, INK, PAPER, SCRIPT_FONT, TITLE_FONT, TITLE_INK, frontTitle, PAW_PATH, postcardMessage } from './art'

const p = t.postcards
const W = 1080
const H = 1440
const BG = '#17141f'
const MUTED = '#b9b4c4'
const CARD_W = 920
const CARD_H = (CARD_W * FRONT_H) / FRONT_W
const RIM = 18

/** An SVG element drawn as an image, after `prepare` has changed the copy. */
async function svgImage(svg: SVGSVGElement, width: number, height: number, prepare?: (clone: SVGSVGElement) => void): Promise<HTMLImageElement | undefined> {
  try {
    const clone = svg.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(width))
    clone.setAttribute('height', String(height))
    prepare?.(clone)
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

async function loadFonts(): Promise<void> {
  try {
    await Promise.all([document.fonts.load(`700 40px ${SCRIPT_FONT}`), document.fonts.load(`400 40px ${SCRIPT_FONT}`), document.fonts.load(`900 40px ${TITLE_FONT}`)])
  } catch {
    // Fallback fonts still make a postcard.
  }
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/**
 * The share image: a 1080 × 1440 PNG with both sides of the postcard, as if
 * lying on a dark table, the front a little tilted one way and the back the
 * other. The front's scene is drawn from the on-screen SVG; its words, the
 * note, the address and the postmark are drawn again here in the same fonts.
 */
export async function renderPostcardImage(card: Postcard, palette: PostcardPalette, parts: { front: SVGSVGElement; back: HTMLElement }): Promise<Blob> {
  await loadFonts()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available.')

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, W, H)
  const glows: [number, number, number, string][] = [
    [W * 0.85, 140, 560, palette.skyTop],
    [80, H * 0.6, 520, palette.stamp],
    [W * 0.7, H + 60, 560, palette.far],
  ]
  for (const [x, y, r, colour] of glows) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `${colour}66`)
    g.addColorStop(1, `${colour}00`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  const x0 = (W - CARD_W) / 2
  const card3d = (y: number, angle: number, draw: () => void | Promise<void>) => async () => {
    ctx.save()
    ctx.translate(W / 2, y + CARD_H / 2)
    ctx.rotate((angle * Math.PI) / 180)
    ctx.translate(-W / 2, -(y + CARD_H / 2))
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 40
    ctx.shadowOffsetY = 14
    ctx.fillStyle = y < H / 2 ? '#ffffff' : PAPER
    roundedRect(ctx, x0 - RIM, y - RIM, CARD_W + RIM * 2, CARD_H + RIM * 2, 14)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    await draw()
    ctx.restore()
  }

  // The front.
  const frontY = 50
  await card3d(frontY, -1.6, async () => {
    const scene = await svgImage(parts.front, FRONT_W * 2, FRONT_H * 2, (clone) => clone.querySelectorAll('[data-postcard-text]').forEach((n) => n.remove()))
    ctx.save()
    roundedRect(ctx, x0, frontY, CARD_W, CARD_H, 6)
    ctx.clip()
    if (scene) ctx.drawImage(scene, x0, frontY, CARD_W, CARD_H)
    else {
      ctx.fillStyle = palette.skyTop
      ctx.fillRect(x0, frontY, CARD_W, CARD_H)
    }
    const s = CARD_W / FRONT_W
    ctx.lineJoin = 'round'
    ctx.font = `700 ${34 * s}px ${SCRIPT_FONT}`
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 3 * s
    ctx.strokeText(p.greetings, x0 + 30 * s, frontY + 52 * s)
    ctx.fillStyle = TITLE_INK
    ctx.fillText(p.greetings, x0 + 30 * s, frontY + 52 * s)
    const { text, size } = frontTitle(card.title)
    ctx.font = `900 ${size * s}px ${TITLE_FONT}`
    ctx.strokeStyle = palette.near
    ctx.lineWidth = (size / 9) * s
    ctx.strokeText(text, x0 + 30 * s, frontY + 372 * s, CARD_W - 60 * s)
    ctx.fillText(text, x0 + 30 * s, frontY + 372 * s, CARD_W - 60 * s)
    ctx.restore()
  })()

  // The back.
  const backY = 740
  await card3d(backY, 1.2, async () => {
    const u = CARD_W / 100
    const { line, fact } = postcardMessage(card)
    ctx.fillStyle = INK
    ctx.textBaseline = 'alphabetic'
    const size = 4.5 * u
    const lh = size * 1.12
    const colX = x0 + 6 * u
    const colW = CARD_W * 0.52
    let y = backY + CARD_H * 0.07 + size
    ctx.font = `700 ${size}px ${SCRIPT_FONT}`
    ctx.fillText(p.dear, colX, y)
    ctx.font = `400 ${size}px ${SCRIPT_FONT}`
    for (const para of [line, fact]) {
      y += 1.6 * u
      for (const l of wrapLines((x) => ctx.measureText(x).width, para, colW, 5)) {
        y += lh
        ctx.fillText(l, colX, y)
      }
    }
    const bottom = backY + CARD_H * 0.93
    ctx.fillText(p.wish, colX, bottom - lh - 1.6 * u)
    ctx.font = `700 ${size}px ${SCRIPT_FONT}`
    const signed = `${p.signOff} ${t.mascot}`
    ctx.fillText(signed, colX, bottom)
    // Zico's pawprint after his name, as on screen.
    ctx.save()
    ctx.translate(colX + ctx.measureText(signed).width + 3.2 * u, bottom - size * 0.32)
    ctx.scale((5 * u) / 64, (5 * u) / 64)
    ctx.fill(new Path2D(PAW_PATH))
    ctx.restore()

    ctx.fillStyle = `${INK}40`
    ctx.fillRect(x0 + CARD_W * 0.61, backY + CARD_H * 0.08, 2, CARD_H * 0.84)

    // Address lines.
    ctx.font = `400 ${3.6 * u}px ${SCRIPT_FONT}`
    const addrX = x0 + CARD_W * 0.65
    const addrW = CARD_W * 0.29
    p.to.forEach((lineText, i, all) => {
      const ly = backY + CARD_H * 0.88 - (all.length - 1 - i) * 6.2 * u
      ctx.fillStyle = INK
      ctx.fillText(lineText, addrX, ly, addrW)
      ctx.fillStyle = `${INK}55`
      ctx.fillRect(addrX, ly + 0.8 * u, addrW, 1.5)
    })

    // Postmark and stamp, drawn from their on-screen SVGs.
    const postmark = parts.back.querySelector<SVGSVGElement>('[data-postcard-postmark]')
    const stamp = parts.back.querySelector<SVGSVGElement>('[data-postcard-stamp]')
    const pmW = 23 * u
    const pm = postmark && (await svgImage(postmark, 280, 200))
    if (pm) ctx.drawImage(pm, x0 + CARD_W * 0.63, backY + CARD_H * 0.08, pmW, (pmW * 100) / 140)
    const stW = 16 * u
    const st = stamp && (await svgImage(stamp, 200, 240))
    if (st) {
      ctx.save()
      const sx = x0 + CARD_W * 0.95 - stW
      const sy = backY + CARD_H * 0.06
      ctx.translate(sx + stW / 2, sy + stW * 0.6)
      ctx.rotate((3 * Math.PI) / 180)
      ctx.shadowColor = 'rgba(0,0,0,0.18)'
      ctx.shadowBlur = 6
      ctx.drawImage(st, -stW / 2, -stW * 0.6, stW, stW * 1.2)
      ctx.restore()
    }
  })()

  ctx.font = `600 30px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillStyle = MUTED
  ctx.fillText('readhound.app', x0, H - 24)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png'))
}
