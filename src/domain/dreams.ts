/**
 * Zico's dream journal (design doc, Dream journal). While Zico sleeps
 * (midnight to 06:00) he dreams a playful mash-up of the books the reader has
 * been reading lately. Everything is made on the device from templates filled
 * with library data: titles, authors, genres, series, the current page and
 * saved quotes. Nothing is stored: a night's dream follows from the date and
 * the library as it stood at bedtime, so the same night always tells the same
 * dream and the journal can look back at any night.
 *
 * The words live in the UI strings (`t.dreams.words`) and are passed in, so
 * this module stays free of UI text.
 */
import { hashOf } from './buddy'
import { genreForCategory, type GenreId } from './genres'
import { savedQuoteText } from './quotes'
import type { BookSeries } from './series'
import { addDays, daysBetween, localParts } from './stats/calendar'
import type { StatBook, StatsModel } from './stats/model'
import type { Note } from './types'

export const DREAM_PLOTS = ['authorsShare', 'swapCovers', 'mashup', 'genreGuest', 'genreChase', 'authorWalk', 'pageChase', 'quoteEcho', 'seriesMarathon'] as const
export type DreamPlot = (typeof DREAM_PLOTS)[number]

/** Everything a dream template may use. Book B, its author and thing are empty when the plot needs one book only. */
export interface DreamSlots {
  titleA: string
  titleB: string
  authorA: string
  authorB: string
  /**
   * A dream figure picked by book A's (or B's) genre, lower case with its article: "a dragon who only ate
   * crumpets". It belongs to the dream only: templates never say it comes from the book.
   */
  thingA: string
  thingB: string
  /** A dream place picked by book A's genre, lower case with its article; never said to be in the book. */
  placeA: string
  snack: string
  /** The page Zico dreamt of (pageChase). */
  page: number
  /** A short saved quote from book A, cleaned up (quoteEcho). */
  quote: string
  /** Book A's series (seriesMarathon). */
  series: string
  /** Titles A and B squashed into one (mashup). */
  mash: string
}

type Template = (slots: DreamSlots) => string

/** The words dreams are made of, one list per kind; any list may be swapped for another language. */
export interface DreamWords {
  plots: Record<DreamPlot, readonly Template[]>
  /** Dreams for a library with no books yet. */
  generic: readonly string[]
  /** A closing line, added to some dreams. */
  endings: readonly string[]
  snacks: readonly string[]
  genres: Record<GenreId, { things: readonly string[]; places: readonly string[] }>
  /** For books without a genre. */
  anyThings: readonly string[]
  anyPlaces: readonly string[]
}

export interface Dream {
  /** The morning the dream ended on: the night from the evening before up to 06:00 on this date. */
  night: string
  /** Undefined for a generic dream (no books yet). */
  plot?: DreamPlot
  text: string
  /** Library entries the dream is about, so the journal can link to them. */
  entryIds: string[]
}

export interface DreamInput {
  model: StatsModel
  night: string
  /** The reader's notes; only quotes count, and only those saved before the night. */
  notes: readonly Note[]
  /** The series each work belongs to (`seriesByWork`). */
  seriesOfWork: ReadonlyMap<string, readonly BookSeries[]>
}

/** Books finished or touched this many days before bedtime are still on Zico's mind. */
const RECENT_DAYS = 14
/** Saved quotes longer than this don't fit in a dream. */
const QUOTE_MAX = 110
/** Share of dreams that get a closing line. */
const ENDING_SHARE = 0.4
/** Zico dreams on about this share of nights; the other nights he just sleeps. */
export const DREAM_CHANCE = 0.25
/** The journal keeps at most this many dreams, from at most `JOURNAL_LOOK_BACK` nights back. */
export const JOURNAL_DREAMS = 30
export const JOURNAL_LOOK_BACK = 120
/** Zico's dreams are told on Home from when he wakes (06:00) until noon. */
const MORNING = { from: 6, to: 12 } as const

interface CastBook {
  book: StatBook
  /** Latest date the book was started, read or finished, on or before bedtime. */
  last: string
  /** The page reached, for a book being read at bedtime. */
  page?: number
}

/**
 * The books on Zico's mind on a night: books being read at bedtime and books
 * read or finished in the two weeks before, most recent first. With none of
 * those, every book already in the library (an old favourite comes back).
 */
