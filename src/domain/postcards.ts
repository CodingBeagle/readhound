/**
 * Pawprint postcards (design doc, Pawprint postcards): every finished read
 * brings a postcard from Zico, mailed from the book's world. Postcards are
 * derived from finished reads on demand, never stored, so imported and
 * earlier finishes have them too.
 *
 * Everything here is pure: which scene a book's world gets (from its genre),
 * the scene's colours (tinted by the cover), which of Zico's lines and which
 * fact the back carries, and the seed the artwork draws its shapes from.
 */
import { genreForCategory, type GenreId } from './genres'
import { hasKnownStart } from './sessions'
import type { StatBook, StatsModel } from './stats/model'
import type { Note } from './types'
import type { Rgb } from './spines'

export type PostcardScene = 'castle' | 'space' | 'haunted' | 'city' | 'sunset' | 'ruins' | 'seaside' | 'meadow' | 'mountains'

export const POSTCARD_SCENES: readonly PostcardScene[] = ['castle', 'space', 'haunted', 'city', 'sunset', 'ruins', 'seaside', 'meadow', 'mountains']

/** Zico has this many lines for every scene; the UI holds the words. */
export const POSTCARD_LINES_PER_SCENE = 3

/** A postcard stays "new" (Home card, album badge) this many days after the finish, until opened. */
export const POSTCARD_NEW_DAYS = 14

const SCENE_BY_GENRE: Record<GenreId, PostcardScene> = {
  fantasy: 'castle',
  scifi: 'space',
  science: 'space',
  horror: 'haunted',
  crime: 'city',
  thriller: 'city',
  truecrime: 'city',
  business: 'city',
  graphic: 'city',
  romance: 'sunset',
  poetry: 'sunset',
  drama: 'sunset',
  historical: 'ruins',
  history: 'ruins',
  classics: 'ruins',
  biography: 'ruins',
  religion: 'ruins',
  philosophy: 'ruins',
  politics: 'ruins',
  literary: 'seaside',
  short: 'seaside',
  psychology: 'seaside',
  selfhelp: 'seaside',
  art: 'seaside',
  children: 'meadow',
  ya: 'meadow',
  humour: 'meadow',
  food: 'meadow',
  travel: 'mountains',
  nature: 'mountains',
  health: 'mountains',
}

/** Scenes for books without a known genre: calm places, picked by the book. */
const GENRELESS_SCENES: readonly PostcardScene[] = ['seaside', 'meadow', 'mountains']

/** One fact about the read on the back of the card, below Zico's line. */
export type PostcardFact =
  | { kind: 'quotes'; count: number }
  | { kind: 'reread'; times: number }
  | { kind: 'rating'; rating: number }
  | { kind: 'pagesDays'; pages: number; days: number }
  | { kind: 'days'; days: number }
  | { kind: 'pages'; pages: number }
  | { kind: 'plain' }

export interface Postcard {
  /** The finished read's id. */
  id: string
  entryId: string
  title: string
  authors: string[]
  coverUrl?: string
  /** The local date the read was finished. */
  finishedOn: string
  scene: PostcardScene
  genre?: GenreId
  /** Stable per read: the artwork's shapes and the picked line come from it. */
  seed: number
  /** Which of Zico's lines for the scene, 0-based. */
  line: number
  fact: PostcardFact
}

/** FNV-1a: a small stable hash, so a read always gets the same card. */
export function postcardSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** A seeded random number generator (mulberry32) giving numbers in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = a
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** The first of the book's genres that maps to the 31-genre list. */
export function postcardGenre(book: Pick<StatBook, 'genres'>): GenreId | undefined {
  for (const category of book.genres) {
    const id = genreForCategory(category.name)
    if (id) return id
  }
  return undefined
}

export function postcardScene(genre: GenreId | undefined, seed: number): PostcardScene {
  return genre ? SCENE_BY_GENRE[genre] : GENRELESS_SCENES[seed % GENRELESS_SCENES.length]!
}

/** Whole days from one date to another, both counted: a book started and finished on one day took 1. */
export function daysTaken(startedOn: string, endedOn: string): number {
  const ms = Date.parse(`${endedOn}T00:00:00Z`) - Date.parse(`${startedOn}T00:00:00Z`)
  return Math.max(1, Math.round(ms / 86_400_000) + 1)
}

/**
 * Every postcard, newest finish first (ties: the read id, so the order is
 * stable). `notes` lets a card mention the quotes kept from the book.
 */
