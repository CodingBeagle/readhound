import { RotateCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { rotatedSize } from '@/domain/covers'
import {
  MIN_SELECTION_PX,
  PAGE_MAX_ZOOM,
  clampSelection,
  dragSelection,
  hitTest,
  initialSelection,
  initialView,
  normalizeView,
  panView,
  toScreen,
  viewScale,
  zoomView,
  type DragTarget,
  type PageView,
  type Rect,
  type Size,
} from '@/domain/pageCrop'
import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'
import { rotateImage, sourceSize, type ImageSource } from '@/ui/covers/image'

const q = t.pageQuotes
const KEY_STEP = 10
const CURSORS: Record<DragTarget, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  move: 'move',
  pan: 'grab',
}

export interface PageCrop {
  source: ImageSource
  selection: Rect
}

/**
 * The crop step for a page photo: the whole photo, zoomable and pannable,
 * with a box the reader drags around the passage. Corners and edges resize
 * it, dragging inside moves it, dragging outside pans the zoomed photo.
 */
export function PageCropper({ image, value, onChange }: { image: HTMLImageElement; value: PageCrop | null; onChange: (crop: PageCrop) => void }) {
  const [turns, setTurns] = useState(0)
  const [view, setView] = useState<PageView>(() => initialView(sourceSize(image)))
  const [viewport, setViewport] = useState<Size>({ width: 320, height: 420 })
  const [cursor, setCursor] = useState('grab')
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<DragTarget | null>(null)
  const pinch = useRef<number | null>(null)

  const source = value?.source ?? image
  const size = sourceSize(source)
  const selection = value?.selection

  // Start with the whole photo and most of it selected.
  useEffect(() => {
    if (!value) onChange({ source: image, selection: initialSelection(sourceSize(image)) })
  }, [image, value, onChange])

  // Fit the view to the dialog: full width, and short enough that the dialog's buttons stay on screen.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = () => setViewport({ width: Math.max(200, el.clientWidth), height: Math.round(Math.max(220, Math.min(window.innerHeight - 340, el.clientWidth * 1.35))) })
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(el)
    return () => observer?.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !selection) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    canvas.width = Math.round(viewport.width * dpr)
    canvas.height = Math.round(viewport.height * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, viewport.width, viewport.height)
    const scale = viewScale(size, viewport, view)
    const origin = toScreen(size, viewport, view, 0, 0)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, origin.x, origin.y, size.width * scale, size.height * scale)

    const a = toScreen(size, viewport, view, selection.x, selection.y)
    const w = selection.width * scale
    const h = selection.height * scale
    // Dim everything outside the selection.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
    ctx.beginPath()
    ctx.rect(0, 0, viewport.width, viewport.height)
    ctx.rect(a.x, a.y, w, h)
    ctx.fill('evenodd')
    const accent = getComputedStyle(canvas).getPropertyValue('--chart-1').trim() || '#f59e0b'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1.5
    ctx.strokeRect(a.x, a.y, w, h)
    // Corner brackets and edge bars, big enough to see under a thumb.
    ctx.strokeStyle = accent
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    const arm = Math.min(18, w / 3, h / 3)
    ctx.beginPath()
    for (const [x, y, dx, dy] of [
      [a.x, a.y, 1, 1],
      [a.x + w, a.y, -1, 1],
      [a.x, a.y + h, 1, -1],
      [a.x + w, a.y + h, -1, -1],
    ] as const) {
      ctx.moveTo(x + dx * arm, y)
      ctx.lineTo(x, y)
      ctx.lineTo(x, y + dy * arm)
    }
    const bar = Math.min(12, w / 4, h / 4)
    ctx.moveTo(a.x + w / 2 - bar, a.y)
    ctx.lineTo(a.x + w / 2 + bar, a.y)
    ctx.moveTo(a.x + w / 2 - bar, a.y + h)
    ctx.lineTo(a.x + w / 2 + bar, a.y + h)
    ctx.moveTo(a.x, a.y + h / 2 - bar)
    ctx.lineTo(a.x, a.y + h / 2 + bar)
    ctx.moveTo(a.x + w, a.y + h / 2 - bar)
    ctx.lineTo(a.x + w, a.y + h / 2 + bar)
    ctx.stroke()
  }, [source, size, selection, view, viewport])

  const scale = viewScale(size, viewport, view)
  const minSize = MIN_SELECTION_PX / scale
  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const setSelection = (next: Rect) => onChange({ source, selection: next })
  const zoomTo = (zoom: number, at?: { x: number; y: number }) => setView((cur) => zoomView(size, viewport, cur, zoom, at?.x, at?.y))

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    pinch.current = null
    drag.current = pointers.current.size === 1 && selection ? hitTest(size, viewport, view, selection, p.x, p.y) : null
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = local(e)
    const last = pointers.current.get(e.pointerId)
    if (!last) {
      if (selection) setCursor(CURSORS[hitTest(size, viewport, view, selection, p.x, p.y)])
      return
    }
    pointers.current.set(e.pointerId, p)
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      if (pinch.current) zoomTo(view.zoom * (distance / pinch.current), { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 })
      pinch.current = distance
      return
    }
    const target = drag.current
    if (!target || !selection) return
    const dx = p.x - last.x
    const dy = p.y - last.y
    if (target === 'pan') setView((cur) => panView(size, viewport, cur, dx, dy))
    else setSelection(dragSelection(size, selection, target, dx / scale, dy / scale, minSize))
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId)
    pinch.current = null
    if (pointers.current.size === 0) drag.current = null
  }

  /** Arrow keys move the box; with Shift they grow or shrink it from the bottom-right corner. */
  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] }
    const move = moves[e.key]
    if (!move || !selection) return
    e.preventDefault()
    setSelection(dragSelection(size, selection, e.shiftKey ? 'se' : 'move', move[0] / scale, move[1] / scale, minSize))
  }

  function turn() {
    const next = (turns + 1) % 4
    setTurns(next)
    const turned = rotateImage(image, next)
    const turnedSize = rotatedSize(sourceSize(image), next)
    setView(initialView(turnedSize))
    onChange({ source: turned, selection: clampSelection(turnedSize, initialSelection(turnedSize)) })
  }

  return (
    <div ref={wrapRef} className="flex w-full flex-col gap-3">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={q.preview}
        className="touch-none rounded-md bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        style={{ width: viewport.width, height: viewport.height, cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => pointers.current.size === 0 && setCursor('grab')}
        onWheel={(e) => zoomTo(view.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })}
        onKeyDown={onKeyDown}
      />
      <div className="flex w-full items-center gap-3">
        <label className="flex flex-1 items-center gap-3 text-sm font-medium">
          {t.covers.zoom}
          <input
            type="range"
            min={1}
            max={PAGE_MAX_ZOOM}
            step={0.01}
            value={view.zoom}
            onChange={(e) => setView((cur) => normalizeView(size, viewport, zoomView(size, viewport, cur, Number(e.target.value))))}
            className="h-11 flex-1 accent-[var(--chart-1)]"
          />
        </label>
        <Button variant="outline" size="icon" aria-label={t.covers.rotate} onClick={turn}>
          <RotateCw />
        </Button>
      </div>
    </div>
  )
}
