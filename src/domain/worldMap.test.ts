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

  it('keeps books being read off the road, as building sites ahead of Zico’s camp', () => {
    // Earthsea was read last, so its site stands nearest Zico.
    expect(map.sites.map((c) => c.entryId)).toEqual(['earthsea', 'dune'])
    expect(map.sites.map((c) => [c.kind, c.size])).toEqual([
      ['castle', 'medium'],
      [expect.any(String), 'large'],
    ])
    // Built up to the share read: 30 of 200 pages, 20 of 617.
    expect(map.sites.map((c) => c.progress)).toEqual([0.15, 0.03])
    // Road: start → 5 places → Zico's camp. The sites are on the dotted trail beyond it.
    expect(map.road).toHaveLength(6)
    expect(map.zico).toMatchObject({ afterEntryId: 'mystery', segment: 5 })
    expect(map.trail).toMatch(/^M/)
  })

  it('works the same with one book being read, or none', () => {
    const data = library()
    data.entries = data.entries.filter((e) => e.id !== 'dune')
    const one = buildWorldMap(buildStatsModel(data))
    expect(one.sites.map((c) => c.entryId)).toEqual(['earthsea'])
    expect(one.road).toHaveLength(6)
    data.entries = data.entries.filter((e) => e.id !== 'earthsea')
    const none = buildWorldMap(buildStatsModel(data))
    expect(none.sites).toEqual([])
    expect(none.road).toHaveLength(6)
    expect(none.zico).toMatchObject({ afterEntryId: 'mystery' })
    // The camp is where the next finished book goes, so the places stay put.
    expect(none.places).toEqual(map.places.map((p) => ({ ...p, y: p.y - map.height + none.height })))
  })

  it('turns a finished site into the place where Zico camped', () => {
    const data = library()
    data.reads.push({ id: 'r10', entryId: 'earthsea', startedOn: '2025-07-15', endedOn: '2025-09-01', outcome: 'finished' })
    data.reads = data.reads.filter((r) => r.id !== 'r9')
    data.sessions = data.sessions.filter((x) => x.readId !== 'r9')
    data.entries = data.entries.map((e) => (e.id === 'earthsea' ? { ...e, status: 'finished' } : e))
    const done = buildWorldMap(buildStatsModel(data))
    const founded = done.places.at(-1)!
    expect(founded).toMatchObject({ entryId: 'earthsea', kind: 'castle' })
    expect(done.sites.map((c) => c.entryId)).toEqual(['dune'])
    expect(done.road).toHaveLength(7)
    expect(done.zico.afterEntryId).toBe('earthsea')
    // In the slot of the camp it replaced (row measured from the bottom), give or take the hand-drawn jitter.
    expect(Math.abs(founded.x - map.zico.x)).toBeLessThanOrEqual(24)
    expect(Math.abs(done.height - founded.y - (map.height - map.zico.y))).toBeLessThanOrEqual(18)
  })

  it('leaves out DNF and unread books', () => {
    const ids = [...map.places, ...map.sites].map((s) => s.entryId)
    expect(ids).not.toContain('dnf')
    expect(ids).not.toContain('later')
  })

  it('snakes the road upwards, three places to a row, inside the map', () => {
    const stops = [...map.places, map.zico, ...map.sites]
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
    // 5 places, the camp, 2 sites and the next slot: 3 rows.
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
    expect(empty.sites).toEqual([])
    // Only the short stretch from the start to Zico's camp.
    expect(empty.road).toHaveLength(1)
    expect(empty.zico.afterEntryId).toBeUndefined()
    expect(empty.trail).toMatch(/^M/)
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
