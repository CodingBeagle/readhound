import { BarChart3, BookOpen, Camera, Check, Download, Flame, Gift, Library, Lock, Play, ScanBarcode, Search, Smartphone, Sparkles, Target, Trophy, Upload, WifiOff, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'

import { NO_CLOTHES, resolveLook, WARDROBE, WARDROBE_SLOTS, type WardrobeChoice, type WardrobeSlot } from '@/domain/wardrobe'
import { currentFeedbackUrl } from '@/lib/feedback'
import { cn } from '@/lib/utils'
import { HoundLogo } from '@/ui/brand/HoundLogo'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { playBark, primeBarkAudio } from '@/ui/motion/bookAddedBark'
import { FestiveScope } from '@/ui/season/season'
import { Snowfall } from '@/ui/season/Snowfall'

import { landing as l } from './copy'
import { landingFestive } from './festive'
import { StoryBubble } from './StoryNote'

const base = import.meta.env.BASE_URL
const APP_URL = base

/** Starts demo mode straight away (see DemoScreen) and opens `to`, or Home. */
function demoUrl(to?: string): string {
  return `${base}demo?start=1${to ? `&to=${encodeURIComponent(to)}` : ''}`
}
const DEMO_URL = demoUrl()
const REPO_URL = 'https://github.com/CodingBeagle/readhound'

/** Where each chapter's "See it in the demo" link lands in the app. Chapters without one get no link. */
const CHAPTER_DEMO: Partial<Record<ChapterId, string>> = {
  find: '/library',
  goal: '/',
  stats: '/stats',
  sort: '/library',
  shelf: '/library?view=shelf',
  cheer: '/achievements',
  wardrobe: '/wardrobe',
}

type ChapterId = (typeof l.chapters)[number]['id']

/**
 * The Readhound landing page (design doc, Landing page): a single scrolling
 * story in the Midnight theme. Zico pops up behind his book and introduces himself, then
 * walks the visitor through what the app does, one chapter at a time.
 * It is its own small Vite entry (`welcome/index.html`), so the app is untouched.
 */
export function LandingPage() {
  // Decided once in the browser. The build's prerendered HTML (no window) always gets the everyday page.
  const [festive] = useState(() => typeof window !== 'undefined' && landingFestive(window.location.search, new Date()))
  return (
    <MotionConfig reducedMotion="user">
      <FestiveScope festive={festive}>
        <div className="landing" data-festive={festive || undefined} data-testid="landing">
          <a href={APP_URL} className="landing-skip">
            {l.skip}
          </a>
          <header className="landing-bar">
            <a href={APP_URL} className="flex items-center gap-2 font-bold">
              <HoundLogo className="size-8" motion="none" />
              Readhound
            </a>
            <div className="flex items-center gap-2">
              <a href={REPO_URL} className="landing-icon-link" aria-label={l.source} title={l.source} data-testid="landing-source">
                <GitHubMark />
              </a>
              <a href={DEMO_URL} className="landing-button landing-button-small landing-button-ghost landing-bar-demo">
                {l.tryDemo}
              </a>
              <a href={APP_URL} className="landing-button landing-button-small">
                {l.openApp}
              </a>
            </div>
            {festive && <FairyLights />}
          </header>
          <main>
            <Hero festive={festive} />
            <HowItWorks />
            {l.chapters.map((chapter, i) => (
              <Chapter key={chapter.id} chapter={chapter} number={i + 1} flip={i % 2 === 1}>
                <Visual id={chapter.id} />
              </Chapter>
            ))}
            <Faq />
            <Finale />
          </main>
          <footer className="landing-footer">
            {festive && <p className="landing-footer-festive">{l.december.footer}</p>}
            <p>{l.footer}</p>
            <a href={currentFeedbackUrl('landing')} target="_blank" rel="noopener noreferrer" className="landing-footer-link" data-testid="landing-feedback">
              {l.feedback}
            </a>
          </footer>
          {festive && <Snowfall steady />}
        </div>
      </FestiveScope>
    </MotionConfig>
  )
}

/** The GitHub mark (inline, so no icon package is needed for one brand logo). */
function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-5" fill="currentColor" aria-hidden focusable="false">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

/** Bulb colours along the December string of lights, repeating. */
const BULBS = ['#f43f5e', '#facc15', '#4ade80', '#22d3ee'] as const

/** A string of twinkling lights hanging under the top bar in December (standing still with reduced motion). */
function FairyLights() {
  return (
    <div className="landing-lights" aria-hidden data-testid="landing-lights">
      {Array.from({ length: 48 }, (_, i) => (
        <span key={i} className="landing-bulb" style={{ '--bulb': BULBS[i % BULBS.length], '--twinkle': `${(i * 0.37) % 2.4}s` } as CSSProperties} />
      ))}
    </div>
  )
}

/**
 * Zico pops up behind his book, bouncing and barking, then settles into a happy wag. Tapping him sets him off again.
 * In December he wears his Santa hat (from FestiveScope) and wishes the visitor happy holidays.
 */
function Hero({ festive }: { festive: boolean }) {
  const [barks, setBarks] = useState(0)
  const [excited, setExcited] = useState(true)
  useEffect(() => {
    if (!excited) return
    const timer = setTimeout(() => setExcited(false), 2600)
    return () => clearTimeout(timer)
  }, [excited, barks])
  const bark = () => {
    primeBarkAudio()
    playBark()
    setBarks((n) => n + 1)
    setExcited(true)
  }
  return (
    <section className="landing-hero" aria-labelledby="landing-hello">
      <div className="landing-stage">
        <StoryBubble />
        <button type="button" className="landing-zico" onClick={bark} aria-label={l.hero.tapMe} data-testid="landing-zico">
          <span key={barks} className={barks ? 'landing-zico-rebark' : 'landing-zico-arrive'}>
            <span className="landing-woof" aria-hidden>
              {l.hero.woof}
            </span>
            <BuddyArt mood={excited ? 'excited' : 'happy'} poked={barks > 0} className="landing-buddy" />
          </span>
        </button>
      </div>
      {festive && (
        <p className="landing-festive-greeting" data-testid="landing-festive-greeting">
          <Gift className="size-4 shrink-0" aria-hidden />
          {l.december.greeting}
        </p>
      )}
      <div className="landing-speech">
        <h1 id="landing-hello" className="landing-speech-line landing-title">
          {l.hero.lines[0]}
        </h1>
        {l.hero.lines.slice(1).map((line, i) => (
          <p key={line} className="landing-speech-line" style={{ animationDelay: `${1.6 + i * 0.6}s` }}>
            {line}
          </p>
        ))}
      </div>
      <p className="landing-pitch">{l.hero.pitch}</p>
      <ul className="landing-features landing-pitch" data-testid="landing-features">
        {l.hero.features.map((feature, i) => {
          const Icon = FEATURE_ICONS[i] ?? Sparkles
          return (
            <li key={feature.title}>
              <a href={`#${feature.id}`} className="landing-feature">
                <span className="landing-feature-icon" aria-hidden>
                  <Icon className="size-5" />
                </span>
                <span className="landing-feature-title">{feature.title}</span>
                <span className="landing-feature-body">{feature.body}</span>
              </a>
            </li>
          )
        })}
      </ul>
      <div className="landing-actions landing-pitch">
        <a href={APP_URL} className="landing-button" data-testid="landing-hero-open-app">
          {l.openApp}
        </a>
        <a href={DEMO_URL} className="landing-button landing-button-ghost" data-testid="landing-hero-demo">
          <Play className="size-4" aria-hidden />
          {l.tryDemo}
        </a>
      </div>
      <p className="landing-demo-note landing-pitch">{l.demoNote}</p>
      <a href="#how" className="landing-link landing-pitch landing-tour">
        {l.hero.tour} <span className="landing-arrow">↓</span>
      </a>
      <ul className="landing-simple landing-pitch" aria-label={l.chapters.find((c) => c.id === 'simple')?.title}>
        {l.hero.simple.map((point) => (
          <li key={point}>
            <Check className="size-4" aria-hidden />
            {point}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Icons for the hero's feature tiles, in the order of `landing.hero.features`. */
const FEATURE_ICONS: LucideIcon[] = [ScanBarcode, Camera, Target, BarChart3, Upload, Library]

/** Three steps from first book to filled-in stats. */
function HowItWorks() {
  return (
    <section id="how" className="landing-how" aria-labelledby="how-title">
      <Reveal>
        <h2 id="how-title" className="landing-h2 text-center">
          {l.how.title}
        </h2>
        <ol className="landing-steps">
          {l.how.steps.map((step, i) => (
            <li key={step.title} className="landing-step">
              <span className="landing-step-number">{i + 1}</span>
              <span className="landing-step-title">{step.title}</span>
              <span className="landing-step-body">{step.body}</span>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  )
}

/** Chapters about features added most recently get a small "New" badge. */
const NEW_CHAPTERS: readonly ChapterId[] = ['quotes', 'goal']

function Chapter({ chapter, number, flip, children }: { chapter: (typeof l.chapters)[number]; number: number; flip: boolean; children: ReactNode }) {
  return (
    <section id={chapter.id} className="landing-chapter" data-flip={flip || undefined} aria-labelledby={`${chapter.id}-title`}>
      <Reveal className="landing-copy">
        <p className="landing-kicker">
          {l.chapter(number)}
          {NEW_CHAPTERS.includes(chapter.id) && <span className="landing-new">{l.newBadge}</span>}
        </p>
        <h2 id={`${chapter.id}-title`} className="landing-h2">
          {chapter.title}
        </h2>
        <p className="landing-body">{chapter.body}</p>
        {chapter.points.length > 0 && (
          <ul className="landing-points">
            {chapter.points.map((point) => (
              <li key={point}>
                <Check className="size-4 shrink-0 text-primary" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        )}
        {CHAPTER_DEMO[chapter.id] && (
          <a href={demoUrl(CHAPTER_DEMO[chapter.id])} className="landing-chapter-demo" data-testid={`landing-demo-${chapter.id}`}>
            <Play className="size-3.5" aria-hidden />
            {l.seeInDemo}
            <span aria-hidden>→</span>
          </a>
        )}
      </Reveal>
      <Reveal className="landing-visual" delay={0.12}>
        {children}
      </Reveal>
    </section>
  )
}

/** Fades content up as it scrolls into view (just appears with reduced motion). */
function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 36 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 0.9, 0.4, 1] }}
    >
      {children}
    </motion.div>
  )
}

function Visual({ id }: { id: ChapterId }) {
  switch (id) {
    case 'find':
      return <FindVisual />
    case 'sort':
      return <SortVisual />
    case 'shelf':
      return <ShelfVisual />
    case 'quotes':
      return <PhotoQuoteVisual />
    case 'goal':
      return <GoalVisual />
    case 'stats':
      return <StatsVisual />
    case 'cheer':
      return <CheerVisual />
    case 'wardrobe':
      return <LooksVisual />
    case 'simple':
      return <PrivateVisual />
  }
}

function FindVisual() {
  return (
    <div className="landing-card landing-find" aria-hidden>
      <div className="landing-search">
        <Search className="size-4" />
        <span className="landing-typed">{l.search}</span>
      </div>
      <div className="landing-barcode">
        <ScanBarcode className="landing-barcode-icon" />
        <div className="landing-bars" />
        <div className="landing-laser" />
      </div>
      <div className="landing-chip-row">
        <span className="landing-chip">
          <Upload className="size-3.5" /> Goodreads
        </span>
        <span className="landing-chip">
          <BookOpen className="size-3.5" /> Open Library
        </span>
      </div>
    </div>
  )
}

const STATUS_COLOURS = ['#22d3ee', '#a3e635', '#a78bfa', '#fb7185']
const PILE_SIZES = [4, 2, 5, 1]

function SortVisual() {
  return (
    <div className="landing-card landing-piles" aria-hidden>
      {l.statuses.map((status, i) => (
        <div key={status} className="landing-pile" style={{ '--pile': STATUS_COLOURS[i], '--delay': `${i * 0.12}s` } as CSSProperties}>
          <div className="landing-pile-stack">
            {Array.from({ length: PILE_SIZES[i] ?? 1 }, (_, n) => (
              <span key={n} style={{ '--n': n } as CSSProperties} />
            ))}
          </div>
          <span className="landing-pile-label">{status}</span>
        </div>
      ))}
    </div>
  )
}

/** Spine colours and widths for the little shelf (pages decide the width in the app). */
const SPINES = [
  ['#fb7185', 34],
  ['#22d3ee', 26],
  ['#a3e635', 40],
  ['#f97316', 22],
  ['#a78bfa', 30],
  ['#facc15', 36],
  ['#38bdf8', 24],
  ['#f472b6', 32],
  ['#34d399', 28],
] as const

function ShelfVisual() {
  return (
    <div className="landing-card landing-shelf-card" aria-hidden>
      <div className="landing-shelf">
        {SPINES.map(([colour, width], i) => (
          <span
            key={colour}
            className="landing-spine"
            data-pulled={i === 2 || undefined}
            style={{ '--spine': colour, width, height: 118 + ((i * 17) % 34) } as CSSProperties}
          />
        ))}
      </div>
      <div className="landing-plank" />
      <SeriesRow />
    </div>
  )
}

function SeriesRow() {
  return (
    <div className="landing-series" aria-hidden>
      {[1, 2, 3].map((n) => (
        <div key={n} className="landing-volume" data-next={n === 3 || undefined}>
          <span className="landing-volume-cover">{n}</span>
          {n < 3 ? <Check className="landing-volume-done" /> : <span className="landing-volume-next">{l.next}</span>}
        </div>
      ))}
    </div>
  )
}

const BARS = [42, 58, 35, 74, 66, 92]

function StatsVisual() {
  return (
    <div className="landing-card landing-stats" aria-hidden>
      <div className="landing-streak">
        <Flame className="size-5" /> <span className="landing-number">23</span> day streak
      </div>
      <div className="landing-chart">
        {BARS.map((h, i) => (
          <div key={l.months[i]} className="landing-chart-col">
            <motion.span
              className="landing-chart-bar"
              style={{ height: `${h}%` }}
              initial={{ scaleY: 0 }}
              whileInView={{ scaleY: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: 0.2 + i * 0.08, ease: [0.22, 0.9, 0.4, 1] }}
            />
            <span className="landing-chart-label">{l.months[i]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CheerVisual() {
  const [quote, setQuote] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setQuote((q) => (q + 1) % l.quotes.length), 6000)
    return () => clearInterval(timer)
  }, [])
  const q = l.quotes[quote] ?? l.quotes[0]
  return (
    <div className="landing-card landing-cheer" aria-hidden>
      <div className="landing-badges">
        {l.achievements.map((a) => (
          <span key={a} className="landing-badge">
            <Trophy className="size-4" /> {a}
          </span>
        ))}
      </div>
      <div className="landing-quote">
        <HoundLogo className="size-14" variant="badge" />
        <blockquote key={quote} className="landing-quote-bubble">
          “{q.text}”<cite>{q.source}</cite>
        </blockquote>
      </div>
    </div>
  )
}

const DAY = { festive: false, phase: 'day' } as const

/** Looks Zico models one after another until the visitor picks something. */
const RUNWAY: WardrobeChoice[] = [
  { hat: 'wizard', glasses: 'reading', outfit: 'jumper' },
  { hat: 'beret', glasses: 'shades', outfit: 'bowtie' },
  { hat: null, glasses: 'shades', outfit: 'jumper' },
  { hat: 'wizard', glasses: null, outfit: 'bowtie' },
  { hat: 'beret', glasses: 'reading', outfit: null },
]

/**
 * A little wardrobe to play with: Zico models a few looks on his own, and
 * stops to wear whatever the visitor taps (the same items as the app's wardrobe).
 */
function WardrobeVisual() {
  const reduce = useReducedMotion()
  const [turn, setTurn] = useState(0)
  const [picked, setPicked] = useState<WardrobeChoice | null>(null)
  useEffect(() => {
    if (picked || reduce) return
    const timer = setInterval(() => setTurn((n) => (n + 1) % RUNWAY.length), 2600)
    return () => clearInterval(timer)
  }, [picked, reduce])
  const choice = picked ?? RUNWAY[turn]!
  const w = l.wardrobe
  const pick = <S extends WardrobeSlot>(slot: S, id: WardrobeChoice[S]) => setPicked({ ...choice, [slot]: id })
  const key = WARDROBE_SLOTS.map((slot) => choice[slot] ?? '-').join('.')
  return (
    <div className="landing-card landing-wardrobe" data-testid="landing-wardrobe">
      <div className="landing-wardrobe-stage" aria-hidden>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={key} initial={{ opacity: 0, scale: 0.9, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <BuddyArt mood="happy" look={resolveLook(choice, DAY)} className="size-40" />
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="landing-wardrobe-hint">{w.tryIt}</p>
      {WARDROBE_SLOTS.map((slot) => (
        <div key={slot} role="group" aria-label={w.slots[slot]} className="landing-wardrobe-row">
          <span className="landing-wardrobe-slot">{w.slots[slot]}</span>
          {[null, ...WARDROBE[slot].map((item) => item.id)].map((id) => (
            <button
              key={id ?? 'none'}
              type="button"
              aria-pressed={choice[slot] === id}
              className={cn('landing-wardrobe-item', choice[slot] === id && 'is-on')}
              onClick={() => pick(slot, id as WardrobeChoice[typeof slot])}
            >
              {id ? w.items[id] : w.none}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** The colours of the app themes (Classic, Aurora, Bookshop, Bullet journal, Fantasy, Midnight). */
const THEME_SWATCHES = [
  ['#2563eb', '#f8fafc'],
  ['#d946ef', '#22d3ee'],
  ['#b45309', '#fef3c7'],
  ['#c8324a', '#f9d56e'],
  ['#5b3596', '#e8c26a'],
  ['#a3e635', '#1c2246'],
] as const

/** Themes, the wardrobe to play with, and the outfits Zico picks himself (evenings and December). */
function LooksVisual() {
  return (
    <div className="landing-looks">
      <WardrobeVisual />
      <div className="landing-card landing-outfits" aria-hidden>
        <figure>
          <div className="landing-themes">
            {THEME_SWATCHES.map(([a, b]) => (
              <span key={a} className="landing-swatch" style={{ '--a': a, '--b': b } as CSSProperties} />
            ))}
          </div>
          <figcaption>{l.outfits.themes}</figcaption>
        </figure>
        <figure>
          <HoundLogo className="size-16" look={resolveLook(NO_CLOTHES, { festive: false, phase: 'evening' })} />
          <figcaption>{l.outfits.night}</figcaption>
        </figure>
        <figure>
          <HoundLogo className="size-16" look={resolveLook(NO_CLOTHES, { festive: true, phase: 'day' })} />
          <figcaption>{l.outfits.december}</figcaption>
        </figure>
        <div className="landing-snow" />
      </div>
    </div>
  )
}

/**
 * A page with a passage boxed in, a scan line reading it, and the words
 * appearing as an editable quote underneath (the app's "Quote from a photo").
 */
function PhotoQuoteVisual() {
  const q = l.photoQuote
  return (
    <div className="landing-card landing-ocr" aria-hidden>
      <div className="landing-photo">
        <Camera className="landing-photo-icon" />
        <div className="landing-page">
          {[92, 80, 96, 64].map((w, i) => (
            <span key={`a${i}`} className="landing-page-line" style={{ width: `${w}%` }} />
          ))}
          <div className="landing-ocr-box">
            <p className="landing-page-text">{q.text}</p>
            <span className="landing-ocr-scan" />
          </div>
          {[88, 95, 70].map((w, i) => (
            <span key={`b${i}`} className="landing-page-line" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
      <div className="landing-ocr-result">
        <span className="landing-ocr-status">
          <Sparkles className="size-3.5" /> {q.saved}
        </span>
        <blockquote className="landing-ocr-quote">
          “{q.text}”<cite>{q.source}</cite>
        </blockquote>
      </div>
    </div>
  )
}

/** The weekly goal filling up after a page log, with the streak ladder underneath. */
function GoalVisual() {
  const g = l.goal
  return (
    <div className="landing-card landing-goal-card" aria-hidden>
      <div className="landing-goal">
        <div className="flex justify-between text-sm">
          <span className="font-semibold">{g.label}</span>
          <span className="text-muted-foreground">{g.pages}</span>
        </div>
        <div className="landing-goal-track">
          <motion.span
            className="landing-goal-fill"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 0.82 }}
            viewport={{ once: true }}
            transition={{ duration: 1, delay: 0.3, ease: [0.22, 0.9, 0.4, 1] }}
          />
        </div>
      </div>
      <div className="landing-log">
        <BookOpen className="size-4 text-muted-foreground" />
        <span>{g.log}</span>
        <span className="landing-log-page">{g.page}</span>
        <span className="landing-log-ok">
          <Check className="size-4" />
        </span>
      </div>
      <p className="landing-ladder-label">{g.streak}</p>
      <div className="landing-ladder">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="landing-rung" data-metal={METALS[i]} data-earned={i < 6 || undefined} style={{ '--i': i } as CSSProperties}>
            {i + 1}
          </span>
        ))}
      </div>
      <div className="landing-metals">
        {g.metals.map((m, i) => (
          <span key={m} data-metal={['bronze', 'silver', 'gold', 'platinum'][i]}>
            <Trophy className="size-3.5" /> {m}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Weeks 1–3 bronze, 4–6 silver, 7–9 gold, 10 platinum (as in the app's achievements). */
const METALS = ['bronze', 'bronze', 'bronze', 'silver', 'silver', 'silver', 'gold', 'gold', 'gold', 'platinum'] as const

function PrivateVisual() {
  return (
    <div className="landing-card landing-private" aria-hidden>
      <div className="landing-phone">
        <Smartphone className="landing-phone-icon" />
        <Lock className="landing-lock" />
      </div>
      <div className="landing-chip-row">
        <span className="landing-chip">
          <WifiOff className="size-3.5" /> Offline
        </span>
        <span className="landing-chip">
          <Download className="size-3.5" /> Backup saved
        </span>
      </div>
    </div>
  )
}

/**
 * Common questions, answered in plain words. The build sends the same answers
 * to search engines as FAQPage structured data (scripts/landingSeo.ts).
 */
function Faq() {
  return (
    <section id="faq" className="landing-faq" aria-labelledby="faq-title" data-testid="landing-faq">
      <Reveal>
        <h2 id="faq-title" className="landing-h2 text-center">
          {l.faq.title}
        </h2>
        <div className="landing-faq-list">
          {l.faq.items.map((item) => (
            <details key={item.q} className="landing-faq-item">
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </Reveal>
    </section>
  )
}

function Finale() {
  return (
    <section className="landing-finale" aria-labelledby="landing-end">
      <Reveal>
        <HoundLogo className="mx-auto size-28" motion="peek" />
        <h2 id="landing-end" className="landing-h2 mt-6">
          {l.end.title}
        </h2>
        <p className="landing-body mx-auto">{l.end.body}</p>
        <div className="landing-actions justify-center">
          <a href={APP_URL} className="landing-button" data-testid="landing-open-app">
            {l.openApp}
          </a>
          <a href={DEMO_URL} className="landing-button landing-button-ghost" data-testid="landing-finale-demo">
            <Play className="size-4" aria-hidden />
            {l.tryDemo}
          </a>
        </div>
        <p className="landing-demo-note">{l.demoNote}</p>
      </Reveal>
    </section>
  )
}
