import type { Author, Edition, LibraryEntry, Read, ReadingSession, Work } from '../types'
import { weeklyProgress } from '../weeklyGoal'
import { buildStatsModel } from './model'

const entry = (id: string): LibraryEntry => ({
  id,
  editionId: `ed-${id}`,
  status: 'reading',
  addedAt: '2026-11-30T09:00:00.000Z',
  statusChangedAt: '2026-11-30T09:00:00.000Z',
  categoryIds: [],
  favourite: false,
})
const edition = (id: string, pageCount: number) => ({ id: `ed-${id}`, workId: 'w', title: id, pageCount, overrides: {} }) as unknown as Edition
const work = { id: 'w', title: 'W', authorIds: [] } as unknown as Work

function model(reads: Read[], sessions: ReadingSession[]) {
  return buildStatsModel({
    entries: [entry('a'), entry('b')],
    editions: [edition('a', 400), edition('b', 300)],
    works: [work],
    authors: [] as Author[],
    reads,
    sessions,
    categories: [],
  })
}

describe('pages read before a book was added', () => {
  it('never count toward the week: only pages after the start page do', () => {
    const m = model(
      [{ id: 'r', entryId: 'a', startedOn: '2026-11-30', startPage: 150 }],
      [{ id: 's', readId: 'r', startedAt: '2026-11-30T19:00:00.000Z', timeZone: 'UTC', fromPage: 150, toPage: 180, pagesRead: 30 }],
    )
    expect(weeklyProgress(m, 100, '2026-11-30').pages).toBe(30)
  })

  it('leave the start page out when a finished read without sessions counts its pages', () => {
    const m = model([{ id: 'r', entryId: 'b', startedOn: '2026-11-30', endedOn: '2026-11-30', outcome: 'finished', startPage: 200 }], [])
    expect(m.pagesByDate.get('2026-11-30')).toBe(100)
  })
})
