import { localDate } from './dates'
import { effective, isBorrowed } from './effective'
import { currentPage, hasKnownStart, isFirstSession, needsStartCheck, parsePageInput, validateSession } from './sessions'
import type { Edition, ReadingSession } from './types'

const prev: ReadingSession = {
  id: 's1',
  readId: 'r',
  startedAt: '2026-11-01T08:00:00Z',
  timeZone: 'UTC',
  fromPage: 0,
  toPage: 120,
  pagesRead: 120,
}

describe('session validation', () => {
  it('accepts 0 ≤ from < to ≤ pageCount', () => {
    expect(validateSession({ fromPage: 120, toPage: 180 }, 300, prev)).toBeNull()
    expect(validateSession({ fromPage: 0, toPage: 300 }, 300)).toBeNull()
    expect(validateSession({ fromPage: 0, toPage: 999 }, undefined)).toBeNull()
  })

  it('rejects bad ranges', () => {
    expect(validateSession({ fromPage: -1, toPage: 5 }, 300)?.code).toBe('negative_from')
    expect(validateSession({ fromPage: 50, toPage: 50 }, 300)?.code).toBe('not_forward')
    expect(validateSession({ fromPage: 0, toPage: 301 }, 300)?.code).toBe('beyond_page_count')
  })

  it('rejects going below the previous session, with a hint to edit it', () => {
    const error = validateSession({ fromPage: 0, toPage: 100 }, 300, prev)
    expect(error).toMatchObject({ code: 'behind_previous', previous: prev })
    expect(error?.message).toMatch(/Edit that session/)
  })

  it('finds the current page', () => {
    expect(currentPage([])).toBe(0)
    expect(currentPage([prev, { ...prev, fromPage: 120, toPage: 180 }])).toBe(180)
  })

  it('starts progress at the start page of a book added partway through', () => {
    expect(currentPage([], 150)).toBe(150)
    expect(currentPage([{ ...prev, fromPage: 150, toPage: 180 }], 150)).toBe(180)
  })

  it('rejects sessions covering pages read before the book was added', () => {
    expect(validateSession({ fromPage: 150, toPage: 180 }, 300, undefined, 150)).toBeNull()
    expect(validateSession({ fromPage: 0, toPage: 180 }, 300, undefined, 150)).toMatchObject({ code: 'before_start', startPage: 150 })
  })
})

describe('pages read before adding', () => {
  const read = { outcome: undefined, startPage: undefined }
  it('asks on the first log of a read with no start page', () => {
    expect(needsStartCheck(read, [])).toBe(true)
    expect(needsStartCheck({ ...read, startPage: 0 }, [])).toBe(false)
    expect(needsStartCheck(read, [prev])).toBe(false)
    expect(needsStartCheck({ outcome: 'finished' }, [])).toBe(false)
    expect(needsStartCheck(undefined, [])).toBe(false)
  })

  it('knows the start date only for reads begun in the app', () => {
    expect(hasKnownStart({})).toBe(true)
    expect(hasKnownStart({ startPage: 0 })).toBe(true)
    expect(hasKnownStart({ startPage: 150 })).toBe(false)
    expect(hasKnownStart({ startUnknown: true })).toBe(false)
  })

  it('finds the first session, picking up at the start page', () => {
    const second = { ...prev, id: 's2', fromPage: 120, toPage: 180 }
    expect(isFirstSession(prev, [prev, second])).toBe(true)
    expect(isFirstSession(second, [prev, second])).toBe(false)
    expect(isFirstSession(second, [second], 120)).toBe(true)
  })
})

describe('page input', () => {
  it('reads pages and percentages', () => {
    expect(parsePageInput('120', 300)).toBe(120)
    expect(parsePageInput('45%', 300)).toBe(135)
    expect(parsePageInput('12,5 %', 400)).toBe(50)
    expect(parsePageInput('45%', undefined)).toBeNull()
    expect(parsePageInput('abc', 300)).toBeNull()
    expect(parsePageInput('150%', 300)).toBeNull()
  })
})

describe('effective values', () => {
  const edition: Edition = {
    id: 'e',
    workId: 'w',
    title: 'Source title',
    pageCount: 435,
    borrowed: { pageCount: true },
    overrides: { title: 'My title' },
  }

  it('prefers overrides over source values', () => {
    expect(effective(edition, 'title')).toBe('My title')
    expect(effective(edition, 'pageCount')).toBe(435)
  })

  it('treats an overridden borrowed value as corrected', () => {
    expect(isBorrowed(edition, 'pageCount')).toBe(true)
    expect(isBorrowed({ ...edition, overrides: { pageCount: 440 } }, 'pageCount')).toBe(false)
  })
})

describe('local dates', () => {
  it('uses the given time zone', () => {
    const instant = new Date('2026-11-25T23:30:00Z')
    expect(localDate(instant, 'UTC')).toBe('2026-11-25')
    expect(localDate(instant, 'Europe/Copenhagen')).toBe('2026-11-26')
  })
})