export function postcards(model: StatsModel, notes: readonly Note[] = []): Postcard[] {
  const quotesByEntry = new Map<string, number>()
  for (const n of notes) if (n.kind === 'quote') quotesByEntry.set(n.entryId, (quotesByEntry.get(n.entryId) ?? 0) + 1)

  const finished = model.reads.filter((r) => r.outcome === 'finished' && r.endedOn)
  const finishesBefore = (entryId: string, endedOn: string, id: string) =>
    finished.filter((r) => r.entryId === entryId && (r.endedOn! < endedOn || (r.endedOn === endedOn && r.id < id))).length

  const cards = finished.map((read): Postcard => {
    const book = read.book
    const seed = postcardSeed(read.id)
    const genre = postcardGenre(book)
    const endedOn = read.endedOn!

    const facts: PostcardFact[] = []
    const quotes = quotesByEntry.get(read.entryId) ?? 0
    if (quotes > 0) facts.push({ kind: 'quotes', count: quotes })
    const times = finishesBefore(read.entryId, endedOn, read.id) + 1
    if (times > 1) facts.push({ kind: 'reread', times })
    const rating = book.entry.rating
    if (rating !== undefined && rating >= 4) facts.push({ kind: 'rating', rating })
    const pages = book.pageCount && book.pageCount > 0 ? book.pageCount : undefined
    const days = hasKnownStart(read) ? daysTaken(read.startedOn, endedOn) : undefined
    if (pages && days) facts.push({ kind: 'pagesDays', pages, days })
    else if (days) facts.push({ kind: 'days', days })
    else if (pages) facts.push({ kind: 'pages', pages })
    // A reread or a kept quote is the most personal thing to say, so it goes first when there is one.
    const fact = facts[0]?.kind === 'quotes' || facts[0]?.kind === 'reread' ? facts[0] : (facts[(seed >>> 8) % Math.max(1, facts.length)] ?? { kind: 'plain' })

    return {
      id: read.id,
      entryId: read.entryId,
      title: book.title,
      authors: book.authors.map((a) => a.name),
      coverUrl: book.edition.coverUrl,
      finishedOn: endedOn,
      scene: postcardScene(genre, seed),
      genre,
      seed,
      line: seed % POSTCARD_LINES_PER_SCENE,
      fact,
    }
  })
  return cards.sort((a, b) => b.finishedOn.localeCompare(a.finishedOn) || b.id.localeCompare(a.id))
}

/** The title as it fits on the front: a subtitle after a colon is left off. */
export function postcardPlace(title: string): string {
  const main = title.split(/\s[:–—]\s|:\s/)[0]!.trim()
  return main || title
}

/**
 * The newest postcard still waiting to be opened: finished within the last
 * {@link POSTCARD_NEW_DAYS} days and not opened yet. Older finishes (an
 * import, say) never count as new mail.
 */
export function isNewPostcard(card: Pick<Postcard, 'id' | 'finishedOn'>, opened: ReadonlySet<string>, today: string): boolean {
  if (opened.has(card.id) || card.finishedOn > today) return false
  return daysTaken(card.finishedOn, today) <= POSTCARD_NEW_DAYS
}

// ---------- Colours ----------

export interface PostcardPalette {
  skyTop: string
  skyBottom: string
  /** Far shapes: distant hills, planets, skyline. */
  far: string
  /** Near shapes: the foreground. */
  near: string
  /** The bright thing: sun, moon, lit windows, the balloon. */
  glow: string
  /** Extra detail colour: sea, snow, roofs, flowers. */
  detail: string
  /** The stamp's colour, from the cover when it has one. */
  stamp: string
  /** Whether the scene is at night (stars, lit windows). */
  night: boolean
}

type BasePalette = Omit<PostcardPalette, 'stamp'>

const BASE: Record<PostcardScene, BasePalette> = {
  castle: { skyTop: '#2b1f4d', skyBottom: '#9a6aa8', far: '#53407a', near: '#22183a', glow: '#f6d77a', detail: '#7a5fa6', night: true },
  space: { skyTop: '#090d2b', skyBottom: '#2f2a72', far: '#e0806a', near: '#3f4a8c', glow: '#ffd36e', detail: '#7fd1c7', night: true },
  haunted: { skyTop: '#16262a', skyBottom: '#5b6e5e', far: '#2f403c', near: '#0e1716', glow: '#ece6c6', detail: '#c98f3a', night: true },
  city: { skyTop: '#151c3e', skyBottom: '#d0795a', far: '#2c3459', near: '#12162b', glow: '#ffd66b', detail: '#e9a26c', night: true },
  sunset: { skyTop: '#f37d8a', skyBottom: '#ffd7a3', far: '#c45a83', near: '#7a3466', glow: '#fff0a8', detail: '#ff9a7a', night: false },
  ruins: { skyTop: '#f2c98f', skyBottom: '#fcf0d6', far: '#d7b98b', near: '#a9774f', glow: '#e4703f', detail: '#f4ead2', night: false },
  seaside: { skyTop: '#7fc8ee', skyBottom: '#e2f5ff', far: '#2f7fb5', near: '#f0d6a0', glow: '#ffd75e', detail: '#1d5f8f', night: false },
  meadow: { skyTop: '#8fd8fb', skyBottom: '#eafaff', far: '#86c972', near: '#4f9a52', glow: '#ffe066', detail: '#e85d5d', night: false },
  mountains: { skyTop: '#f9b98c', skyBottom: '#fff0dd', far: '#7c8cb3', near: '#2f5a45', glow: '#fff4c2', detail: '#ffffff', night: false },
}

function hex({ r, g, b }: Rgb): string {
  const h = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`
}

export function parseHex(value: string): Rgb {
  const v = value.replace('#', '')
  return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) }
}

/** Mixes two colours: 0 gives `a`, 1 gives `b`. */
export function mixColour(a: string, b: Rgb, amount: number): string {
  const x = parseHex(a)
  return hex({ r: x.r + (b.r - x.r) * amount, g: x.g + (b.g - x.g) * amount, b: x.b + (b.b - x.b) * amount })
}

/**
 * The scene's colours, tinted by the book's cover colour, so two fantasy
 * books still look like different places. The stamp takes the cover colour
 * itself.
 */
export function postcardPalette(scene: PostcardScene, cover: Rgb): PostcardPalette {
  const base = BASE[scene]
  return {
    ...base,
    skyTop: mixColour(base.skyTop, cover, 0.35),
    skyBottom: mixColour(base.skyBottom, cover, 0.15),
    far: mixColour(base.far, cover, 0.3),
    near: mixColour(base.near, cover, 0.15),
    stamp: hex(cover),
  }
}
