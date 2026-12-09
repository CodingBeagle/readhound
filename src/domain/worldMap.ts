/**
 * The book world map (design doc, Book world map).
 *
 * Every finished book becomes a place on a hand-drawn island: a castle, a
 * tower, a city, a harbour, a village, a temple or a forest, chosen from the
 * book's genre. A road winds from the start, at the bottom, through the
 * places in the order the books were first finished, so the island grows
 * upwards as the reader reads. The road starts at Zico's home village.
 *
 * Only finished books are on the road. From the newest place (the
 * checkpoint) Zico travels towards the next place, which stays hidden in the
 * fog of war until the book is finished: he is as far along the way as the
 * reader is through the book they last logged pages in. Everything else
 * beyond the explored road is fog, cleared around the places and along the
 * way he has come. On the way he sometimes meets someone (a travel event),
 * and at the end of a reading day he sometimes has a story by the campfire
 * (a camp event).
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

/** Something that happened to Zico on the current leg of his journey. */
export interface MapEvent extends Point {
  /** Met on the road, or told by the campfire at the end of a reading day. */
  kind: 'travel' | 'camp'
  /** Which story it is: an index into the travel or camp stories. */
  story: number
  /** How far along the leg it happened, 0 to 1. */
  at: number
}

/** Number of travel and camp stories; the texts are in `t.screens.worldMap.events`. */
export const TRAVEL_STORIES = 14
export const CAMP_STORIES = 10

/** Zico's way from the checkpoint towards the next, still hidden, place. */
export interface Journey {
  /** The book that moves him: the one being read with pages logged most recently. */
  entryId?: string
  title?: string
  /** Share of that book read, 0 to 1. */
  progress: number
  /** Travelling once some of the book is read, camping at the checkpoint before that. */
  state: 'camping' | 'travelling'
  /** The whole leg, checkpoint to next place (mostly under fog). */
  leg: string
  /** The part of the leg behind him. */
  travelled: string
  /** Where earlier reading days ended: his camps on the way. */
  nights: Point[]
  /** What happened so far on this leg, in order. */
  events: MapEvent[]
}

/** A clear patch in the fog of war. */
export interface Reveal extends Point {
  r: number
}

export interface YearMarker extends Point {
  year: number
}

export type DecorationKind = 'trees' | 'pine' | 'hill' | 'grass' | 'rocks' | 'flowers' | 'mountains' | 'lake'

export interface Decoration extends Point {
  kind: DecorationKind
  /** Mirrored left to right, for variety. */
  flip: boolean
}

export interface WorldMap {
  width: number
  height: number
  places: MapPlace[]
  /** Zico's home village, where the road begins. */
  home: Point
  /** Where the next finished book will be founded: hidden in the fog until then. */
  next: Point
  /** The last place reached: the newest place, or home before the first one. */
  checkpoint: Point & { entryId?: string; title?: string }
  /** Where the leg towards the next place begins: beside the checkpoint, where Zico camps before setting off. */
  departure: Point
  /** The road: one cubic segment from each stop (home, then the places) to the next. */
  road: string[]
  journey: Journey
  /** Clear patches in the fog of war; everything else is fog. */
  reveal: Reveal[]
  /** The island's coastline, a closed path. */
  coast: string
  years: YearMarker[]
  decorations: Decoration[]
  /** Where Zico is now, on his way along the leg. */
  zico: Point & {
    /** He faces the way he is going. */
    facing: 'left' | 'right'
  }
}

export const MAP_WIDTH = 360
export const ROW_HEIGHT = 104
const PER_ROW = 3
/** Room above the top row for the title cartouche, the compass and the fog of unread books. */
const TOP = 112
/** Room below the bottom row for the home village. */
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

/** Chances of a travel event in each tenth of the way, of a camp story at the end of a reading day, and of one while camping at a checkpoint. */
const TRAVEL_CHANCE = 0.25
const CAMP_CHANCE = 0.2
const CHECKPOINT_CAMP_CHANCE = 0.6
/** Events start a little way out (the checkpoint's own building stands at the start of the leg). */
const FIRST_EVENT_AT = 0.2
/** Camps on the way closer together than this share of the leg are one camp. */
const MIN_NIGHT_GAP = 0.08
/** At most this many events on the map at once: the latest ones. */
export const MAX_EVENTS = 5

/**
 * The Catmull-Rom curve from b to c (a and d are its neighbours), with a
 * point at any share of its length and the part of it up to a share.
 */
