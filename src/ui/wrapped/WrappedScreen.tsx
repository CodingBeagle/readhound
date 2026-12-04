import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Clock, Crown, Flame, Moon, Quote, RotateCcw, Ruler, Share2, Star, Sun, Sunrise, Sunset, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'

import { useServices } from '@/app/services'
import type { BuddyMood } from '@/domain/buddy'
import { hashOf } from '@/domain/buddy'
import { wrapped, type ReaderType, type Wrapped, type YearBook } from '@/domain/stats'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { BookCover } from '@/ui/books/BookCover'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { Button } from '@/ui/components/ui/button'
import { useStatsModel } from '@/ui/hooks/useStats'
import { CountUp } from '@/ui/motion/CountUp'
import { celebrateBookAdded } from '@/ui/motion/bookAddedConfetti'
import { formatNumber } from '@/ui/stats/format'

import { renderWrappedImage, shareOrDownload } from './shareImage'

const w = t.wrapped
const r = t.review
const dateLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' })
const monthInitial = (month: string) => monthName(month).slice(0, 1)
/** "a giraffe", "the Round Tower": common nouns take "a", names take "the". */
const withArticle = (name: string) => (/^[a-z]/.test(name) ? `a ${name}` : `the ${name}`)

const ReplayContext = createContext<() => void>(() => {})

export interface Slide {
  id: string
  /** Which chart colour (1–5) the slide glows in. */
  tone: number
  mood: BuddyMood
  zico: string
  content: ReactNode
}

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
  const slides = useMemo(() => (data ? buildSlides(data) : []), [data])
  const last = slides.length - 1
  const go = useCallback(
    (delta: number) => {
      setDirection(delta)
      setIndex((i) => Math.max(0, Math.min(last, i + delta)))
    },
    [last],
  )
  const replay = useCallback(() => {
    setDirection(-1)
    setIndex(0)
  }, [])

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
            <ReplayContext value={replay}>{slide.content}</ReplayContext>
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

