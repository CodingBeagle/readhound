import { t } from '@/i18n'

import { dreamCast, dreamFor, DREAM_PLOTS, dreamsOn, isDreamMorning, journalNights, lastDreamNight, mashTitles, shortTitle, type DreamInput } from './dreams'
import type { BookSeries } from './series'
import { buildStatsModel } from './stats'
import type { Author, Category, Edition, LibraryEntry, Note, Read, ReadingSession, Series, Work } from './types'

const words = t.dreams.words
const NIGHT = '2026-11-26'

interface BookSpec {
  id: string
  title: string
  author?: string
  genre?: string
  added?: string
}

function library(specs: BookSpec[], reads: Read[] = [], sessions: ReadingSession[] = []) {
  const authors: Author[] = []
  const categories: Category[] = []
  const works: Work[] = []
  const editions: Edition[] = []
  const entries: LibraryEntry[] = []
  for (const spec of specs) {
    if (spec.author) authors.push({ id: `a${spec.id}`, name: spec.author, overrides: {} } as Author)
    if (spec.genre) categories.push({ id: `c${spec.id}`, name: spec.genre, kind: 'genre', isFiction: true })
    works.push({ id: `w${spec.id}`, title: spec.title, authorIds: spec.author ? [`a${spec.id}`] : [], subjects: [] })
    editions.push({ id: `e${spec.id}`, workId: `w${spec.id}`, title: spec.title, pageCount: 300, borrowed: {}, overrides: {} })
    const added = spec.added ?? '2026-01-01T00:00:00Z'
    entries.push({ id: `n${spec.id}`, editionId: `e${spec.id}`, status: 'reading', addedAt: added, statusChangedAt: added, categoryIds: spec.genre ? [`c${spec.id}`] : [], favourite: false })
  }
  return buildStatsModel({ entries, editions, works, authors, reads, sessions, categories })
}

let sessionCount = 0
const session = (readId: string, date: string, toPage = 40): ReadingSession => ({
  id: `s${++sessionCount}`,
  readId,
  startedAt: `${date}T12:00:00Z`,
  timeZone: 'UTC',
  fromPage: toPage - 20,
  toPage,
  pagesRead: 20,
})

const BOOKS: BookSpec[] = [
  { id: '1', title: 'Assassin’s Apprentice', author: 'Robin Hobb', genre: 'Fantasy' },
  { id: '2', title: 'The Hobbit', author: 'J. R. R. Tolkien', genre: 'Fantasy' },
  { id: '3', title: 'Murder on the Orient Express', author: 'Agatha Christie', genre: 'Crime' },
]
const READS: Read[] = [
  { id: 'r1', entryId: 'n1', startedOn: '2026-11-20' },
  { id: 'r2', entryId: 'n2', startedOn: '2026-11-01', endedOn: '2026-11-18', outcome: 'finished' },
  { id: 'r3', entryId: 'n3', startedOn: '2025-03-01', endedOn: '2025-03-10', outcome: 'finished' },
]
const SESSIONS = [session('r1', '2026-11-24', 120), session('r2', '2026-11-18', 300), session('r3', '2025-03-10', 250)]

const input = (night: string, extra: Partial<DreamInput> = {}): DreamInput => ({
  model: library(BOOKS, READS, SESSIONS),
  night,
  notes: [],
  seriesOfWork: new Map(),
  ...extra,
})

/** Every night of a stretch, for checking what a month of dreams looks like. */
const nights = (from: string, count: number) => Array.from({ length: count }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))

describe('dream cast', () => {
  it('has the book being read and books read in the last two weeks, most recent first', () => {
    const cast = dreamCast(input(NIGHT).model, NIGHT)
    expect(cast.map((c) => c.book.title)).toEqual(['Assassin’s Apprentice', 'The Hobbit'])
    expect(cast[0]).toMatchObject({ last: '2026-11-24', page: 120 })
    // A finished book has no page to dream of.
    expect(cast[1]!.page).toBeUndefined()
  })

  it('only knows what had happened by bedtime', () => {
    // The night before the Hobbit was started, only the old Christie was finished, long ago: every book that was in the library then comes back.
    const cast = dreamCast(input('2026-10-30').model, '2026-10-30')
    expect(cast.map((c) => c.book.entry.id)).toEqual(['n1', 'n2', 'n3'])
    // The session on the 24th is not seen the night before it.
    expect(dreamCast(input('2026-11-24').model, '2026-11-24')[0]).toMatchObject({ book: { title: 'Assassin’s Apprentice' }, last: '2026-11-20', page: undefined })
  })

  it('drops books read more than two weeks before bedtime', () => {
    const cast = dreamCast(input('2026-12-04').model, '2026-12-04')
    expect(cast.map((c) => c.book.title)).toEqual(['Assassin’s Apprentice'])
  })

  it('leaves out books added after bedtime', () => {
    const model = library([{ id: '1', title: 'Late arrival', added: '2026-11-26T09:00:00Z' }])
    expect(dreamCast(model, NIGHT)).toEqual([])
  })
})