export function dreamCast(model: StatsModel, night: string): CastBook[] {
  const bedtime = addDays(night, -1)
  const byEntry = new Map<string, CastBook & { open: boolean }>()
  for (const read of model.reads) {
    if (read.startedOn > bedtime) continue
    const open = !read.endedOn || read.endedOn > bedtime
    const dates = [read.startedOn, ...(read.endedOn && read.endedOn <= bedtime ? [read.endedOn] : []), ...read.sessions.filter((s) => s.date <= bedtime).map((s) => s.date)]
    const last = dates.reduce((a, b) => (a > b ? a : b))
    const lastSession = read.sessions.filter((s) => s.date <= bedtime).at(-1)
    const page = open ? lastSession?.toPage : undefined
    const seen = byEntry.get(read.entryId)
    if (!seen) byEntry.set(read.entryId, { book: read.book, last, page, open })
    else byEntry.set(read.entryId, { book: read.book, last: last > seen.last ? last : seen.last, page: page ?? seen.page, open: open || seen.open })
  }
  const cast: CastBook[] = [...byEntry.values()]
    .filter((c) => c.open || daysBetween(c.last, bedtime) <= RECENT_DAYS)
    .map(({ book, last, page }) => ({ book, last, page }))
  if (cast.length === 0) {
    for (const book of model.books) if (book.entry.addedAt.slice(0, 10) <= bedtime) cast.push({ book, last: '' })
  }
  return cast.sort((a, b) => b.last.localeCompare(a.last) || a.book.entry.id.localeCompare(b.book.entry.id))
}

/** A small seeded random number generator (mulberry32), so a night always dreams the same. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!
/** Like `pick`, but leaning towards the front of the list (the most recent books). */
const pickRecent = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() ** 2 * list.length)]!

/** A copy of the list in random order (Fisher–Yates). */
function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** A title without its subtitle: "Dune: Part one" is "Dune". */
export function shortTitle(title: string): string {
  return title.split(/\s*[:–—]\s+|\s+-\s+/)[0]!.trim() || title
}

/** The first half of one title and the second half of another: "Assassin's Apprentice" + "The Hobbit" is "Assassin's Hobbit". */
export function mashTitles(a: string, b: string): string {
  const first = shortTitle(a).split(/\s+/)
  const second = shortTitle(b).split(/\s+/)
  const head = first.slice(0, Math.max(1, Math.ceil(first.length / 2)))
  const tail = second.slice(second.length - Math.max(1, Math.floor(second.length / 2)))
  return [...head, ...tail].join(' ')
}

function genreOf(book: StatBook): GenreId | undefined {
  for (const g of book.genres) {
    const id = genreForCategory(g.name)
    if (id) return id
  }
  return undefined
}

const authorOf = (book: StatBook) => book.authors[0]?.name ?? ''

