import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useParams } from 'react-router'

import { useServices } from '@/app/services'
import { hashOf } from '@/domain/buddy'
import { wrapped } from '@/domain/stats'
import { t } from '@/i18n'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { Button } from '@/ui/components/ui/button'
import { useStatsModel } from '@/ui/hooks/useStats'
import { celebrateBookAdded } from '@/ui/motion/bookAddedConfetti'

import { buildSlides, type Slide } from './slides'

const w = t.wrapped
const r = t.review

/**
 * Zico's Wrapped (design doc, Zico's Wrapped): the reading year as a story of
 * full-screen slides, hosted by Zico. Tap the right side (or swipe left, or
 * press →) for the next slide and the left side to go back. The last slide
 * shares a picture of the year. Colours follow the active theme.
 */
export function WrappedScreen() {
  const { year: yearParam = '' } = useParams()
  const year = Number(yearParam)
  const model = useStatsModel()
  const { db } = useServices()
  const notes = useLiveQuery(() => db.notes.toArray(), [db])
  const navigate = useNavigate()
  const reduce = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const close = () => navigate('/stats', { replace: true })

  const data = useMemo(() => (model && notes ? wrapped(model, year, notes) : undefined), [model, notes, year])
  const replay = useCallback(() => {
    setDirection(-1)
    setIndex(0)
  }, [])
  const slides = useMemo(() => (data ? buildSlides(data, replay) : []), [data, replay])
  
  const last = slides.length - 1
  const go = useCallback(
    (delta: number) => {
      setDirection(delta)
      setIndex((i) => Math.max(0, Math.min(last, i + delta)))
    },
    [last],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'Escape') navigate('/stats', { replace: true })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, navigate])

  const slide = slides[Math.min(index, Math.max(last, 0))]
  // The last slide pops some confetti, once per visit to it.
  useEffect(() => {
    if (slide?.id === 'outro') void celebrateBookAdded()
  }, [slide?.id])

  // Swipes on touch screens, taps on either side everywhere.
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointer.current
    pointer.current = null
    if (!start || (e.target as Element).closest('button, a, [data-no-tap]')) return
    const dx = e.clientX - start.x
    if (Math.abs(dx) > 50) return go(dx < 0 ? 1 : -1)
    if (Math.abs(dx) < 10 && Math.abs(e.clientY - start.y) < 10) go(e.clientX < e.currentTarget.clientWidth / 3 ? -1 : 1)
  }

  if (!data || !slide) return null
  const tone = `var(--chart-${slide.tone})`

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={w.title(year)}
      data-testid="wrapped"
      data-slide={slide.id}
      className="wrapped fixed inset-0 z-30 flex touch-pan-y flex-col overflow-hidden bg-background text-foreground select-none"
      style={{ '--tone': tone } as CSSProperties}
      onPointerDown={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={onPointerUp}
    >
      <Glow tone={tone} seed={slide.id} still={!!reduce} />

      <div className="relative flex items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex flex-1 gap-1" aria-hidden>
          {slides.map((s, i) => (
            <span key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/15">
              <span
                className="block h-full rounded-full transition-[width] duration-500"
                style={{ width: i <= index ? '100%' : '0%', background: 'var(--tone)' }}
              />
            </span>
          ))}
        </div>
        <Button variant="ghost" size="icon" aria-label={r.close} onClick={close}>
          <X />
        </Button>
      </div>

      <div className="relative mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-y-auto px-6 py-4" aria-live="polite">
        <p className="sr-only">{w.progress(index + 1, slides.length)}</p>
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.section
            key={slide.id}
            className="my-auto flex flex-col"
            custom={direction}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 40 * direction }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -40 * direction }}
            transition={{ duration: 0.25 }}
          >
            {slide.content}
          </motion.section>
        </AnimatePresence>
      </div>

      <ZicoHost slide={slide} still={!!reduce} />

      <div className="relative mx-auto flex w-full max-w-md items-center justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Button variant="ghost" onClick={() => go(-1)} disabled={index === 0}>
          <ChevronLeft />
          {r.previous}
        </Button>
        <p className="text-xs text-muted-foreground tabular-nums" aria-hidden>
          {index + 1} / {slides.length}
        </p>
        {index < last ? (
          <Button onClick={() => go(1)}>
            {r.next}
            <ChevronRight />
          </Button>
        ) : (
          <Button variant="ghost" onClick={close}>
            {r.close}
          </Button>
        )}
      </div>
    </div>
  )
}

/** Two slow, blurred blobs in the slide's colour behind everything. */
function Glow({ tone, seed, still }: { tone: string; seed: string; still: boolean }) {
  const h = hashOf(seed)
  const blob = (size: string, x: number, y: number, delay: number) => (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute rounded-full blur-3xl"
      style={{ width: size, height: size, background: `color-mix(in oklab, ${tone} 38%, transparent)` }}
      initial={false}
      animate={{ left: `${x}%`, top: `${y}%`, scale: still ? 1 : [1, 1.12, 1] }}
      transition={{ left: { duration: 0.9 }, top: { duration: 0.9 }, scale: { duration: 6, repeat: Infinity, delay } }}
    />
  )
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {blob('70vmax', -30 + (h % 30), -35 + ((h >> 3) % 20), 0)}
      {blob('55vmax', 40 + ((h >> 5) % 25), 45 + ((h >> 7) % 20), 2)}
    </div>
  )
}

/** Zico at the bottom of every slide, with something to say about it. */
function ZicoHost({ slide, still }: { slide: Slide; still: boolean }) {
  return (
    <div className="relative mx-auto flex w-full max-w-md items-end gap-2 px-4 pb-2" data-testid="wrapped-zico">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={slide.id}
          className="flex w-full items-end gap-2"
          initial={still ? { opacity: 0 } : { opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={still ? { opacity: 0 } : { opacity: 0, y: 20 }}
          transition={still ? { duration: 0.2 } : { type: 'spring', stiffness: 260, damping: 18, delay: 0.25 }}
        >
          <BuddyArt mood={slide.mood} cheer={slide.mood === 'excited'} className="size-24 shrink-0" />
          <figure className="relative mb-6 min-w-0 flex-1 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-sm font-medium shadow-sm">
            <span aria-hidden className="absolute bottom-3 -left-1.5 size-3 rotate-45 border-b border-l border-border bg-card" />
            <figcaption className="sr-only">{w.zicoSays}</figcaption>
            <p data-testid="wrapped-zico-line">{slide.zico}</p>
          </figure>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
