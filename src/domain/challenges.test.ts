import {
  allChallengeProgress,
  challengeProgress,
  checkChallenge,
  criteriaKeys,
  normaliseChallenge,
  rereadIds,
  seasonOf,
  TEMPLATE_IDS,
  templateDraft,
  windowFor,
  windowKindOf,
  withoutCriterion,
  type Challenge,
  type ChallengeTask,
} from './challenges'
import { buildStatsModel } from './stats'
import type { Author, Category, Edition, LibraryEntry, Read, Work } from './types'

interface BookSpec {
  key: string
  pages?: number
  language?: string
  original?: string
  year?: number
  country?: string
  author?: string
  genre?: 'fantasy' | 'memoir'
  owned?: boolean
  format?: Edition['format']
  /** Dates finished; several make rereads. */
  finished?: string[]
  dnf?: string
}

const categories: Category[] = [
  { id: 'cat-fantasy', name: 'Fantasy', kind: 'genre', isFiction: true },
  { id: 'cat-memoir', name: 'Memoir', kind: 'genre', isFiction: false },
]

function model(specs: BookSpec[]) {
  const works: Work[] = []
  const editions: Edition[] = []
  const authors = new Map<string, Author>()
  const entries: LibraryEntry[] = []
  const reads: Read[] = []
  for (const b of specs) {
    const authorName = b.author ?? `author-${b.key}`
    if (!authors.has(authorName)) authors.set(authorName, { id: `a-${authorName}`, name: authorName, country: b.country, overrides: {} })
    works.push({ id: `w-${b.key}`, title: b.key, authorIds: [`a-${authorName}`], subjects: [], firstPublishYear: b.year, originalLanguage: b.original })
    editions.push({ id: `e-${b.key}`, workId: `w-${b.key}`, title: b.key, pageCount: b.pages, language: b.language, format: b.format, borrowed: {}, overrides: {} })
    entries.push({
      id: `entry-${b.key}`,
      editionId: `e-${b.key}`,
      status: b.dnf ? 'dnf' : 'finished',
      addedAt: '2025-01-01T00:00:00Z',
      statusChangedAt: '2025-01-01T00:00:00Z',
      categoryIds: b.genre ? [`cat-${b.genre}`] : [],
      favourite: false,
      owned: b.owned,
    })
    for (const [i, date] of (b.finished ?? []).entries())
      reads.push({ id: `r-${b.key}-${i}`, entryId: `entry-${b.key}`, startedOn: date, endedOn: date, outcome: 'finished' })
    if (b.dnf) reads.push({ id: `r-${b.key}-dnf`, entryId: `entry-${b.key}`, startedOn: b.dnf, endedOn: b.dnf, outcome: 'dnf', stoppedAtPage: 10 })
  }
  return buildStatsModel({ entries, editions, works, authors: [...authors.values()], reads, sessions: [], categories })
}

let taskId = 0
const books = (count: number, criteria: Extract<ChallengeTask, { kind: 'books' }>['criteria'] = {}, distinct?: 'book' | 'author' | 'genre' | 'language' | 'country'): ChallengeTask => ({
  id: `t${++taskId}`,
  kind: 'books',
  count,
  criteria,
  distinct,
})