describe('dreams', () => {
  it('are the same every time for the same night', () => {
    expect(dreamFor(input(NIGHT), words)).toEqual(dreamFor(input(NIGHT), words))
  })

  it('change from night to night', () => {
    const texts = new Set(nights('2026-11-21', 10).map((n) => dreamFor(input(n), words).text))
    expect(texts.size).toBeGreaterThan(6)
  })

  it('never tell the same kind of dream two nights in a row', () => {
    const plots = nights('2026-11-25', 20).map((n) => dreamFor(input(n), words).plot)
    plots.slice(1).forEach((plot, i) => expect(plot).not.toBe(plots[i]))
  })

  it('are about the books on Zico’s mind, and name them', () => {
    for (const night of nights('2026-11-21', 14)) {
      const dream = dreamFor(input(night), words)
      expect(dream.plot).toBeDefined()
      expect(dream.entryIds.length).toBeGreaterThan(0)
      expect(dream.entryIds).not.toContain('n3')
      expect(dream.text).not.toMatch(/undefined|\$\{|  /)
      expect(/Assassin’s Apprentice|The Hobbit|Robin Hobb|Tolkien/.test(dream.text)).toBe(true)
    }
  })

  it('fall back to generic dreams for an empty library', () => {
    const dream = dreamFor({ model: library([]), night: NIGHT, notes: [], seriesOfWork: new Map() }, words)
    expect(dream.plot).toBeUndefined()
    expect(dream.entryIds).toEqual([])
    expect(words.generic.some((g) => dream.text.startsWith(g))).toBe(true)
  })

  it('use every kind of plot when the library has what each needs', () => {
    const quote: Note = { id: 'q1', entryId: 'n1', kind: 'quote', text: '“Some quote I liked a lot.”', createdAt: '2026-11-21T10:00:00Z', updatedAt: '2026-11-21T10:00:00Z' }
    const series: Series = { id: 's1', name: 'Farseer', origin: 'manual', createdAt: '2026-01-01T00:00:00Z' }
    const seriesOfWork = new Map<string, BookSeries[]>([['w1', [{ series, member: { id: 'm1', seriesId: 's1', workId: 'w1', title: 'Assassin’s Apprentice', position: 1, origin: 'manual', addedAt: '' }, position: 1 }]]])
    // Books still being read stay on Zico's mind, so every night after the last session dreams from the same library.
    const open: Read[] = READS.map((r) => ({ id: r.id, entryId: r.entryId, startedOn: '2026-11-01' }))
    const model = library(BOOKS, open, [session('r1', '2026-11-24', 120), session('r2', '2026-11-24', 80), session('r3', '2026-11-24', 60)])
    const plots = new Map<string, string>()
    for (const night of nights(NIGHT, 200)) {
      const dream = dreamFor({ model, night, notes: [quote], seriesOfWork }, words)
      if (dream.plot) plots.set(dream.plot, dream.text)
    }
    expect([...plots.keys()].sort()).toEqual([...DREAM_PLOTS].sort())
    expect(plots.get('quoteEcho')).toContain('“Some quote I liked a lot.”')
    expect(plots.get('seriesMarathon')).toContain('Farseer')
    expect(plots.get('pageChase')).toMatch(/page \d+ of Assassin’s Apprentice/i)
  })

  it('never use a quote saved after the night, or one too long to fit', () => {
    const later: Note = { id: 'q1', entryId: 'n1', kind: 'quote', text: 'Saved later.', createdAt: '2026-11-27T10:00:00Z', updatedAt: '' }
    const long: Note = { id: 'q2', entryId: 'n2', kind: 'quote', text: 'word '.repeat(60), createdAt: '2026-11-01T10:00:00Z', updatedAt: '' }
    for (const night of nights('2026-11-19', 8)) {
      const dream = dreamFor({ ...input(night), notes: [later, long] }, words)
      expect(dream.plot).not.toBe('quoteEcho')
    }
  })
})

describe('dream wording', () => {
  const slots = {
    titleA: 'TITLE_A',
    titleB: 'TITLE_B',
    authorA: 'AUTHOR_A',
    authorB: 'AUTHOR_B',
    thingA: 'a thing',
    thingB: 'another thing',
    placeA: 'a place',
    snack: 'a snack',
    page: 42,
    quote: 'A saved line.',
    series: 'SERIES',
    mash: 'MASH',
  }
  const texts = DREAM_PLOTS.flatMap((plot) => words.plots[plot].map((template) => template(slots)))

  it('never say that something made up comes from a book or happens in it', () => {
    for (const text of texts) {
      // "the line you saved from" is the one true "from": the saved quote is the reader's own.
      expect(text).not.toMatch(/(?<!saved )\b(from|out of|in|into|inside|like) (the )?(TITLE|SERIES)/)
      expect(text).not.toMatch(/straight out of|all the way from|like in|happens next/i)
    }
  })

  it('tell every plot as a dream', () => {
    for (const text of texts) expect(text).toMatch(/dream|asleep/i)
  })
})

describe('dream helpers', () => {
  it('squash two titles into one', () => {
    expect(mashTitles('Assassin’s Apprentice', 'The Hobbit')).toBe('Assassin’s Hobbit')
    expect(mashTitles('Dune', 'Emma')).toBe('Dune Emma')
    expect(mashTitles('Pride and Prejudice', 'The Hobbit')).toBe('Pride and Hobbit')
    expect(mashTitles('The Name of the Wind: The Kingkiller Chronicle', 'Pride and Prejudice')).toBe('The Name of Prejudice')
  })

  it('drop subtitles', () => {
    expect(shortTitle('Dune: Part one')).toBe('Dune')
    expect(shortTitle('Fool’s Errand - The Tawny Man')).toBe('Fool’s Errand')
    expect(shortTitle('Catch-22')).toBe('Catch-22')
  })

  it('know the latest finished dream: this morning once Zico is up, yesterday’s while he sleeps', () => {
    expect(lastDreamNight('2026-11-26', false)).toBe('2026-11-26')
    expect(lastDreamNight('2026-11-26', true)).toBe('2026-11-25')
  })

  it('dream on about one night in four, the same nights every time', () => {
    const all = nights('2020-01-01', 2000)
    const share = all.filter(dreamsOn).length / all.length
    expect(share).toBeGreaterThan(0.22)
    expect(share).toBeLessThan(0.28)
    expect(nights('2026-11-01', 30).filter(dreamsOn)).toEqual(['2026-11-02', '2026-11-06', '2026-11-19', '2026-11-24', '2026-11-29'])
  })

  it('list the nights Zico dreamt, from the first night after the first book', () => {
    expect(journalNights('2026-11-26', '2026-11-01')).toEqual(['2026-11-24', '2026-11-19', '2026-11-06', '2026-11-02'])
    expect(journalNights('2026-11-26', '2026-11-20')).toEqual(['2026-11-24'])
    expect(journalNights('2026-11-26', '2026-11-25')).toEqual([])
    // An empty library still dreams, on the nights he dreams.
    expect(journalNights('2026-11-24', undefined)).toEqual(['2026-11-24'])
    expect(journalNights('2026-11-26', undefined)).toEqual([])
  })

  it('keep at most 30 dreams from at most 120 nights back', () => {
    expect(journalNights('2026-11-26', '2020-01-01')).toHaveLength(30)
    expect(journalNights('2026-11-26', '2020-01-01', { max: 1000 }).at(-1)! >= '2026-07-29').toBe(true)
  })

  it('add the night the demo switch asks for', () => {
    expect(journalNights('2026-11-26', '2026-11-20', { always: '2026-11-26' })).toEqual(['2026-11-26', '2026-11-24'])
  })

  it('tell the dream in the morning, from 06:00 until noon', () => {
    const at = (time: string) => isDreamMorning(new Date(`2026-11-26T${time}Z`), 'UTC')
    expect(at('05:59:00')).toBe(false)
    expect(at('06:00:00')).toBe(true)
    expect(at('11:59:00')).toBe(true)
    expect(at('12:00:00')).toBe(false)
    expect(isDreamMorning(new Date('2026-11-26T07:30:00Z'), 'Europe/Copenhagen')).toBe(true)
  })
})
