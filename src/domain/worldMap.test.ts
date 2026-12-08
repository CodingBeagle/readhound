import { buildStatsModel } from './stats/model'
import type { Author, Category, Edition, LibraryEntry, Read, ReadingSession, Status, Work } from './types'
import { buildWorldMap, MAP_WIDTH, placeCounts, placeKind, ROW_HEIGHT, shortTitle } from './worldMap'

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

  it('puts books being read at the end as camps, with Zico at the one read last', () => {
    expect(map.camps.map((c) => c.entryId)).toEqual(['dune', 'earthsea'])
    expect(map.zico).toMatchObject({ at: 'camp', entryId: 'earthsea', segment: map.road.length - 1 })
    expect(map.zico.x).toBe(map.camps[1]!.x)
    // Road: start → 5 places → 2 camps.
    expect(map.road).toHaveLength(7)
  })

  it('leaves out DNF and unread books', () => {
    const ids = [...map.places, ...map.camps].map((s) => s.entryId)
    expect(ids).not.toContain('dnf')
    expect(ids).not.toContain('later')
  })

  it('snakes the road upwards, three places to a row, inside the map', () => {
    const stops = [...map.places, ...map.camps]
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
    // 7 stops plus the next slot: 3 rows.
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

  it('starts blank, with Zico at the start of the road', () => {
    const empty = buildWorldMap(buildStatsModel({ entries: [], editions: [], works: [], authors: [], reads: [], sessions: [], categories: [] }))
    expect(empty.places).toEqual([])
    expect(empty.camps).toEqual([])
    expect(empty.road).toEqual([])
    expect(empty.zico).toMatchObject({ at: 'start', x: empty.start.x, y: empty.start.y })
    expect(empty.trail).toMatch(/^M/)
  })

  it('stands Zico at the newest place when nothing is being read', () => {
    const data = library()
    data.entries = data.entries.filter((e) => e.status !== 'reading')
    const resting = buildWorldMap(buildStatsModel(data))
    expect(resting.zico).toMatchObject({ at: 'place', entryId: 'mystery' })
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
