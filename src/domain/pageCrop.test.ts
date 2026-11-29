import {
  clampSelection,
  dragSelection,
  hitTest,
  initialSelection,
  initialView,
  normalizeView,
  ocrOutputSize,
  panView,
  toImage,
  toScreen,
  viewScale,
  zoomView,
} from './pageCrop'

const image = { width: 3000, height: 4000 }
const viewport = { width: 300, height: 400 }

describe('page view', () => {
  it('fits the whole photo at zoom 1 and maps points both ways', () => {
    const view = initialView(image)
    expect(viewScale(image, viewport, view)).toBeCloseTo(0.1)
    expect(toScreen(image, viewport, view, 0, 0)).toEqual({ x: 0, y: 0 })
    expect(toImage(image, viewport, view, 150, 200)).toEqual({ x: 1500, y: 2000 })
  })

  it('cannot pan at zoom 1, but can when zoomed in, and stops at the edges', () => {
    const view = initialView(image)
    expect(panView(image, viewport, view, 50, 50)).toEqual(view)
    const zoomed = zoomView(image, viewport, view, 2)
    const panned = panView(image, viewport, zoomed, 20, 0)
    expect(panned.centerX).toBeCloseTo(1500 - 20 / 0.2)
    const far = panView(image, viewport, zoomed, 10_000, 10_000)
    expect(far.centerX).toBeCloseTo(750)
    expect(far.centerY).toBeCloseTo(1000)
  })

  it('zooms towards the pointer', () => {
    const zoomed = zoomView(image, viewport, initialView(image), 2, 0, 0)
    expect(toImage(image, viewport, zoomed, 0, 0)).toEqual({ x: 0, y: 0 })
  })

  it('keeps the zoom in range and centres a photo narrower than the view', () => {
    const wide = { width: 4000, height: 1000 }
    const view = normalizeView(wide, viewport, { zoom: 99, centerX: -5, centerY: 500 })
    expect(view.zoom).toBe(6)
    expect(normalizeView(wide, viewport, { zoom: 1, centerX: 0, centerY: 0 })).toEqual({ zoom: 1, centerX: 2000, centerY: 500 })
  })
})

describe('selection', () => {
  const view = initialView(image)
  const selection = { x: 1000, y: 1000, width: 1000, height: 1000 } // screen 100–200 on both axes

  it('starts on most of the photo', () => {
    expect(initialSelection(image)).toEqual({ x: 240, y: 320, width: 2520, height: 3360 })
  })

  it('grabs corners, edges, the inside, or the photo', () => {
    expect(hitTest(image, viewport, view, selection, 100, 100)).toBe('nw')
    expect(hitTest(image, viewport, view, selection, 205, 195)).toBe('se')
    expect(hitTest(image, viewport, view, selection, 150, 98)).toBe('n')
    expect(hitTest(image, viewport, view, selection, 200, 150)).toBe('e')
    expect(hitTest(image, viewport, view, selection, 150, 150)).toBe('move')
    expect(hitTest(image, viewport, view, selection, 20, 350)).toBe('pan')
  })

  it('resizes from a handle, never past the photo or below the minimum size', () => {
    expect(dragSelection(image, selection, 'se', 200, 100, 50)).toEqual({ x: 1000, y: 1000, width: 1200, height: 1100 })
    expect(dragSelection(image, selection, 'w', -5000, 0, 50)).toEqual({ x: 0, y: 1000, width: 2000, height: 1000 })
    expect(dragSelection(image, selection, 'n', 0, 5000, 50)).toEqual({ x: 1000, y: 1950, width: 1000, height: 50 })
  })

  it('moves as a whole and stays inside the photo', () => {
    expect(dragSelection(image, selection, 'move', 5000, -5000, 50)).toEqual({ x: 2000, y: 0, width: 1000, height: 1000 })
  })

  it('is kept inside a turned photo', () => {
    expect(clampSelection({ width: 4000, height: 3000 }, { x: 240, y: 320, width: 2520, height: 3360 })).toEqual({ x: 240, y: 0, width: 2520, height: 3000 })
  })
})

describe('ocrOutputSize', () => {
  it('scales small crops up and large ones down', () => {
    expect(ocrOutputSize({ width: 400, height: 100 })).toEqual({ width: 1000, height: 250 })
    expect(ocrOutputSize({ width: 2000, height: 600 })).toEqual({ width: 2000, height: 600 })
    expect(ocrOutputSize({ width: 3000, height: 6000 })).toEqual({ width: 1500, height: 3000 })
  })
})
