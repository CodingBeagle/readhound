import type { Author, Edition, LibraryEntry, Read, ReadingSession, Work } from '../types'
import { buildStatsModel } from './model'
import { pageWindows, pagesByBook, pagesOverRange, windowRange } from './pageTotals'
import { pagesRead } from './totals'

// Wednesday 9 December 2026.
const TODAY = '2026-12-09'
const TZ = 'Europe/Copenhagen'

const entry = (id: string): LibraryEntry => ({
  id,
  editionId: `ed-${id}`,
  status: 'reading',
  addedAt: '2025-01-01T09:00:00.000Z',
  statusChangedAt: '2025-01-01T09:00:00.000Z',
  categoryIds: [],
  favourite: false,
})
const edition = (id: string, pageCount: number) => ({ id: `ed-${id}`, workId: 'w', title: id.toUpperCase(), pageCount, overrides: {} }) as unknown as Edition
const work = { id: 'w', title: 'W', authorIds: [] } as unknown as Work

const session = (id: string, readId: string, startedAt: string, pagesRead: number): ReadingSession => ({
  id,
  readId,
  startedAt,
  timeZone: TZ,
  fromPage: 0,
  toPage: pagesRead,
  pagesRead,
})

const reads: Read[] = [
  { id: 'ra', entryId: 'a', startedOn: '2025-12-30', startPage: 100 },
  { id: 'rb', entryId: 'b', startedOn: '2026-11-01', endedOn: '2026-11-30', outcome: 'finished' },
  // Finished without sessions on Monday this week: 300 pages less the 120 read before adding it.
  { id: 'rc', entryId: 'c', startedOn: '2026-12-07', endedOn: '2026-12-07', outcome: 'finished', startPage: 120 },
]
const sessions: ReadingSession[] = [
  session('s1', 'ra', '2025-12-31T10:00:00.000Z', 15), // last year
  session('s2', 'ra', '2026-12-08T22:30:00.000Z', 40), // 23:30 Tuesday in Copenhagen: yesterday
  session('s3', 'ra', '2026-12-08T23:30:00.000Z', 25), // 00:30 Wednesday in Copenhagen: today
  session('s4', 'ra', '2026-12-09T18:00:00.000Z', 10), // today
  session('s5', 'rb', '2026-11-30T12:00:00.000Z', 50), // Monday last week, last month
  session('s6', 'rb', '2026-12-01T12:00:00.000Z', 30), // Tuesday last week, this month
  session('s7', 'ra', '2026-12-13T12:00:00.000Z', 5), // Sunday, still this week
]

const model = buildStatsModel({
  entries: [entry('a'), entry('b'), entry('c')],
  editions: [edition('a', 400), edition('b', 200), edition('c', 300)],
  works: [work],
  authors: [] as Author[],
  reads,
  sessions,
  categories: [],
})

describe('pages read today, this week, this month and this year', () => {
  it('uses Monday-to-Sunday weeks and calendar months and years', () => {
    expect(windowRange('today', TODAY)).toEqual({ from: TODAY, to: TODAY })
    expect(windowRange('week', TODAY)).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(windowRange('month', TODAY)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(windowRange('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(windowRange('year', TODAY)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })

  it('sums pages by local date, next to the period before', () => {
    const [today, week, month, year] = pageWindows(model, TODAY)
    // Today: 25 + 10. Yesterday: 40.
    expect(today).toMatchObject({ pages: 35, previous: { from: '2026-12-08', to: '2026-12-08', pages: 40 } })
    // This week: 180 (book c, Monday) + 40 + 25 + 10 + 5. Last week: 50 + 30.
    expect(week).toMatchObject({ pages: 260, previous: { from: '2026-11-30', to: '2026-12-06', pages: 80 } })
    // This month: 30 + 260. November: 50.
    expect(month).toMatchObject({ pages: 290, previous: { from: '2026-11-01', to: '2026-11-30', pages: 50 } })
    // This year: everything but last year's 15.
    expect(year).toMatchObject({ pages: 340, previous: { from: '2025-01-01', to: '2025-12-31', pages: 15 } })
  })

  it('never counts pages read before a book was added', () => {
    // Book c had 300 pages and was added on page 120.
    expect(pagesByBook(model, windowRange('week', TODAY)).find((b) => b.book.entry.id === 'c')?.pages).toBe(180)
  })

  it('splits a range into books that add up to its total, most pages first', () => {
    const range = windowRange('month', TODAY)
    const books = pagesByBook(model, range)
    expect(books.map((b) => [b.book.entry.id, b.pages])).toEqual([
      ['c', 180],
      ['a', 80],
      ['b', 30],
    ])
    expect(books.reduce((sum, b) => sum + b.pages, 0)).toBe(pagesRead(model, range))
  })

  it('lists every day of a week or month and every month of a year', () => {
    const week = pagesOverRange(model, windowRange('week', TODAY))
    expect(week.map((d) => d.pages)).toEqual([180, 40, 35, 0, 0, 0, 5])
    expect(pagesOverRange(model, windowRange('month', TODAY))).toHaveLength(31)
    const year = pagesOverRange(model, windowRange('year', TODAY), true)
    expect(year).toHaveLength(12)
    expect(year.at(-2)).toEqual({ key: '2026-11', pages: 50 })
    expect(year.at(-1)).toEqual({ key: '2026-12', pages: 290 })
  })
})
