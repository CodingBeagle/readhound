import { buildStatsModel } from './stats/model'
import type { Author, Category, Edition, LibraryEntry, Read, ReadingSession, Status, Work } from './types'
import { buildWorldMap, CAMP_STORIES, MAP_WIDTH, MAX_EVENTS, placeCounts, placeKind, ROW_HEIGHT, shortTitle, TRAVEL_STORIES, type WorldMap } from './worldMap'

const categories: Category[] = [
  { id: 'c-fantasy', name: 'Fantasy', kind: 'genre', isFiction: true },
  { id: 'c-crime', name: 'Crime', kind: 'genre', isFiction: true },
  { id: 'c-poetry', name: 'Poetry', kind: 'genre', isFiction: true },
  { id: 'c-travel', name: 'Travel', kind: 'genre', isFiction: false },
  { id: 'c-shelf', name: 'Holiday reads', kind: 'shelf' },
]

const entry = (id: string, status: Status, categoryIds: string[] = [], favourite = false): LibraryEntry => ({
  id,
  editionId: `ed-${id}`,
  status,
  addedAt: '2025-01-01T09:00:00.000Z',
  statusChangedAt: '2025-01-01T09:00:00.000Z',
  categoryIds,
  favourite,
})
const edition = (id: string, pageCount?: number) => ({ id: `ed-${id}`, workId: 'w', title: `Book ${id}`, pageCount, overrides: {} }) as unknown as Edition
const work = { id: 'w', title: 'W', authorIds: [] } as unknown as Work

function library() {
  const entries = [
    entry('hobbit', 'finished', ['c-shelf', 'c-fantasy'], true),
    entry('smilla', 'finished', ['c-crime']),
    entry('odes', 'finished', ['c-poetry']),
    entry('atlas', 'finished', ['c-travel']),
    entry('mystery', 'finished'),
    entry('dnf', 'dnf', ['c-crime']),
    entry('dune', 'reading'),
    entry('earthsea', 'reading', ['c-fantasy']),
    entry('later', 'to_read'),
  ]
  const editions = [edition('hobbit', 310), edition('smilla', 435), edition('odes', 90), edition('atlas', 620), edition('mystery'), edition('dnf', 300), edition('dune', 617), edition('earthsea', 200), edition('later', 100)]
  const reads: Read[] = [
    { id: 'r1', entryId: 'hobbit', startedOn: '2024-12-01', endedOn: '2024-12-20', outcome: 'finished' },
    { id: 'r2', entryId: 'smilla', startedOn: '2025-01-02', endedOn: '2025-02-01', outcome: 'finished' },
    // A reread of The Hobbit later on: still one place, with two visits, where it was first founded.
    { id: 'r3', entryId: 'hobbit', startedOn: '2025-03-01', endedOn: '2025-03-10', outcome: 'finished' },
    { id: 'r4', entryId: 'odes', startedOn: '2025-04-01', endedOn: '2025-04-03', outcome: 'finished' },
    { id: 'r5', entryId: 'atlas', startedOn: '2025-05-01', endedOn: '2025-06-01', outcome: 'finished' },
    { id: 'r6', entryId: 'mystery', startedOn: '2025-06-02', endedOn: '2025-06-05', outcome: 'finished' },
    { id: 'r7', entryId: 'dnf', startedOn: '2025-07-01', endedOn: '2025-07-02', outcome: 'dnf' },
    { id: 'r8', entryId: 'dune', startedOn: '2025-08-01' },
    { id: 'r9', entryId: 'earthsea', startedOn: '2025-07-15' },
  ]
  const sessions: ReadingSession[] = [
    // Dune was started later, but Earthsea was read last: Zico is at Earthsea.
    { id: 's1', readId: 'r8', startedAt: '2025-08-01T10:00:00.000Z', timeZone: 'UTC', fromPage: 0, toPage: 20, pagesRead: 20 },
    { id: 's2', readId: 'r9', startedAt: '2025-08-03T10:00:00.000Z', timeZone: 'UTC', fromPage: 0, toPage: 30, pagesRead: 30 },
  ]
  return { entries, editions, works: [work], authors: [] as Author[], reads, sessions, categories }
}