function cubicThrough(a: Point, b: Point, c: Point, d: Point) {
  const c1 = { x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6 }
  const c2 = { x: c.x - (d.x - b.x) / 6, y: c.y - (d.y - b.y) / 6 }
  const point = (t: number): Point => {
    const u = 1 - t
    return {
      x: u * u * u * b.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * c.x,
      y: u * u * u * b.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * c.y,
    }
  }
  const STEPS = 64
  const samples = Array.from({ length: STEPS + 1 }, (_, i) => point(i / STEPS))
  const lengths = [0]
  for (let i = 1; i <= STEPS; i++) lengths.push(lengths[i - 1]! + Math.hypot(samples[i]!.x - samples[i - 1]!.x, samples[i]!.y - samples[i - 1]!.y))
  const total = lengths[STEPS]!
  const at = (share: number): Point => {
    const target = Math.min(1, Math.max(0, share)) * total
    let i = 1
    while (i < STEPS && lengths[i]! < target) i++
    const span = lengths[i]! - lengths[i - 1]! || 1
    const f = (target - lengths[i - 1]!) / span
    const p = samples[i - 1]!
    const q = samples[i]!
    return { x: round(p.x + (q.x - p.x) * f), y: round(p.y + (q.y - p.y) * f) }
  }
  const until = (share: number): string => {
    const target = Math.min(1, Math.max(0, share)) * total
    const points = samples.filter((_, i) => lengths[i]! <= target)
    const end = at(share)
    return [...points, end].map((p, i) => `${i ? 'L' : 'M'}${round(p.x)} ${round(p.y)}`).join('')
  }
  const path = `M${round(b.x)} ${round(b.y)}C${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(c.x)} ${round(c.y)}`
  return { at, until, path, length: total }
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

  // The book that moves Zico: the one being read with pages logged most recently.
  let driving: { read: StatsModel['reads'][number]; latest: string } | undefined
  for (const read of model.reads) {
    if (read.outcome || read.book.entry.status !== 'reading') continue
    const latest = read.sessions.at(-1)?.startedAt ?? read.startedOn
    if (!driving || latest > driving.latest || (latest === driving.latest && read.id < driving.read.id)) driving = { read, latest }
  }

  const placeCount = finishedBooks.length
  // After the places: the hidden next place, and one more slot of land beyond it.
  const rows = Math.max(MIN_ROWS, Math.ceil((placeCount + 2) / PER_ROW))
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

  const home: Point = { x: SLOTS[0]! - 22, y: height - BOTTOM / 2 - 6 }
  const next = slot(placeCount, 'next')
  const stops: Point[] = [home, ...places]
  const road = smoothSegments(stops)
  const last = places.at(-1)
  const checkpoint: WorldMap['checkpoint'] = last ? { x: last.x, y: last.y, entryId: last.entryId, title: last.title } : { ...home }

  // The leg ahead: a smooth curve from the checkpoint to the next place, measured so a share of it is a distance.
  // It sets off from beside the checkpoint's building, on the side facing the next place
  // (towards the middle of the island when the next place is straight above).
  const dx = next.x - checkpoint.x
  const side = Math.abs(dx) > 30 ? Math.sign(dx) : checkpoint.x < MAP_WIDTH / 2 ? 1 : -1
  const departure: Point = { x: round(checkpoint.x + side * 46), y: round(checkpoint.y + 6) }
  const leg = cubicThrough(checkpoint, departure, next, slot(placeCount + 1, 'after'))
  const pages = driving?.read.book.pageCount
  const pageNow = driving ? (driving.read.sessions.at(-1)?.toPage ?? driving.read.startPage ?? 0) : 0
  // He never quite arrives while the book is unfinished.
  const progress = pages ? Math.min(0.96, Math.max(0, pageNow / pages)) : 0
  const share = (page: number) => (pages ? Math.min(progress, Math.max(0, page / pages)) : 0)
  const here = leg.at(progress)
  const state: Journey['state'] = progress > 0 ? 'travelling' : 'camping'
  const readId = driving?.read.id ?? ''

  // Camps on the way: the end of each earlier reading day of this book.
  const days = new Map<string, number>()
  for (const session of driving?.read.sessions ?? []) days.set(session.date, session.toPage)
  const nightStops: { day: string; at: number }[] = []
  for (const [day, page] of [...days].slice(0, -1)) {
    const at = share(page)
    // A short reading day hardly moves him: he camps where he camped the night before.
    if (at <= 0 || at >= progress || at - (nightStops.at(-1)?.at ?? 0) < MIN_NIGHT_GAP) continue
    nightStops.push({ day, at })
  }

  const events: MapEvent[] = []
  if (driving && state === 'travelling') {
    // On the road: a chance of meeting someone in each tenth of the way travelled.
    for (let k = 0; k < 10; k++) {
      const at = (k + 0.5) / 10
      if (at < FIRST_EVENT_AT || at > progress || unit(`travel:${readId}:${k}`) >= TRAVEL_CHANCE) continue
      events.push({ kind: 'travel', story: pick(`travelStory:${readId}:${k}`, TRAVEL_STORIES), at, ...leg.at(at) })
    }
    // By the campfire: a chance of a story at the end of each reading day.
    for (const night of nightStops) {
      if (night.at < FIRST_EVENT_AT || unit(`camp:${readId}:${night.day}`) >= CAMP_CHANCE) continue
      events.push({ kind: 'camp', story: pick(`campStory:${readId}:${night.day}`, CAMP_STORIES), at: night.at, ...leg.at(night.at) })
    }
  } else {
    // Camping at the checkpoint: sometimes a story there.
    const key = `campAt:${checkpoint.entryId ?? 'home'}`
    if (unit(key) < CHECKPOINT_CAMP_CHANCE) events.push({ kind: 'camp', story: pick(`${key}:story`, CAMP_STORIES), at: 0, ...here })
  }
  events.sort((a, b) => a.at - b.at || a.kind.localeCompare(b.kind))
  events.splice(0, Math.max(0, events.length - MAX_EVENTS))

  const journey: Journey = {
    entryId: driving?.read.entryId,
    title: driving?.read.book.title,
    progress: Math.round(progress * 100) / 100,
    state,
    leg: leg.path,
    travelled: leg.until(progress),
    nights: nightStops.map((n) => leg.at(n.at)),
    events,
  }

  // The fog of war clears around home, the places, the road between them, and the way Zico has come.
  const reveal: Reveal[] = [{ x: home.x, y: home.y - 10, r: 90 }, ...places.map((p) => ({ x: p.x, y: p.y - 18, r: 92 }))]
  for (let i = 0; i + 1 < stops.length; i++) reveal.push({ x: round((stops[i]!.x + stops[i + 1]!.x) / 2), y: round((stops[i]!.y + stops[i + 1]!.y) / 2), r: 72 })
  for (let at = 0.1; at < progress; at += 0.1) reveal.push({ ...leg.at(at), r: 58 })
  reveal.push({ x: here.x, y: here.y - 8, r: 66 })

  // A year marker on the road where each new year's first place is.
  const years: YearMarker[] = []
  places.forEach((place, i) => {
    const year = Number(place.firstFinishedOn.slice(0, 4))
    if (i > 0 && Number(places[i - 1]!.firstFinishedOn.slice(0, 4)) === year) return
    const from = stops[i]!
    years.push({ year, x: round((from.x + place.x) / 2), y: round((from.y + place.y) / 2 + 2) })
  })

  // The coast wobbles around the rows, seeded by the library so different libraries get different islands.
  const seed = finishedBooks[0]?.entry.id ?? driving?.read.entryId ?? 'empty'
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
      // Out by the coast the land is wilder: now and then a lake or a mountain range.
      const wild = k >= 2 ? pick(`${key}:wild`, 5) : -1
      decorations.push({
        kind: wild === 0 ? 'lake' : wild === 1 ? 'mountains' : DECORATIONS[pick(key, DECORATIONS.length)]!,
        x: round(spot.x + jitter(`${key}:x`, 8)),
        y: round(spot.y + jitter(`${key}:y`, 5)),
        flip: pick(`${key}:f`, 2) === 0,
      })
    })
  }

  const ahead = leg.at(Math.min(1, progress + 0.05))
  const facing = Math.abs(ahead.x - here.x) > 0.5 ? (ahead.x < here.x ? 'left' : 'right') : next.x < checkpoint.x ? 'left' : 'right'

  return {
    width: MAP_WIDTH,
    height,
    places,
    home,
    next,
    checkpoint,
    departure,
    road,
    journey,
    reveal,
    coast: closedPath(coastPoints),
    years,
    decorations,
    zico: { ...here, facing },
  }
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
