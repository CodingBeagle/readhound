/**
 * The crop step for quotes from page photos (design doc, Quotes from page
 * photos). Unlike cover photos the frame has no fixed shape: the reader
 * draws a box around the passage on a photo they can zoom and pan. These are
 * the pure maths behind it; positions are in image pixels unless noted.
 */
import type { Rect, Size } from './covers'

export type { Rect, Size }

/** Zoom range, relative to the whole photo fitting the view. */
export const PAGE_MAX_ZOOM = 6
/** The selection is never smaller than this many screen pixels on either side. */
export const MIN_SELECTION_PX = 32
/** How close (screen pixels) a finger or pointer must be to grab a corner or edge. */
export const HANDLE_REACH_PX = 22

/** How the photo sits in the view: zoom ≥ 1 and the image point shown in the view's centre. */
export interface PageView {
  zoom: number
  centerX: number
  centerY: number
}

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
/** What a drag does: resize from a handle, move the selection, or pan the photo. */
export type DragTarget = Handle | 'move' | 'pan'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function initialView(image: Size): PageView {
  return { zoom: 1, centerX: image.width / 2, centerY: image.height / 2 }
}

/** The starting selection: most of the photo, so a tight photo of a passage needs no adjusting. */
export function initialSelection(image: Size): Rect {
  const insetX = image.width * 0.08
  const insetY = image.height * 0.08
  return { x: insetX, y: insetY, width: image.width - 2 * insetX, height: image.height - 2 * insetY }
}

/** Screen pixels per image pixel. */
export function viewScale(image: Size, viewport: Size, view: PageView): number {
  return Math.min(viewport.width / image.width, viewport.height / image.height) * clamp(view.zoom, 1, PAGE_MAX_ZOOM)
}

/** Keeps the zoom in range and the photo filling as much of the view as it can. */
export function normalizeView(image: Size, viewport: Size, view: PageView): PageView {
  const zoom = clamp(view.zoom, 1, PAGE_MAX_ZOOM)
  const scale = viewScale(image, viewport, { ...view, zoom })
  const halfW = viewport.width / scale / 2
  const halfH = viewport.height / scale / 2
  const centerX = halfW * 2 >= image.width ? image.width / 2 : clamp(view.centerX, halfW, image.width - halfW)
  const centerY = halfH * 2 >= image.height ? image.height / 2 : clamp(view.centerY, halfH, image.height - halfH)
  return { zoom, centerX, centerY }
}

/** An image point on screen (view pixels). */
export function toScreen(image: Size, viewport: Size, view: PageView, x: number, y: number): { x: number; y: number } {
  const scale = viewScale(image, viewport, view)
  return { x: (x - view.centerX) * scale + viewport.width / 2, y: (y - view.centerY) * scale + viewport.height / 2 }
}

/** A screen point (view pixels) in image pixels. */
export function toImage(image: Size, viewport: Size, view: PageView, x: number, y: number): { x: number; y: number } {
  const scale = viewScale(image, viewport, view)
  return { x: (x - viewport.width / 2) / scale + view.centerX, y: (y - viewport.height / 2) / scale + view.centerY }
}

/** Dragging the photo by (dx, dy) screen pixels moves it under the view. */
export function panView(image: Size, viewport: Size, view: PageView, dx: number, dy: number): PageView {
  const scale = viewScale(image, viewport, view)
  return normalizeView(image, viewport, { ...view, centerX: view.centerX - dx / scale, centerY: view.centerY - dy / scale })
}

/**
 * Zooms while keeping the image point under (screenX, screenY) where it is,
 * so pinching or scrolling zooms towards the fingers or the pointer.
 */
export function zoomView(image: Size, viewport: Size, view: PageView, zoom: number, screenX = viewport.width / 2, screenY = viewport.height / 2): PageView {
  const anchor = toImage(image, viewport, view, screenX, screenY)
  const next = { ...view, zoom: clamp(zoom, 1, PAGE_MAX_ZOOM) }
  const scale = viewScale(image, viewport, next)
  return normalizeView(image, viewport, {
    ...next,
    centerX: anchor.x - (screenX - viewport.width / 2) / scale,
    centerY: anchor.y - (screenY - viewport.height / 2) / scale,
  })
}