const challenge = (tasks: ChallengeTask[], window: { from?: string; to?: string } = { from: '2026-01-01', to: '2026-12-31' }): Challenge => ({
  id: 'c1',
  name: 'Test',
  icon: 'trophy',
  colour: 'gold',
  ...window,
  tasks,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const library = model([
  { key: 'big', pages: 720, language: 'eng', year: 1869, country: 'RU', original: 'rus', owned: true, genre: 'fantasy', finished: ['2026-02-10'] },
  { key: 'small', pages: 120, language: 'dan', year: 2025, country: 'DK', author: 'Ditlevsen', genre: 'memoir', format: 'paperback', finished: ['2026-03-05'] },
  { key: 'small2', pages: 150, language: 'dan', year: 1967, country: 'DK', author: 'Ditlevsen', genre: 'memoir', finished: ['2026-04-01'] },
  { key: 'mid', pages: 320, language: 'dan', year: 2021, country: 'GB', original: 'eng', genre: 'fantasy', finished: ['2025-06-01', '2026-05-20'] },
  { key: 'nopages', language: 'eng', country: 'US', finished: ['2026-06-01'] },
  { key: 'last-year', pages: 300, language: 'eng', country: 'SE', finished: ['2025-12-31'] },
  { key: 'dropped', pages: 900, language: 'eng', country: 'FR', dnf: '2026-03-01' },
])

const TODAY = '2026-07-01'
const run = (tasks: ChallengeTask[], window?: { from?: string; to?: string }, today = TODAY) => challengeProgress(challenge(tasks, window), library, today)

describe('reading challenge progress', () => {
  it('counts finished books in the window only, never DNFs', () => {
    const p = run([books(10)])
    expect(p.tasks[0]!.value).toBe(5)
    expect(p.tasks[0]!.books.map((b) => b.book.title)).toEqual(['big', 'small', 'small2', 'mid', 'nopages'])
    // No window: everything finished, a reread of the same work counting once.
    expect(run([books(10)], {}).tasks[0]!.value).toBe(6)
  })

  it('completes a task on the day its count was reached, and the challenge when every task is done', () => {
    const p = run([books(2, { languages: ['dan'] }), books(1, { minPages: 600 })])
    expect(p.tasks.map((t) => [t.done, t.doneOn])).toEqual([
      [true, '2026-04-01'],
      [true, '2026-02-10'],
    ])
    expect(p).toMatchObject({ state: 'complete', completedOn: '2026-04-01', tasksDone: 2, share: 1 })
  })

  it('applies each rule, and books missing the data a rule needs never count', () => {
    const titles = (criteria: Parameters<typeof books>[1], window?: { from?: string; to?: string }) => run([books(10, criteria)], window).tasks[0]!.books.map((b) => b.book.title)
    expect(titles({ minPages: 600 })).toEqual(['big'])
    expect(titles({ maxPages: 150 })).toEqual(['small', 'small2'])
    expect(titles({ minPages: 100, maxPages: 10_000 })).not.toContain('nopages')
    expect(titles({ languages: ['dan'] })).toEqual(['small', 'small2', 'mid'])
    expect(titles({ countries: ['DK'] })).toEqual(['small', 'small2'])
    expect(titles({ authors: ['a-Ditlevsen'] })).toEqual(['small', 'small2'])
    expect(titles({ translated: true })).toEqual(['big', 'mid'])
    expect(titles({ publishedTo: 1950 })).toEqual(['big'])
    expect(titles({ publishedFrom: 2020 })).toEqual(['small', 'mid'])
    expect(titles({ genres: ['cat-fantasy'] })).toEqual(['big', 'mid'])
    expect(titles({ fiction: false })).toEqual(['small', 'small2'])
    expect(titles({ fiction: true })).toEqual(['big', 'mid'])
    expect(titles({ owned: true })).toEqual(['big'])
    expect(titles({ formats: ['paperback'] })).toEqual(['small'])
    expect(titles({ reread: true })).toEqual(['mid'])
    expect(titles({ reread: false })).toEqual(['big', 'small', 'small2', 'nopages'])
    // Rules combine: Danish and under 130 pages.
    expect(titles({ languages: ['dan'], maxPages: 130 })).toEqual(['small'])
  })

  it('checks list membership through the context', () => {
    const c = challenge([books(5, { listId: 'club' })])
    const listEntries = new Map([['club', new Set(['entry-small2', 'entry-big'])]])
    expect(challengeProgress(c, library, TODAY, { listEntries }).tasks[0]!.books.map((b) => b.book.title)).toEqual(['big', 'small2'])
    expect(challengeProgress(c, library, TODAY).tasks[0]!.value).toBe(0)
  })

  it('counts different authors, countries, languages or genres', () => {
    const value = (distinct: 'author' | 'country' | 'language' | 'genre') => run([books(10, {}, distinct)]).tasks[0]!.value
    expect(value('author')).toBe(4)
    expect(value('country')).toBe(4)
    expect(value('language')).toBe(2)
    expect(value('genre')).toBe(2)
    // The book that brought nothing new is not listed.
    expect(run([books(10, {}, 'country')]).tasks[0]!.books.map((b) => b.book.title)).toEqual(['big', 'small', 'mid', 'nopages'])
    const three = run([books(3, {}, 'country')]).tasks[0]!
    expect(three).toMatchObject({ value: 3, done: true, doneOn: '2026-05-20' })
  })

  it('finds rereads by work and date', () => {
    expect([...rereadIds(library)]).toEqual(['r-mid-1'])
  })

  it('ticks manual tasks by their stored date', () => {
    const manual: ChallengeTask = { id: 'm', kind: 'manual', label: 'Go to a reading', doneOn: '2026-06-15' }
    const open: ChallengeTask = { id: 'o', kind: 'manual', label: 'Start a book club' }
    expect(run([books(1), manual])).toMatchObject({ state: 'complete', completedOn: '2026-06-15' })
    const p = run([books(1), open])
    expect(p).toMatchObject({ state: 'active', tasksDone: 1, share: 0.5 })
  })

  it('is upcoming before its start, active with days left, and ended once the window has passed', () => {
    expect(run([books(50)], { from: '2026-09-01', to: '2026-11-30' }).state).toBe('upcoming')
    expect(run([books(50)], { from: '2026-06-01', to: '2026-07-10' })).toMatchObject({ state: 'active', daysLeft: 10 })
    expect(run([books(50)], { from: '2026-06-01', to: '2026-07-01' }).daysLeft).toBe(1)
    expect(run([books(50)], { from: '2026-01-01', to: '2026-06-30' }).state).toBe('ended')
    expect(run([books(50)], { from: '2026-01-01' })).toMatchObject({ state: 'active', daysLeft: undefined })
    // A challenge completed in its window stays complete after it ends.
    expect(run([books(1)], { from: '2026-01-01', to: '2026-03-01' }).state).toBe('complete')
  })

  it('an empty challenge is never complete', () => {
    expect(run([]).state).toBe('active')
  })

  it('sorts active first (ending soonest), then upcoming, badges (newest first) and ended', () => {
    const make = (id: string, tasks: ChallengeTask[], from: string, to: string): Challenge => ({ ...challenge(tasks, { from, to }), id })
    const list = allChallengeProgress(
      [
        make('ended', [books(50)], '2026-01-01', '2026-03-01'),
        make('badge-old', [books(1)], '2026-01-01', '2026-02-28'),
        make('active-late', [books(50)], '2026-01-01', '2026-12-31'),
        make('upcoming', [books(1)], '2026-08-01', '2026-08-31'),
        make('badge-new', [books(3)], '2026-01-01', '2026-12-31'),
        make('active-soon', [books(50)], '2026-06-01', '2026-07-31'),
      ],
      library,
      TODAY,
    )
    expect(list.map((p) => p.challenge.id)).toEqual(['active-soon', 'active-late', 'upcoming', 'badge-new', 'badge-old', 'ended'])
  })
})

describe('challenge windows', () => {
  it('knows the meteorological seasons, winter spanning the new year', () => {
    expect(seasonOf('2026-12-04')).toEqual({ season: 'winter', from: '2026-12-01', to: '2027-02-28' })
    expect(seasonOf('2028-01-15')).toEqual({ season: 'winter', from: '2027-12-01', to: '2028-02-29' })
    expect(seasonOf('2026-04-30')).toEqual({ season: 'spring', from: '2026-03-01', to: '2026-05-31' })
    expect(seasonOf('2026-08-31').season).toBe('summer')
    expect(seasonOf('2026-09-01')).toEqual({ season: 'autumn', from: '2026-09-01', to: '2026-11-30' })
  })

  it('builds windows and recognises them again', () => {
    expect(windowFor('year', '2026-12-04')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(windowFor('month', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(windowFor('open', '2026-02-10')).toEqual({ from: '2026-02-10' })
    for (const kind of ['year', 'season', 'month', 'open'] as const) expect(windowKindOf(windowFor(kind, '2026-05-05'), '2026-05-05')).toBe(kind)
    expect(windowKindOf({ from: '2026-03-03', to: '2026-04-04' }, '2026-05-05')).toBe('custom')
    expect(windowKindOf({ from: '2026-03-03' }, '2026-05-05')).toBe('custom')
  })
})

describe('ready-made challenges', () => {
  it.each(TEMPLATE_IDS)('%s is valid on any day', (id) => {
    for (const today of ['2026-01-01', '2026-06-15', '2026-12-31']) {
      const draft = templateDraft(id, today, Array.from({ length: 9 }, (_, i) => `Task ${i + 1}`))
      expect(draft.template).toBe(id)
      expect(checkChallenge({ ...draft, name: 'x', tasks: draft.tasks.map((t, i) => ({ ...t, id: String(i) })) as ChallengeTask[] })).toBeUndefined()
      expect(!draft.from || !draft.to || draft.from <= today).toBe(true)
      expect(!draft.to || draft.to >= today).toBe(true)
    }
  })

  it('names the variety tasks from the labels, in order', () => {
    const draft = templateDraft('variety', '2026-12-04', ['Big', 'Small'])
    expect(draft.tasks.slice(0, 3).map((t) => t.label)).toEqual(['Big', 'Small', undefined])
    expect(draft.tasks.at(-1)).toMatchObject({ kind: 'manual' })
  })
})

describe('editing challenges', () => {
  it('lists and removes rules, pages and published as pairs', () => {
    const c = { minPages: 100, maxPages: 200, languages: ['dan'], publishedTo: 1950, reread: false }
    expect(criteriaKeys(c)).toEqual(['languages', 'pages', 'published', 'reread'])
    expect(withoutCriterion(c, 'pages')).toEqual({ languages: ['dan'], publishedTo: 1950, reread: false })
    expect(criteriaKeys(withoutCriterion(c, 'reread'))).toEqual(['languages', 'pages', 'published'])
  })

  it('reports what stops a challenge from being saved', () => {
    const base = challenge([books(1)])
    expect(checkChallenge(base)).toBeUndefined()
    expect(checkChallenge({ ...base, name: ' ' })).toBe('name')
    expect(checkChallenge({ ...base, tasks: [] })).toBe('tasks')
    expect(checkChallenge({ ...base, from: '2026-05-01', to: '2026-04-01' })).toBe('dates')
    expect(checkChallenge({ ...base, tasks: [{ id: 'm', kind: 'manual', label: '' }] })).toBe('taskLabel')
    expect(checkChallenge({ ...base, tasks: [books(0)] })).toBe('count')
    expect(checkChallenge({ ...base, tasks: [books(1.5)] })).toBe('count')
    expect(checkChallenge({ ...base, tasks: [books(1, { languages: [] })] })).toBe('emptyRule')
    expect(checkChallenge({ ...base, tasks: [books(1, { listId: '' })] })).toBe('emptyRule')
  })

  it('drops unknown icons, colours and tasks from stored challenges', () => {
    const odd = { ...challenge([books(1), { id: 'x', kind: 'weird' } as unknown as ChallengeTask]), icon: 'nope', colour: 'plaid' } as unknown as Challenge
    expect(normaliseChallenge(odd)).toMatchObject({ icon: 'trophy', colour: 'gold' })
    expect(normaliseChallenge(odd).tasks).toHaveLength(1)
  })
})