describe('book world map', () => {
  const map = buildWorldMap(buildStatsModel(library()))

  it('founds one place per finished book, in the order they were first finished', () => {
    expect(map.places.map((p) => p.entryId)).toEqual(['hobbit', 'smilla', 'odes', 'atlas', 'mystery'])
    const hobbit = map.places[0]!
    expect(hobbit.visits).toBe(2)
    expect(hobbit.firstFinishedOn).toBe('2024-12-20')
    expect(hobbit.favourite).toBe(true)
  })

  it('picks the kind of place from the genre, skipping shelves', () => {
    expect(map.places.slice(0, 4).map((p) => [p.kind, p.genre])).toEqual([
      ['castle', 'fantasy'],
      ['city', 'crime'],
      ['temple', 'poetry'],
      ['harbour', 'travel'],
    ])
    // No genre: a kind picked from the id, the same every time.
    const mystery = map.places[4]!
    expect(mystery.genre).toBeUndefined()
    expect(placeKind({ genres: [], entry: entry('mystery', 'finished') }).kind).toBe(mystery.kind)
  })

  it('sizes places by page count', () => {
    expect(map.places.map((p) => p.size)).toEqual(['medium', 'medium', 'small', 'large', 'medium'])
  })

  it('keeps books being read off the map: Zico travels from the newest place towards the hidden next one', () => {
    // Earthsea had pages logged last, so it moves Zico: 30 of 200 pages.
    expect(map.journey).toMatchObject({ entryId: 'earthsea', title: 'Book earthsea', progress: 0.15, state: 'travelling' })
    expect(map.checkpoint).toMatchObject({ entryId: 'mystery' })
    // Road: home → 5 places. No building for the books being read.
    expect(map.road).toHaveLength(5)
    expect(JSON.stringify(map)).not.toContain('"dune"')
    expect(map.journey.travelled).toMatch(/^M/)
    expect(map.journey.leg).toMatch(/^M/)
  })

  it('puts Zico as far along the way as the reader is through the book', () => {
    const along = (page: number) => {
      const data = library()
      data.sessions.push({ id: 's3', readId: 'r9', startedAt: '2025-08-04T10:00:00.000Z', timeZone: 'UTC', fromPage: 30, toPage: page, pagesRead: page - 30 })
      return buildWorldMap(buildStatsModel(data))
    }
    const quarter = along(50)
    const half = along(100)
    expect(quarter.journey.progress).toBe(0.25)
    expect(half.journey.progress).toBe(0.5)
    const dist = (m: WorldMap) => Math.hypot(m.zico.x - m.departure.x, m.zico.y - m.departure.y)
    expect(dist(half)).toBeGreaterThan(dist(quarter))
    expect(dist(quarter)).toBeGreaterThan(0)
    // Never quite at the next place before the book is finished.
    const almost = along(200)
    expect(almost.journey.progress).toBeLessThan(1)
    expect(Math.hypot(almost.zico.x - almost.next.x, almost.zico.y - almost.next.y)).toBeGreaterThan(0)
    // The fog clears further as he goes.
    expect(half.reveal.length).toBeGreaterThan(quarter.reveal.length)
  })

  it('follows the book with pages logged most recently', () => {
    const data = library()
    data.sessions.push({ id: 's3', readId: 'r8', startedAt: '2025-08-05T10:00:00.000Z', timeZone: 'UTC', fromPage: 20, toPage: 308, pagesRead: 288 })
    const dune = buildWorldMap(buildStatsModel(data))
    expect(dune.journey).toMatchObject({ entryId: 'dune', progress: 0.5 })
    // Same leg, same places: only Zico moves.
    expect(dune.places).toEqual(map.places)
    expect(dune.journey.leg).toBe(map.journey.leg)
  })

  it('camps at the checkpoint until some of the book is read, and at the home village before the first finished book', () => {
    const data = library()
    data.sessions = []
    const camping = buildWorldMap(buildStatsModel(data))
    expect(camping.journey.state).toBe('camping')
    expect(camping.journey.progress).toBe(0)
    expect(camping.zico).toMatchObject({ x: camping.departure.x, y: camping.departure.y })

    const fresh = library()
    fresh.reads = fresh.reads.filter((r) => !r.outcome)
    fresh.entries = fresh.entries.filter((e) => e.status !== 'finished')
    const first = buildWorldMap(buildStatsModel(fresh))
    expect(first.places).toEqual([])
    expect(first.checkpoint).toEqual({ x: first.home.x, y: first.home.y })
    expect(first.journey).toMatchObject({ entryId: 'earthsea', state: 'travelling' })
  })

  it('has seeded encounters and campfire stories on the way travelled, the same every time', () => {
    const data = library()
    // A long book read over many days.
    data.editions = data.editions.map((e) => (e.id === 'ed-earthsea' ? edition('earthsea', 1000) : e))
    data.sessions = Array.from({ length: 18 }, (_, i) => ({
      id: `d${i}`,
      readId: 'r9',
      startedAt: `2025-08-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`,
      timeZone: 'UTC',
      fromPage: i * 50,
      toPage: (i + 1) * 50,
      pagesRead: 50,
    }))
    const long = buildWorldMap(buildStatsModel(data))
    expect(long.journey.progress).toBe(0.9)
    expect(long.journey.nights.length).toBeGreaterThan(5)
    const events = long.journey.events
    expect(events.length).toBeGreaterThan(0)
    expect(events.length).toBeLessThanOrEqual(MAX_EVENTS)
    for (const e of events) {
      expect(e.at).toBeLessThanOrEqual(long.journey.progress)
      expect(e.at).toBeGreaterThanOrEqual(0.2)
      expect(e.story).toBeLessThan(e.kind === 'travel' ? TRAVEL_STORIES : CAMP_STORIES)
    }
    expect(events.map((e) => e.at)).toEqual([...events.map((e) => e.at)].sort((a, b) => a - b))
    expect(buildWorldMap(buildStatsModel(data)).journey.events).toEqual(events)
    // Reading on keeps what already happened (the latest few are shown).
    data.sessions = data.sessions.slice(0, 9)
    const earlier = buildWorldMap(buildStatsModel(data)).journey.events
    for (const e of earlier.filter((x) => x.kind === 'travel' && x.at >= events[0]!.at)) expect(events).toContainEqual(e)
  })

  it('founds the place for a finished book in the slot Zico was travelling to', () => {
    const data = library()
    data.reads.push({ id: 'r10', entryId: 'earthsea', startedOn: '2025-07-15', endedOn: '2025-09-01', outcome: 'finished' })
    data.reads = data.reads.filter((r) => r.id !== 'r9')
    data.sessions = data.sessions.filter((x) => x.readId !== 'r9')
    data.entries = data.entries.map((e) => (e.id === 'earthsea' ? { ...e, status: 'finished' } : e))
    const done = buildWorldMap(buildStatsModel(data))
    const founded = done.places.at(-1)!
    expect(founded).toMatchObject({ entryId: 'earthsea', kind: 'castle' })
    expect(done.checkpoint.entryId).toBe('earthsea')
    expect(done.journey.entryId).toBe('dune')
    expect(done.road).toHaveLength(6)
    // In the slot of the hidden next place (row measured from the bottom), give or take the hand-drawn jitter.
    expect(Math.abs(founded.x - map.next.x)).toBeLessThanOrEqual(24)
    expect(Math.abs(done.height - founded.y - (map.height - map.next.y))).toBeLessThanOrEqual(18)
  })

  it('leaves out DNF and unread books', () => {
    const ids = map.places.map((s) => s.entryId)
    expect(ids).not.toContain('dnf')
    expect(ids).not.toContain('later')
  })

  it('snakes the road upwards, three places to a row, inside the map', () => {
    const stops = [...map.places, map.next]
    // The first row runs left to right, the second right to left.
    expect(stops[0]!.x).toBeLessThan(stops[1]!.x)
    expect(stops[1]!.x).toBeLessThan(stops[2]!.x)
    expect(stops[3]!.x).toBeGreaterThan(stops[4]!.x)
    expect(stops[3]!.y).toBeLessThan(stops[0]!.y - ROW_HEIGHT / 2)
    for (const s of stops) {
      expect(s.x).toBeGreaterThan(40)
      expect(s.x).toBeLessThan(MAP_WIDTH - 40)
      expect(s.y).toBeGreaterThan(100)
      expect(s.y).toBeLessThan(map.height - 60)
    }
    // 5 places, the hidden next place and one slot beyond: 3 rows.
    expect(map.height).toBe(112 + 3 * ROW_HEIGHT + 72)
  })

  it('marks the year of each year’s first place', () => {
    expect(map.years.map((y) => y.year)).toEqual([2024, 2025])
  })

  it('draws the same map for the same library, whatever order the records come in', () => {
    const data = library()
    const shuffled = {
      ...data,
      entries: [...data.entries].reverse(),
      editions: [...data.editions].reverse(),
      reads: [...data.reads].reverse(),
      sessions: [...data.sessions].reverse(),
    }
    expect(buildWorldMap(buildStatsModel(shuffled))).toEqual(map)
    expect(buildWorldMap(buildStatsModel(library()))).toEqual(map)
  })

  it('keeps earlier places where they are when a book is finished', () => {
    const data = library()
    data.reads.push({ id: 'r10', entryId: 'later', startedOn: '2025-09-01', endedOn: '2025-09-05', outcome: 'finished' })
    data.entries = data.entries.map((e) => (e.id === 'later' ? { ...e, status: 'finished' } : e))
    const grown = buildWorldMap(buildStatsModel(data))
    expect(grown.places).toHaveLength(6)
    // Same columns and rows (y is measured from the bottom, which stays put).
    grown.places.slice(0, 5).forEach((p, i) => {
      expect(p.x).toBe(map.places[i]!.x)
      expect(grown.height - p.y).toBe(map.height - map.places[i]!.y)
    })
  })

  it('starts blank, with Zico camping at his home village', () => {
    const empty = buildWorldMap(buildStatsModel({ entries: [], editions: [], works: [], authors: [], reads: [], sessions: [], categories: [] }))
    expect(empty.places).toEqual([])
    expect(empty.road).toEqual([])
    expect(empty.checkpoint).toEqual({ x: empty.home.x, y: empty.home.y })
    expect(empty.journey).toMatchObject({ entryId: undefined, state: 'camping', progress: 0 })
    expect(empty.reveal.length).toBeGreaterThan(0)
  })

  it('counts places per kind for the legend', () => {
    expect(placeCounts(map).reduce((n, c) => n + c.count, 0)).toBe(5)
  })

  it('shortens long titles at a word', () => {
    expect(shortTitle('Dune')).toBe('Dune')
    expect(shortTitle('The Left Hand of Darkness')).toBe('The Left Hand of…')
    expect(shortTitle('Frøken Smillas fornemmelse for sne')).toBe('Frøken Smillas…')
  })
})