/** The dream Zico had in the night that ended on the morning of `night`. */
export function dreamFor(input: DreamInput, words: DreamWords): Dream {
  const { model, night, notes, seriesOfWork } = input
  const random = seededRandom(hashOf(`dream:${night}`))
  const cast = dreamCast(model, night)
  const ending = () => (random() < ENDING_SHARE ? ` ${pick(words.endings, random)}` : '')
  if (cast.length === 0) {
    const text = pick(words.generic, random)
    return { night, text: text + ending(), entryIds: [] }
  }

  const quoteOf = new Map<string, string>()
  for (const note of [...notes].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))) {
    if (note.kind !== 'quote' || note.createdAt.slice(0, 10) >= night || quoteOf.has(note.entryId)) continue
    const text = savedQuoteText(note.text, QUOTE_MAX * 2)
    if (text && text.length <= QUOTE_MAX && !text.includes('\n')) quoteOf.set(note.entryId, text)
  }
  const seriesOf = (c: CastBook) => seriesOfWork.get(c.book.workId)?.[0]

  const needs: Record<DreamPlot, (c: CastBook) => boolean> = {
    authorsShare: (c) => Boolean(authorOf(c.book)),
    swapCovers: () => true,
    mashup: () => true,
    genreGuest: () => true,
    genreChase: () => true,
    authorWalk: (c) => Boolean(authorOf(c.book)),
    pageChase: (c) => (c.page ?? 0) > 0,
    quoteEcho: (c) => quoteOf.has(c.book.entry.id),
    seriesMarathon: (c) => Boolean(seriesOf(c)),
  }
  const authors = new Set(cast.map((c) => authorOf(c.book)).filter(Boolean))
  const twoBooks: readonly DreamPlot[] = ['authorsShare', 'swapCovers', 'mashup', 'genreGuest']
  const possible = DREAM_PLOTS.filter((plot) => {
    if (!cast.some(needs[plot])) return false
    if (plot === 'authorsShare') return authors.size >= 2
    return !twoBooks.includes(plot) || cast.length >= 2
  })
  // Plots take turns in a fixed shuffled order, so two nights in a row never tell the same kind of dream.
  const order = shuffled(DREAM_PLOTS, seededRandom(hashOf('dream plots')))
  const turns = order.filter((p) => possible.includes(p))
  const plot = turns[daysBetween('2000-01-01', night) % turns.length]!

  const a = pickRecent(cast.filter(needs[plot]), random)
  const others = cast.filter((c) => c !== a && (plot !== 'authorsShare' || (authorOf(c.book) && authorOf(c.book) !== authorOf(a.book))))
  const b = twoBooks.includes(plot) ? pickRecent(others, random) : undefined

  const genreWords = (book: StatBook | undefined) => {
    const id = book && genreOf(book)
    return id ? words.genres[id] : { things: words.anyThings, places: words.anyPlaces }
  }
  const slots: DreamSlots = {
    titleA: shortTitle(a.book.title),
    titleB: b ? shortTitle(b.book.title) : '',
    authorA: authorOf(a.book),
    authorB: b ? authorOf(b.book) : '',
    thingA: pick(genreWords(a.book).things, random),
    thingB: b ? pick(genreWords(b.book).things, random) : '',
    placeA: pick(genreWords(a.book).places, random),
    snack: pick(words.snacks, random),
    page: a.page ?? 0,
    quote: quoteOf.get(a.book.entry.id) ?? '',
    series: seriesOf(a)?.series.name ?? '',
    mash: b ? mashTitles(a.book.title, b.book.title) : '',
  }
  const text = pick(words.plots[plot], random)(slots)
  return { night, plot, text: text + ending(), entryIds: b ? [a.book.entry.id, b.book.entry.id] : [a.book.entry.id] }
}

/**
 * The morning of the latest dream Zico has finished: this morning once he is
 * up (06:00), last night's while he is still asleep.
 */
export function lastDreamNight(today: string, asleep: boolean): string {
  return asleep ? addDays(today, -1) : today
}

/**
 * Whether Zico dreamt in the night that ended on the morning of `night`: on
 * about one night in four (`DREAM_CHANCE`), decided by the date alone, so a
 * night that had a dream always keeps it.
 */
export function dreamsOn(night: string): boolean {
  return seededRandom(hashOf(`dream night:${night}`))() < DREAM_CHANCE
}

/**
 * The nights the journal shows, newest first: the nights Zico dreamt, from the
 * latest finished night back to the first night after the first book was added,
 * at most `lookBack` nights back and `max` dreams. With an empty library only
 * the latest night counts. `always` is a night shown even if Zico didn't dream
 * then (the demo's "Morning dream" switch).
 */
export function journalNights(
  latest: string,
  firstBookAdded: string | undefined,
  options: { always?: string; max?: number; lookBack?: number } = {},
): string[] {
  const { always, max = JOURNAL_DREAMS, lookBack = JOURNAL_LOOK_BACK } = options
  const first = firstBookAdded ? addDays(firstBookAdded, 1) : latest
  const count = Math.max(1, Math.min(lookBack, daysBetween(first, latest) + 1))
  return Array.from({ length: count }, (_, i) => addDays(latest, -i))
    .filter((night) => night === always || dreamsOn(night))
    .slice(0, max)
}

/** True in the morning (06:00 to noon, local time), when Zico tells his dream on Home. */
export function isDreamMorning(instant: Date, timeZone: string): boolean {
  const { hour } = localParts(instant.toISOString(), timeZone)
  return hour >= MORNING.from && hour < MORNING.to
}
