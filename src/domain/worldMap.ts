/**
 * The book world map (design doc, Book world map).
 *
 * Every finished book becomes a place on a hand-drawn island: a castle, a
 * tower, a city, a harbour, a village, a temple or a forest, chosen from the
 * book's genre. A road winds from the start, at the bottom, through the
 * places in the order the books were first finished, so the island grows
 * upwards as the reader reads. Only finished books are on the road: Zico
 * camps at its end, and each book being read is a building site just ahead
 * of him, on the dotted trail, rising as the book is read. When a book is
 * finished its site becomes the real place and the road grows to it.
 *
 * The layout is pure and deterministic: the same library always draws the
 * same map, whatever order the records come in. Jitter and decorations come
 * from hashes of ids, never from `Math.random`.
 */
import { genreForCategory, type GenreId } from './genres'
import { hashString } from './spines'
import type { StatBook, StatsModel } from './stats/model'

export type PlaceKind = 'castle' | 'tower' | 'city' | 'harbour' | 'village' | 'temple' | 'forest'

export const PLACE_KINDS: readonly PlaceKind[] = ['castle', 'tower', 'city', 'harbour', 'village', 'temple', 'forest']

/** Which kind of place each genre builds. */
export const KIND_BY_GENRE: Readonly<Record<GenreId, PlaceKind>> = {
  fantasy: 'castle',
  classics: 'castle',
  historical: 'castle',
  history: 'castle',
  drama: 'castle',
  scifi: 'tower',
  science: 'tower',
  philosophy: 'tower',
  psychology: 'tower',
  literary: 'city',
  crime: 'city',
  thriller: 'city',
  truecrime: 'city',
  business: 'city',
  politics: 'city',
  travel: 'harbour',
  romance: 'harbour',
  short: 'harbour',
  children: 'village',
  ya: 'village',
  humour: 'village',
  selfhelp: 'village',
  food: 'village',
  health: 'village',
  biography: 'village',
  religion: 'temple',
  art: 'temple',
  graphic: 'temple',
  poetry: 'temple',
  nature: 'forest',
  horror: 'forest',
}

export interface Point {
  x: number
  y: number
}

export interface MapPlace extends Point {
  entryId: string
  title: string
  kind: PlaceKind
  /** The genre that chose the kind; undefined when the book has no known genre (the kind is then picked from its id). */
  genre?: GenreId
  /** First day the book was finished: its place on the road. */
  firstFinishedOn: string
  /** Times finished (rereads make the place a little grander: a pennant). */
  visits: number
  favourite: boolean
  /** Bigger books build bigger places. */
  size: 'small' | 'medium' | 'large'
}

/** A book being read: a building site ahead of Zico that rises with the reading. */
export interface MapSite extends Point {
  entryId: string
  title: string
  /** The place it will become. */
  kind: PlaceKind
  genre?: GenreId
  size: MapPlace['size']
  /** Share of the book read, 0 to 1 (how much of the building stands). */
  progress: number
}

export interface YearMarker extends Point {
  year: number
}

export type DecorationKind = 'trees' | 'pine' | 'hill' | 'grass' | 'rocks' | 'flowers'

export interface Decoration extends Point {
  kind: DecorationKind
  /** Mirrored left to right, for variety. */
  flip: boolean
}

export interface WorldMap {
  width: number
  height: number
  places: MapPlace[]
  /** Books being read, the most recently read first (nearest Zico). */
  sites: MapSite[]
  /** Where the road begins (the first place is founded from here). */
  start: Point
  /** Past the building sites: where a book not started yet would go. */
  next: Point
  /** The road: one cubic segment from each stop (start, places, Zico's camp) to the next. */
  road: string[]
  /** The dotted trail ahead of Zico, through the building sites to `next`. */
  trail: string
  /** The island's coastline, a closed path. */
  coast: string
  years: YearMarker[]
  decorations: Decoration[]
  /** Zico's camp, at the end of the road: the slot after the newest place, where the next finished book goes. */
  zico: Point & {
    /** The newest place, which he has just passed; undefined before the first one. */
    afterEntryId?: string
    /** Index into `road` of the segment that leads to him (he walks it when the map opens). */
    segment: number
    /** He faces the way ahead: towards the building sites. */
    facing: 'left' | 'right'
  }
}

export const MAP_WIDTH = 360
export const ROW_HEIGHT = 104
const PER_ROW = 3
/** Room above the top row for the title cartouche, the compass and the fog of unread books. */
const TOP = 112
/** Room below the bottom row for the start signpost. */
const BOTTOM = 72
const SLOTS = [80, 180, 280]
const MIN_ROWS = 2