/** A child that rises into place, `i` steps after the slide appears. */
function Rise({ i = 0, className, children }: { i?: number; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.12 + i * 0.14, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

function Kicker({ children }: { children: ReactNode }) {
  return (
    <Rise>
      <p className="mb-3 text-sm font-semibold tracking-widest text-muted-foreground uppercase">{children}</p>
    </Rise>
  )
}

/** The slide's big number or name, in its colour. */
function Hero({ children, i = 1, className }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <Rise i={i}>
      <h2 className={cn('title text-7xl leading-none font-extrabold tracking-tight break-words', className)} style={{ color: 'var(--tone)' }}>
        {children}
      </h2>
    </Rise>
  )
}

function Line({ children, i = 2, muted }: { children: ReactNode; i?: number; muted?: boolean }) {
  return (
    <Rise i={i}>
      <p className={cn('mt-3 text-lg', muted && 'text-base text-muted-foreground')}>{children}</p>
    </Rise>
  )
}

function buildSlides(data: Wrapped): Slide[] {
  const { year } = data
  const seed = hashOf(String(year))
  if (data.books === 0)
    return [
      {
        id: 'empty',
        tone: 1,
        mood: 'curious',
        zico: w.empty.zico,
        content: (
          <>
            <Kicker>{w.intro.kicker}</Kicker>
            <Hero className="text-5xl">{w.empty.title(year)}</Hero>
          </>
        ),
      },
    ]

  const slides: Slide[] = [
    {
      id: 'intro',
      tone: 1,
      mood: 'excited',
      zico: w.intro.zico[seed % w.intro.zico.length]!,
      content: (
        <>
          <Kicker>{w.intro.kicker}</Kicker>
          <Hero className="text-[7rem]">{year}</Hero>
          <Line>{w.intro.title(year)}</Line>
        </>
      ),
    },
    {
      id: 'books',
      tone: 2,
      mood: 'happy',
      zico: data.previousBooks === 0 ? w.books.first : data.books > data.previousBooks ? w.books.more(data.books - data.previousBooks) : data.books < data.previousBooks ? w.books.fewer : w.books.same,
      content: (
        <>
          <Kicker>{w.books.kicker}</Kicker>
          <Hero>
            <CountUp value={formatNumber(data.books)} /> <span className="text-4xl">{w.books.unit(data.books)}</span>
          </Hero>
          {data.books > data.uniqueBooks && <Line muted>{w.books.rereads(data.books - data.uniqueBooks)}</Line>}
          <CoverFan books={data.finished} />
        </>
      ),
    },
    {
      id: 'pages',
      tone: 3,
      mood: 'excited',
      zico: data.stack.times >= 1 ? w.pages.taller(withArticle(data.stack.landmark.name)) : w.pages.notQuite(withArticle(data.stack.landmark.name)),
      content: (
        <>
          <Kicker>{w.pages.kicker}</Kicker>
          <Hero>
            <CountUp value={formatNumber(data.pages)} />
          </Hero>
          <Line>
            {w.pages.unit} {w.pages.days(data.readingDays)}
          </Line>
          <Line i={3} muted>
            {w.pages.stack(formatNumber(data.stack.metres, data.stack.metres < 10 ? 1 : 0))}
          </Line>
        </>
      ),
    },
  ]

  if (data.busiestMonth)
    slides.push({
      id: 'months',
      tone: 4,
      mood: 'curious',
      zico: w.months.zico(monthName(data.busiestMonth.month)),
      content: (
        <>
          <Kicker>{w.months.kicker}</Kicker>
          <Hero className="text-5xl">{monthName(data.busiestMonth.month)}</Hero>
          <Line>{w.months.busiestPages(formatNumber(data.busiestMonth.pages))}</Line>
          <MonthBars months={data.months} busiest={data.busiestMonth.month} />
          {data.biggestDay && (
            <Line i={4} muted>
              {w.months.biggestDay(dateLabel(data.biggestDay.date), formatNumber(data.biggestDay.pages))}
            </Line>
          )}
        </>
      ),
    })

  if (data.readerType)
    slides.push({
      id: 'readerType',
      tone: 5,
      mood: data.readerType === 'nightOwl' ? 'sleepy' : 'happy',
      zico: w.readerType.zico[data.readerType],
      content: (
        <>
          <Kicker>{w.readerType.kicker}</Kicker>
          <ReaderIcon type={data.readerType} />
          <Hero i={2} className="text-5xl">
            {w.readerType.names[data.readerType]}
          </Hero>
          {data.readerTypeShare !== undefined && <Line i={3}>{w.readerType.share(Math.round(data.readerTypeShare * 100), w.readerType.hours[data.readerType])}</Line>}
          {data.favouriteWeekday !== undefined && (
            <Line i={4} muted>
              {w.readerType.weekday(t.screens.stats.weekdays[data.favouriteWeekday]!)}
            </Line>
          )}
        </>
      ),
    })

  const [topGenre, ...genres] = data.topGenres
  if (topGenre)
    slides.push({
      id: 'genre',
      tone: 1,
      mood: 'happy',
      zico: w.genre.zico(topGenre.name),
      content: (
        <>
          <Kicker>{w.genre.kicker}</Kicker>
          <Hero className="text-5xl">{topGenre.name}</Hero>
          <Line>{w.author.books(topGenre.count)}</Line>
          <RunnersUp title={w.genre.more} items={genres} />
        </>
      ),
    })

  const [topAuthor, ...authors] = data.topAuthors
  if (topAuthor)
    slides.push({
      id: 'author',
      tone: 2,
      mood: 'excited',
      zico: w.author.zico(topAuthor.name),
      content: (
        <>
          <Kicker>{w.author.kicker}</Kicker>
          <Hero className="text-5xl">{topAuthor.name}</Hero>
          <Line>{w.author.books(topAuthor.count)}</Line>
          {data.newAuthors > 0 && (
            <Line i={3} muted>
              {w.author.newAuthors(data.newAuthors)}
            </Line>
          )}
          <RunnersUp title={w.author.more} items={authors} />
        </>
      ),
    })

  if (data.longest)
    slides.push({
      id: 'sizes',
      tone: 3,
      mood: 'curious',
      zico: w.sizes.zico(formatNumber(data.longest.pages ?? 0)),
      content: (
        <>
          <Kicker>{w.sizes.kicker}</Kicker>
          <Highlight i={1} icon={<Ruler />} label={r.longest} book={data.longest} detail={r.pages(formatNumber(data.longest.pages ?? 0))} />
          {data.shortest && data.shortest.entryId !== data.longest.entryId && (
            <Highlight i={2} icon={<Ruler />} label={r.shortest} book={data.shortest} detail={r.pages(formatNumber(data.shortest.pages ?? 0))} />
          )}
        </>
      ),
    })

  if (data.fastest || data.highestRated)
    slides.push({
      id: 'bests',
      tone: 4,
      mood: 'excited',
      zico: w.bests.zico,
      content: (
        <>
          <Kicker>{w.bests.kicker}</Kicker>
          {data.fastest && <Highlight i={1} icon={<Clock />} label={r.fastest} book={data.fastest} detail={r.inDays(data.fastest.days)} />}
          {data.highestRated && <Highlight i={2} icon={<Crown />} label={r.highestRated} book={data.highestRated} detail={<Stars rating={data.highestRated.rating ?? 0} />} />}
        </>
      ),
    })

  if (data.streak.length > 1)
    slides.push({
      id: 'streak',
      tone: 5,
      mood: 'excited',
      zico: w.streak.zico(data.streak.length),
      content: (
        <>
          <Kicker>{w.streak.kicker}</Kicker>
          <Hero className="flex items-center gap-3">
            <Flame aria-hidden className="animate-flicker size-16" />
            <CountUp value={String(data.streak.length)} />
          </Hero>
          <Line>{w.streak.unit(data.streak.length)}</Line>
          <Line i={3} muted>
            {r.streakRange(dateLabel(data.streak.from!), dateLabel(data.streak.to!))}
          </Line>
        </>
      ),
    })

  if (data.quote)
    slides.push({
      id: 'quote',
      tone: 1,
      mood: 'happy',
      zico: w.quote.zico,
      content: (
        <>
          <Kicker>{w.quote.kicker}</Kicker>
          <Rise i={1}>
            <figure data-testid="wrapped-quote" className="m-0">
              <Quote aria-hidden className="mb-2 size-10" style={{ color: 'var(--tone)' }} />
              <blockquote className="font-display line-clamp-[8] text-2xl leading-snug italic">{data.quote.text}</blockquote>
              <figcaption className="mt-3 text-sm text-muted-foreground">
                — {data.quote.title}
                {data.quote.authors.length > 0 && `, ${data.quote.authors.join(', ')}`}
                {data.quote.page !== undefined && ` (${w.quote.page(data.quote.page)})`}
              </figcaption>
            </figure>
          </Rise>
          <Line i={2} muted>
            {w.quote.count(data.quotes)}
          </Line>
        </>
      ),
    })

  if (data.first && data.last && data.first.entryId !== data.last.entryId)
    slides.push({
      id: 'firstlast',
      tone: 2,
      mood: 'happy',
      zico: w.firstLast.zico,
      content: (
        <>
          <Kicker>{w.firstLast.kicker}</Kicker>
          <Highlight i={1} label={r.first} book={data.first} detail={r.finishedOn(dateLabel(data.first.endedOn))} />
          <Highlight i={2} label={r.last} book={data.last} detail={r.finishedOn(dateLabel(data.last.endedOn))} />
        </>
      ),
    })

  slides.push({ id: 'outro', tone: 3, mood: 'excited', zico: w.outro.zico, content: <Outro data={data} /> })
  return slides
}

/** Up to seven covers of the year's books, fanned out like a hand of cards. */
function CoverFan({ books }: { books: YearBook[] }) {
  const reduce = useReducedMotion()
  const shown = books.slice(-7)
  const mid = (shown.length - 1) / 2
  return (
    <div aria-hidden className="relative mt-8 flex h-40 justify-center">
      {shown.map((book, i) => (
        <motion.div
          key={`${book.entryId}:${book.endedOn}`}
          className="-mx-3 w-16 origin-bottom drop-shadow-md first:ml-0 last:mr-0"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 80, rotate: 0 }}
          animate={{ opacity: 1, y: Math.abs(i - mid) * 5, rotate: (i - mid) * 6 }}
          transition={{ type: 'spring', stiffness: 220, damping: 20, delay: 0.4 + i * 0.07 }}
        >
          <BookCover url={book.coverUrl} title={book.title} className="w-16 ring-2 ring-background" />
        </motion.div>
      ))}
    </div>
  )
}