/** What a press at (screenX, screenY) grabs: the nearest corner or edge in reach, the inside of the selection, or else the photo. */
export function hitTest(image: Size, viewport: Size, view: PageView, selection: Rect, screenX: number, screenY: number): DragTarget {
  const a = toScreen(image, viewport, view, selection.x, selection.y)
  const b = toScreen(image, viewport, view, selection.x + selection.width, selection.y + selection.height)
  const near = (v: number, target: number) => Math.abs(v - target) <= HANDLE_REACH_PX
  const withinX = screenX >= a.x - HANDLE_REACH_PX && screenX <= b.x + HANDLE_REACH_PX
  const withinY = screenY >= a.y - HANDLE_REACH_PX && screenY <= b.y + HANDLE_REACH_PX
  if (withinX && withinY) {
    // Prefer the closer side, so a small selection can still be resized from either side.
    const west = near(screenX, a.x) && Math.abs(screenX - a.x) <= Math.abs(screenX - b.x)
    const east = near(screenX, b.x) && !west
    const north = near(screenY, a.y) && Math.abs(screenY - a.y) <= Math.abs(screenY - b.y)
    const south = near(screenY, b.y) && !north
    const vertical = north ? 'n' : south ? 's' : ''
    const horizontal = west ? 'w' : east ? 'e' : ''
    if (vertical || horizontal) return (vertical + horizontal) as Handle
  }
  if (screenX > a.x && screenX < b.x && screenY > a.y && screenY < b.y) return 'move'
  return 'pan'
}

/**
 * Applies a drag of (dx, dy) image pixels to the selection: a handle moves
 * its sides, 'move' moves the whole box. The result stays inside the photo
 * and at least `minSize` image pixels on each side.
 */
export function dragSelection(image: Size, selection: Rect, target: Handle | 'move', dx: number, dy: number, minSize: number): Rect {
  const min = Math.min(minSize, image.width, image.height)
  if (target === 'move') {
    return {
      ...selection,
      x: clamp(selection.x + dx, 0, image.width - selection.width),
      y: clamp(selection.y + dy, 0, image.height - selection.height),
    }
  }
  let left = selection.x
  let top = selection.y
  let right = selection.x + selection.width
  let bottom = selection.y + selection.height
  if (target.includes('w')) left = clamp(left + dx, 0, right - min)
  if (target.includes('e')) right = clamp(right + dx, left + min, image.width)
  if (target.includes('n')) top = clamp(top + dy, 0, bottom - min)
  if (target.includes('s')) bottom = clamp(bottom + dy, top + min, image.height)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The selection, kept inside a (possibly turned) photo. */
export function clampSelection(image: Size, selection: Rect): Rect {
  const width = Math.min(selection.width, image.width)
  const height = Math.min(selection.height, image.height)
  return { x: clamp(selection.x, 0, image.width - width), y: clamp(selection.y, 0, image.height - height), width, height }
}

/** Text reads best at this width or more; smaller crops are scaled up (at most OCR_MAX_UPSCALE times). */
export const OCR_TARGET_WIDTH = 1600
export const OCR_MAX_UPSCALE = 2.5
/** Larger crops are scaled down to this many pixels on the long side, to keep reading fast. */
export const OCR_MAX_SIDE = 3000

/** The size the selection is drawn at for text recognition. */
export function ocrOutputSize(selection: Size): Size {
  let factor = selection.width < OCR_TARGET_WIDTH ? Math.min(OCR_MAX_UPSCALE, OCR_TARGET_WIDTH / selection.width) : 1
  const longSide = Math.max(selection.width, selection.height) * factor
  if (longSide > OCR_MAX_SIDE) factor *= OCR_MAX_SIDE / longSide
  return { width: Math.max(1, Math.round(selection.width * factor)), height: Math.max(1, Math.round(selection.height * factor)) }
}