/** A stable number in [0, 1) for a key. */
function unit(key: string): number {
  // Mix the bits (MurmurHash3's finaliser): keys that differ only in their last character would otherwise land close together.
  let h = hashString(key)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** A stable whole number in [0, n) for a key. */
const pick = (key: string, n: number) => Math.floor(unit(key) * n)

/** A stable number in [-amount, amount] for a key. */
function jitter(key: string, amount: number): number {
  return Math.round((unit(key) * 2 - 1) * amount * 10) / 10
}

const round = (n: number) => Math.round(n * 10) / 10

/** The kind of place for a book: from its first genre that has one, else picked from its id. */
export function placeKind(book: Pick<StatBook, 'genres' | 'entry'>): { kind: PlaceKind; genre?: GenreId } {
  for (const category of book.genres) {
    const genre = genreForCategory(category.name)
    if (genre) return { kind: KIND_BY_GENRE[genre], genre }
  }
  return { kind: PLACE_KINDS[pick(`kind:${book.entry.id}`, PLACE_KINDS.length)]! }
}

function placeSize(pageCount: number | undefined): MapPlace['size'] {
  if (pageCount !== undefined && pageCount >= 500) return 'large'
  if (pageCount !== undefined && pageCount > 0 && pageCount < 200) return 'small'
  return 'medium'
}

/** Smooth cubic segments through the points (Catmull-Rom), one per pair: `M a C … b`. */
export function smoothSegments(points: readonly Point[]): string[] {
  const segments: string[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[i - 1] ?? points[i]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[i + 2] ?? p2
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    segments.push(`M${round(p1.x)} ${round(p1.y)}C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(p2.x)} ${round(p2.y)}`)
  }
  return segments
}

/** A smooth closed path through the points. */
function closedPath(points: readonly Point[]): string {
  const n = points.length
  const at = (i: number) => points[((i % n) + n) % n]!
  let d = `M${round(at(0).x)} ${round(at(0).y)}`
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    d += `C${round(p1.x + (p2.x - p0.x) / 6)} ${round(p1.y + (p2.y - p0.y) / 6)} ${round(p2.x - (p3.x - p1.x) / 6)} ${round(p2.y - (p3.y - p1.y) / 6)} ${round(p2.x)} ${round(p2.y)}`
  }
  return `${d}Z`
}

const DECORATIONS: readonly DecorationKind[] = ['trees', 'pine', 'hill', 'grass', 'rocks', 'flowers', 'trees', 'pine']