/** Twelve bars of pages per month; the busiest one in full colour. */
function MonthBars({ months, busiest }: { months: Wrapped['months']; busiest: string }) {
  const reduce = useReducedMotion()
  const max = Math.max(1, ...months.map((m) => m.pages))
  return (
    <figure className="mt-6" role="img" aria-label={`${w.months.chart}: ${months.map((m) => `${monthName(m.month)} ${formatNumber(m.pages)}`).join(', ')}`}>
      <div className="flex h-32 items-end gap-1.5">
        {months.map((m, i) => (
          <motion.span
            key={m.month}
            className="flex-1 origin-bottom rounded-t-md"
            style={{
              height: `${Math.max(3, (m.pages / max) * 100)}%`,
              background: m.month === busiest ? 'var(--tone)' : 'color-mix(in oklab, var(--tone) 35%, transparent)',
            }}
            initial={reduce ? false : { scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.5, delay: 0.3 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </div>
      <div aria-hidden className="mt-1 flex gap-1.5 text-center text-[0.7rem] text-muted-foreground">
        {months.map((m) => (
          <span key={m.month} className={cn('flex-1', m.month === busiest && 'font-bold text-foreground')}>
            {monthInitial(m.month)}
          </span>
        ))}
      </div>
    </figure>
  )
}

const READER_ICONS: Record<ReaderType, typeof Sun> = { earlyBird: Sunrise, daytime: Sun, evening: Sunset, nightOwl: Moon }

function ReaderIcon({ type }: { type: ReaderType }) {
  const reduce = useReducedMotion()
  const Icon = READER_ICONS[type]
  return (
    <motion.span
      aria-hidden
      className="mb-5 grid size-24 place-items-center rounded-full"
      style={{ background: 'color-mix(in oklab, var(--tone) 22%, transparent)', color: 'var(--tone)' }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -90 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 14, delay: 0.2 }}
    >
      <Icon className="size-12" />
    </motion.span>
  )
}

function RunnersUp({ title, items }: { title: string; items: { name: string; count: number }[] }) {
  if (items.length === 0) return null
  return (
    <Rise i={4} className="mt-8">
      <p className="mb-2 text-xs font-semibold tracking-widest text-muted-foreground uppercase">{title}</p>
      <ol className="flex flex-col gap-1.5">
        {items.map((item, i) => (
          <li key={item.name} className="flex items-baseline gap-3">
            <span className="w-5 font-bold tabular-nums" style={{ color: 'var(--tone)' }}>
              {i + 2}
            </span>
            <span className="flex-1 font-semibold">{item.name}</span>
            <span className="text-sm text-muted-foreground tabular-nums">{item.count}</span>
          </li>
        ))}
      </ol>
    </Rise>
  )
}

function Highlight({ i, icon, label, book, detail }: { i: number; icon?: ReactNode; label: string; book: YearBook; detail: ReactNode }) {
  return (
    <Rise i={i} className="mb-6 flex gap-4">
      <BookCover url={book.coverUrl} title={book.title} className="w-20 shadow-md" />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground [&_svg]:size-4">
          {icon}
          {label}
        </p>
        <p className="title text-xl leading-snug font-semibold">{book.title}</p>
        <p className="text-sm text-muted-foreground">{book.authors.join(', ')}</p>
        <p className="mt-1 font-semibold" style={{ color: 'var(--tone)' }}>
          {detail}
        </p>
      </div>
    </Rise>
  )
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} / 5`}>
      {Array.from({ length: Math.floor(rating) }, (_, i) => (
        <Star key={i} aria-hidden className="size-4 fill-current" />
      ))}
      {rating % 1 ? '½' : ''}
    </span>
  )
}

function Outro({ data }: { data: Wrapped }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const tiles: [string, string][] = [
    [formatNumber(data.books), w.books.unit(data.books)],
    [formatNumber(data.pages), w.pages.unit],
    [formatNumber(data.readingDays), w.outro.readingDays(data.readingDays)],
    [formatNumber(data.streak.length), w.streak.unit(data.streak.length)],
  ]
  return (
    <>
      <Kicker>{w.outro.kicker}</Kicker>
      <Hero className="text-5xl">{w.outro.title(data.year)}</Hero>
      <Rise i={2} className="mt-6 grid grid-cols-2 gap-3">
        {tiles.map(([value, label], i) => (
          <div key={label} className="rounded-2xl border border-border bg-card/80 p-3 shadow-sm">
            <p className="title text-3xl font-extrabold" style={{ color: `var(--chart-${i + 1})` }}>
              {value}
            </p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </Rise>
      <Rise i={3} className="mt-6 flex flex-wrap gap-2">
        <Button
          size="lg"
          disabled={state === 'busy'}
          onClick={async () => {
            setState('busy')
            try {
              const zico = document.querySelector<SVGSVGElement>('[data-testid="wrapped-zico"] svg')
              await shareOrDownload(await renderWrappedImage(data, zico), `readhound-wrapped-${data.year}.png`)
              setState('done')
            } catch {
              setState('idle')
            }
          }}
        >
          <Share2 />
          {state === 'busy' ? w.sharing : w.share}
        </Button>
        <ReplayButton />
      </Rise>
      <p className="mt-2 text-sm text-muted-foreground">{w.shareHint}</p>
      <p role="status" className="mt-1 text-sm text-muted-foreground">
        {state === 'done' ? w.shared : ''}
      </p>
    </>
  )
}

/** Starts the story over from the first slide. */
function ReplayButton() {
  const replay = useContext(ReplayContext)
  return (
    <Button size="lg" variant="outline" onClick={replay}>
      <RotateCcw />
      {w.replay}
    </Button>
  )
}