/** Builds the map for a library. */
export function buildWorldMap(model: Pick<StatsModel, 'books' | 'reads'>): WorldMap {
  // Places: one per book with a finished read, in the order they were first finished.
  const finishes = new Map<string, { first: string; visits: number }>()
  for (const read of model.reads) {
    if (read.outcome !== 'finished' || !read.endedOn) continue
    const seen = finishes.get(read.entryId)
    if (!seen) finishes.set(read.entryId, { first: read.endedOn, visits: 1 })
    else finishes.set(read.entryId, { first: read.endedOn < seen.first ? read.endedOn : seen.first, visits: seen.visits + 1 })
  }
  const byFinish = (a: StatBook, b: StatBook) => {
    const fa = finishes.get(a.entry.id)!.first
    const fb = finishes.get(b.entry.id)!.first
    return fa.localeCompare(fb) || a.entry.addedAt.localeCompare(b.entry.addedAt) || a.entry.id.localeCompare(b.entry.id)
  }
  const finishedBooks = model.books.filter((b) => finishes.has(b.entry.id)).sort(byFinish)

  // Sites: books being read, the most recently read first, so it stands nearest Zico.
  const lastActivity = new Map<string, string>()
  const progress = new Map<string, number>()
  for (const read of model.reads) {
    if (read.outcome || read.book.entry.status !== 'reading') continue
    const latest = read.sessions.at(-1)?.startedAt ?? read.startedOn
    const prev = lastActivity.get(read.entryId)
    if (!prev || latest > prev) {
      lastActivity.set(read.entryId, latest)
      const page = read.sessions.at(-1)?.toPage ?? read.startPage ?? 0
      const pages = read.book.pageCount
      progress.set(read.entryId, pages ? Math.min(1, Math.max(0, page / pages)) : 0)
    }
  }
  const readingBooks = model.books
    .filter((b) => b.entry.status === 'reading')
    .sort((a, b) => {
      const la = lastActivity.get(a.entry.id) ?? a.entry.statusChangedAt
      const lb = lastActivity.get(b.entry.id) ?? b.entry.statusChangedAt
      return lb.localeCompare(la) || a.entry.id.localeCompare(b.entry.id)
    })

  const placeCount = finishedBooks.length
  // After the places: Zico's camp, the sites, and one more slot for the book after them.
  const rows = Math.max(MIN_ROWS, Math.ceil((placeCount + readingBooks.length + 2) / PER_ROW))
  const height = TOP + rows * ROW_HEIGHT + BOTTOM
  const rowY = (row: number) => height - BOTTOM - row * ROW_HEIGHT - ROW_HEIGHT / 2
  const slot = (index: number, key: string): Point => {
    const row = Math.floor(index / PER_ROW)
    const col = index % PER_ROW
    // The road snakes: left to right, then right to left on the row above.
    const x = SLOTS[row % 2 === 0 ? col : PER_ROW - 1 - col]!
    return { x: round(x + jitter(`x:${key}`, 12)), y: round(rowY(row) + jitter(`y:${key}`, 9)) }
  }

  const places: MapPlace[] = finishedBooks.map((book, i) => {
    const finish = finishes.get(book.entry.id)!
    return {
      ...slot(i, book.entry.id),
      entryId: book.entry.id,
      title: book.title,
      ...placeKind(book),
      firstFinishedOn: finish.first,
      visits: finish.visits,
      favourite: book.entry.favourite,
      size: placeSize(book.pageCount),
    }
  })
  const sites: MapSite[] = readingBooks.map((book, i) => ({
    ...slot(placeCount + 1 + i, book.entry.id),
    entryId: book.entry.id,
    title: book.title,
    ...placeKind(book),
    size: placeSize(book.pageCount),
    progress: Math.round((progress.get(book.entry.id) ?? 0) * 100) / 100,
  }))

  const start: Point = { x: SLOTS[0]! - 30, y: height - BOTTOM / 2 }
  const next = slot(placeCount + 1 + sites.length, 'next')
  // Zico camps in the slot after the newest place: where the next finished book will be founded.
  const behind: Point = places.at(-1) ?? start
  const ahead = sites[0] ?? next
  const camp = slot(placeCount, 'camp')
  const stops: Point[] = [start, ...places, camp]
  const road = smoothSegments(stops)
  const trail = smoothSegments([behind, camp, ...sites, next, { x: next.x, y: next.y - ROW_HEIGHT }]).slice(1, -1).join('')

  // A year marker on the road where each new year's first place is.
  const years: YearMarker[] = []
  places.forEach((place, i) => {
    const year = Number(place.firstFinishedOn.slice(0, 4))
    if (i > 0 && Number(places[i - 1]!.firstFinishedOn.slice(0, 4)) === year) return
    const from = stops[i]!
    years.push({ year, x: round((from.x + place.x) / 2), y: round((from.y + place.y) / 2 + 2) })
  })

  // The coast wobbles around the rows, seeded by the library so different libraries get different islands.
  const seed = finishedBooks[0]?.entry.id ?? 'empty'
  const coastPoints: Point[] = []
  const top = TOP - 40
  const bottom = height - 14
  const steps = rows * 2 + 2
  for (let i = 0; i <= steps; i++) {
    const y = bottom - ((bottom - top) * i) / steps
    coastPoints.push({ x: round(12 + unit(`coastL:${seed}:${i}`) * 24), y })
  }
  coastPoints.push({ x: MAP_WIDTH / 2 + jitter(`coastT:${seed}`, 30), y: top - 14 })
  for (let i = steps; i >= 0; i--) {
    const y = bottom - ((bottom - top) * i) / steps
    coastPoints.push({ x: round(MAP_WIDTH - 12 - unit(`coastR:${seed}:${i}`) * 24), y })
  }
  coastPoints.push({ x: MAP_WIDTH / 2 + jitter(`coastB:${seed}`, 30), y: bottom + 8 })

  // Scenery between the places, above the road, and along the coast.
  const decorations: Decoration[] = []
  for (let row = 0; row < rows; row++) {
    const y = rowY(row)
    const spots: Point[] = [
      { x: (SLOTS[0]! + SLOTS[1]!) / 2, y: y - 38 },
      { x: (SLOTS[1]! + SLOTS[2]!) / 2, y: y - 38 },
      { x: 44, y: y - 4 },
      { x: MAP_WIDTH - 44, y: y + 10 },
    ]
    spots.forEach((spot, k) => {
      const key = `deco:${seed}:${row}:${k}`
      decorations.push({
        kind: DECORATIONS[pick(key, DECORATIONS.length)]!,
        x: round(spot.x + jitter(`${key}:x`, 8)),
        y: round(spot.y + jitter(`${key}:y`, 5)),
        flip: pick(`${key}:f`, 2) === 0,
      })
    })
  }

  const facing = ahead.x < camp.x - 4 ? 'left' : ahead.x > camp.x + 4 ? 'right' : camp.x < behind.x ? 'left' : 'right'
  const zico: WorldMap['zico'] = { ...camp, afterEntryId: places.at(-1)?.entryId, segment: road.length - 1, facing }

  return { width: MAP_WIDTH, height, places, sites, start, next, road, trail, coast: closedPath(coastPoints), years, decorations, zico }
}

/** Titles on the map stay short; the full title is in the link's label. */
export function shortTitle(title: string, max = 18): string {
  if (title.length <= max) return title
  const cut = title.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.:;–-]+$/, '')}…`
}

/** Places per kind, for the legend. Kinds with no places are left out. */
export function placeCounts(map: Pick<WorldMap, 'places'>): { kind: PlaceKind; count: number }[] {
  return PLACE_KINDS.map((kind) => ({ kind, count: map.places.filter((p) => p.kind === kind).length })).filter((c) => c.count > 0)
}
