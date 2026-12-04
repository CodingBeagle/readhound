/**
 * Reading challenges (design doc, Reading challenges): a named goal with a
 * time window and one or more tasks. A "books" task counts finished books
 * that match its rules (genre, language, pages, author country…); a "manual"
 * task is a checklist item the reader ticks off. A challenge is complete,
 * and earns its badge, when every task is done.
 *
 * Like achievements, progress is worked out from the data each time, so
 * edits, imports and deleted reads keep it right. Only the challenge itself
 * and the ticks of manual tasks are stored.
 */
import type { StatBook, StatRead, StatsModel } from './stats/model'
import type { EditionFormat } from './types'

// ---------- Stored shape ----------

export const CHALLENGE_ICONS = [
  'trophy',
  'book',
  'globe',
  'mountain',
  'feather',
  'landmark',
  'languages',
  'compass',
  'snowflake',
  'sun',
  'leaf',
  'flower',
  'heart',
  'star',
  'flame',
  'coffee',
  'moon',
  'library',
] as const
export type ChallengeIcon = (typeof CHALLENGE_ICONS)[number]

export const CHALLENGE_COLOURS = ['gold', 'rose', 'violet', 'sky', 'teal', 'lime', 'orange', 'slate'] as const
export type ChallengeColour = (typeof CHALLENGE_COLOURS)[number]

/** What a books task counts: books, or different authors, genres, languages or author countries. */
export const DISTINCT_BY = ['book', 'author', 'genre', 'language', 'country'] as const
export type DistinctBy = (typeof DISTINCT_BY)[number]

/**
 * Rules a finished book must meet to count. Every rule that is set must
 * hold; a rule with several values ("Danish or Swedish") needs any one of
 * them. A book without the data a rule asks for (no page count, no
 * language) doesn't count, so the reader can fix the book's details.
 */
export interface ChallengeCriteria {
  /** Genre category ids. */
  genres?: string[]
  /** true = fiction only, false = non-fiction only (from the genres' flags). */
  fiction?: boolean
  /** Edition languages, ISO 639-2/B ("dan", "eng"). */
  languages?: string[]
  /** Countries of any of the authors, ISO 3166-1 alpha-2 ("DK"). */
  countries?: string[]
  /** Author ids. */
  authors?: string[]
  /** Read in translation: the edition's language differs from the original. */
  translated?: boolean
  /** Pages, inclusive. */
  minPages?: number
  maxPages?: number
  /** First publication year, inclusive. */
  publishedFrom?: number
  publishedTo?: number
  /** Only books the reader owns. */
  owned?: boolean
  /** Edition formats. */
  formats?: EditionFormat[]
  /** On this list. */
  listId?: string
  /** true = rereads only, false = first reads only. */
  reread?: boolean
}

export const CRITERIA_KEYS = [
  'genres',
  'fiction',
  'languages',
  'countries',
  'authors',
  'translated',
  'pages',
  'published',
  'owned',
  'formats',
  'listId',
  'reread',
] as const
/** One editable rule; pages and published each cover a min/max pair. */
export type CriterionKey = (typeof CRITERIA_KEYS)[number]

export interface BooksTask {
  id: string
  kind: 'books'
  /** Optional title; without one the screen describes the rules. */
  label?: string
  /** How many books (or different authors, genres…) it takes. */
  count: number
  distinct?: DistinctBy
  criteria: ChallengeCriteria
}

export interface ManualTask {
  id: string
  kind: 'manual'
  label: string
  /** Date it was ticked off; absent while open. */
  doneOn?: string
}

export type ChallengeTask = BooksTask | ManualTask

export interface Challenge {
  id: string
  name: string
  description?: string
  icon: ChallengeIcon
  colour: ChallengeColour
  /** First day books count (local date). Absent: no start. */
  from?: string
  /** Last day books count (local date). Absent: no end. */
  to?: string
  tasks: ChallengeTask[]
  /** The ready-made challenge it started from, if any. */
  template?: string
  createdAt: string
  updatedAt: string
}

// ---------- Progress ----------

export type ChallengeState = 'upcoming' | 'active' | 'complete' | 'ended'

export interface TaskProgress {
  task: ChallengeTask
  /** Books (or distinct keys) counted so far, capped at the target for display. */
  value: number
  target: number
  done: boolean
  doneOn?: string
  /** The books that counted, in the order they were finished. */
  books: { book: StatBook; endedOn: string }[]
}

export interface ChallengeProgress {
  challenge: Challenge
  tasks: TaskProgress[]
  tasksDone: number
  /** Share of the way, 0–1, counting each task's partial progress. */
  share: number
  state: ChallengeState
  /** The day the last task was done, when complete. */
  completedOn?: string
  /** Days left in the window, when active and it has an end. */
  daysLeft?: number
}

export interface ChallengeContext {
  /** Entry ids on each list, for the list rule. */
  listEntries?: ReadonlyMap<string, ReadonlySet<string>>
}

type FinishedRead = StatRead & { endedOn: string }

const inWindow = (date: string, c: Pick<Challenge, 'from' | 'to'>) => (!c.from || date >= c.from) && (!c.to || date <= c.to)

/** Read ids that are rereads: the same work was finished before (earlier date, or the same date and listed first). */
export function rereadIds(model: StatsModel): Set<string> {
  const finished = model.reads.filter((r): r is FinishedRead => r.outcome === 'finished' && !!r.endedOn).sort(byEnded)
  const seen = new Set<string>()
  const out = new Set<string>()
  for (const r of finished) {
    if (seen.has(r.book.workId)) out.add(r.id)
    seen.add(r.book.workId)
  }
  return out
}

const byEnded = (a: FinishedRead, b: FinishedRead) => a.endedOn.localeCompare(b.endedOn) || a.startedOn.localeCompare(b.startedOn) || a.id.localeCompare(b.id)

/** Whether a finished read meets every rule. */
export function matchesCriteria(read: StatRead, criteria: ChallengeCriteria, rereads: ReadonlySet<string>, context: ChallengeContext = {}): boolean {
  const book = read.book
  const c = criteria
  if (c.genres?.length && !book.genres.some((g) => c.genres!.includes(g.id))) return false
  if (c.fiction !== undefined && book.isFiction !== c.fiction) return false
  if (c.languages?.length && (!book.language || !c.languages.includes(book.language))) return false
  if (c.countries?.length && !book.authors.some((a) => a.country && c.countries!.includes(a.country))) return false
  if (c.authors?.length && !book.authors.some((a) => c.authors!.includes(a.id))) return false
  if (c.translated && !(book.originalLanguage && book.language && book.originalLanguage !== book.language)) return false
  if (c.minPages !== undefined && (book.pageCount === undefined || book.pageCount < c.minPages)) return false
  if (c.maxPages !== undefined && (book.pageCount === undefined || book.pageCount > c.maxPages)) return false
  if (c.publishedFrom !== undefined && (book.firstPublishYear === undefined || book.firstPublishYear < c.publishedFrom)) return false
  if (c.publishedTo !== undefined && (book.firstPublishYear === undefined || book.firstPublishYear > c.publishedTo)) return false
  if (c.owned && !book.entry.owned) return false
  if (c.formats?.length && (!book.edition.format || !c.formats.includes(book.edition.format))) return false
  if (c.listId && !context.listEntries?.get(c.listId)?.has(book.entry.id)) return false
  if (c.reread !== undefined && rereads.has(read.id) !== c.reread) return false
  return true
}

/** The keys a read adds for a "different …" task. */
function keysOf(read: StatRead, distinct: DistinctBy): string[] {
  const book = read.book
  switch (distinct) {
    case 'book':
      return [book.workId]
    case 'author':
      return book.authors.map((a) => a.id)
    case 'genre':
      return book.genres.map((g) => g.id)
    case 'language':
      return book.language ? [book.language] : []
    case 'country':
      return book.authors.flatMap((a) => (a.country ? [a.country] : []))
  }
}

function booksTaskProgress(task: BooksTask, challenge: Challenge, finished: readonly FinishedRead[], rereads: ReadonlySet<string>, context: ChallengeContext): TaskProgress {
  const target = Math.max(1, Math.round(task.count))
  const distinct = task.distinct ?? 'book'
  const seen = new Set<string>()
  const books: TaskProgress['books'] = []
  let doneOn: string | undefined
  for (const read of finished) {
    if (!inWindow(read.endedOn, challenge) || !matchesCriteria(read, task.criteria, rereads, context)) continue
    const fresh = keysOf(read, distinct).filter((k) => !seen.has(k))
    if (fresh.length === 0) continue
    for (const k of fresh) seen.add(k)
    books.push({ book: read.book, endedOn: read.endedOn })
    if (!doneOn && seen.size >= target) doneOn = read.endedOn
  }
  return { task, value: Math.min(seen.size, target), target, done: doneOn !== undefined, doneOn, books }
}

/** Progress of one challenge on `today`. */
export function challengeProgress(challenge: Challenge, model: StatsModel, today: string, context: ChallengeContext = {}, rereads = rereadIds(model)): ChallengeProgress {
  const finished = model.reads.filter((r): r is FinishedRead => r.outcome === 'finished' && !!r.endedOn).sort(byEnded)
  const tasks = challenge.tasks.map((task): TaskProgress => {
    if (task.kind === 'books') return booksTaskProgress(task, challenge, finished, rereads, context)
    return { task, value: task.doneOn ? 1 : 0, target: 1, done: !!task.doneOn, doneOn: task.doneOn, books: [] }
  })
  const tasksDone = tasks.filter((t) => t.done).length
  const complete = tasks.length > 0 && tasksDone === tasks.length
  const completedOn = complete ? tasks.map((t) => t.doneOn!).sort().at(-1) : undefined
  const share = tasks.length === 0 ? 0 : tasks.reduce((sum, t) => sum + t.value / t.target, 0) / tasks.length
  const state: ChallengeState = complete
    ? 'complete'
    : challenge.from && challenge.from > today
      ? 'upcoming'
      : challenge.to && challenge.to < today
        ? 'ended'
        : 'active'
  const daysLeft = state === 'active' && challenge.to ? daysUntil(today, challenge.to) + 1 : undefined
  return { challenge, tasks, tasksDone, share, state, completedOn, daysLeft }
}

function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

const STATE_ORDER: Record<ChallengeState, number> = { active: 0, upcoming: 1, complete: 2, ended: 3 }

/** Every challenge's progress: active ones first (ending soonest first), then upcoming, earned badges (newest first) and ended ones. */
export function allChallengeProgress(challenges: readonly Challenge[], model: StatsModel, today: string, context: ChallengeContext = {}): ChallengeProgress[] {
  const rereads = rereadIds(model)
  return challenges
    .map((c) => challengeProgress(c, model, today, context, rereads))
    .sort(
      (a, b) =>
        STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
        (a.state === 'complete' ? (b.completedOn ?? '').localeCompare(a.completedOn ?? '') : (a.challenge.to ?? '9999').localeCompare(b.challenge.to ?? '9999')) ||
        a.challenge.createdAt.localeCompare(b.challenge.createdAt),
    )
}

// ---------- Time windows ----------

export const WINDOW_KINDS = ['year', 'season', 'month', 'custom', 'open'] as const
export type WindowKind = (typeof WINDOW_KINDS)[number]

export type Season = 'winter' | 'spring' | 'summer' | 'autumn'

/** Meteorological seasons: winter is December to February, and so on. */
export function seasonOf(date: string): { season: Season; from: string; to: string } {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  if (month === 12) return { season: 'winter', from: `${year}-12-01`, to: lastDayOfMonth(year + 1, 2) }
  if (month <= 2) return { season: 'winter', from: `${year - 1}-12-01`, to: lastDayOfMonth(year, 2) }
  if (month <= 5) return { season: 'spring', from: `${year}-03-01`, to: `${year}-05-31` }
  if (month <= 8) return { season: 'summer', from: `${year}-06-01`, to: `${year}-08-31` }
  return { season: 'autumn', from: `${year}-09-01`, to: `${year}-11-30` }
}

export function lastDayOfMonth(year: number, month: number): string {
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** The from/to dates of a window kind around `today`. Custom keeps what the reader typed; open starts today with no end. */
export function windowFor(kind: Exclude<WindowKind, 'custom'>, today: string): { from?: string; to?: string } {
  const year = today.slice(0, 4)
  switch (kind) {
    case 'year':
      return { from: `${year}-01-01`, to: `${year}-12-31` }
    case 'season': {
      const s = seasonOf(today)
      return { from: s.from, to: s.to }
    }
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: lastDayOfMonth(Number(year), Number(today.slice(5, 7))) }
    case 'open':
      return { from: today }
  }
}

/** Which window kind a stored from/to matches, for the editor. */
export function windowKindOf(window: { from?: string; to?: string }, today: string): WindowKind {
  for (const kind of ['year', 'season', 'month'] as const) {
    const w = windowFor(kind, today)
    if (w.from === window.from && w.to === window.to) return kind
  }
  if (!window.to) return window.from === undefined || window.from === today ? 'open' : 'custom'
  return 'custom'
}

// ---------- Ready-made challenges ----------

export const TEMPLATE_IDS = [
  'variety',
  'danishAuthors',
  'aroundTheWorld',
  'genreHopper',
  'doorstopper',
  'classics',
  'translated',
  'ownShelf',
  'quickReads',
  'season',
] as const
export type TemplateId = (typeof TEMPLATE_IDS)[number]

export interface ChallengeDraft {
  name: string
  description?: string
  icon: ChallengeIcon
  colour: ChallengeColour
  from?: string
  to?: string
  tasks: TaskDraft[]
  template?: string
}

/** A task being edited; new ones have no id yet. */
export type TaskDraft = (Omit<BooksTask, 'id'> | Omit<ManualTask, 'id'>) & { id?: string }

const SEASON_ICON: Record<Season, ChallengeIcon> = { winter: 'snowflake', spring: 'flower', summer: 'sun', autumn: 'leaf' }

const books = (count: number, criteria: ChallengeCriteria, extra: Partial<BooksTask> = {}): Omit<BooksTask, 'id'> => ({ kind: 'books', count, criteria, ...extra })

/**
 * A ready-made challenge for `today`, before its name and copy are added by
 * the screen (they live in the string table under the template id, with
 * `labels` naming the tasks in order). The reader can change any of it
 * before saving.
 */
export function templateDraft(id: TemplateId, today: string, labels: readonly string[] = []): Omit<ChallengeDraft, 'name' | 'description'> {
  const draft = templateShape(id, today)
  return { ...draft, template: id, tasks: draft.tasks.map((task, i) => (labels[i] ? { ...task, label: labels[i] } : task)) }
}

function templateShape(id: TemplateId, today: string): Omit<ChallengeDraft, 'name' | 'description'> {
  const year = Number(today.slice(0, 4))
  const thisYear = windowFor('year', today)
  switch (id) {
    case 'variety':
      return {
        icon: 'compass',
        colour: 'violet',
        ...thisYear,
        tasks: [
          books(1, { minPages: 600 }),
          books(1, { maxPages: 200 }),
          books(1, { publishedTo: 1950 }),
          books(1, { publishedFrom: year - 1 }),
          books(1, { translated: true }),
          books(1, { fiction: false }),
          books(1, { owned: true }),
          books(1, { reread: true }),
          { kind: 'manual', label: '' },
        ],
      }
    case 'danishAuthors':
      return { icon: 'heart', colour: 'rose', ...thisYear, tasks: [books(3, { countries: ['DK'] })] }
    case 'aroundTheWorld':
      return { icon: 'globe', colour: 'sky', ...thisYear, tasks: [books(5, {}, { distinct: 'country' })] }
    case 'genreHopper':
      return { icon: 'compass', colour: 'teal', ...thisYear, tasks: [books(6, {}, { distinct: 'genre' })] }
    case 'doorstopper':
      return { icon: 'mountain', colour: 'slate', ...windowFor('season', today), tasks: [books(1, { minPages: 600 })] }
    case 'classics':
      return { icon: 'landmark', colour: 'gold', ...thisYear, tasks: [books(4, { publishedTo: year - 100 })] }
    case 'translated':
      return { icon: 'languages', colour: 'orange', ...thisYear, tasks: [books(3, { translated: true })] }
    case 'ownShelf':
      return { icon: 'library', colour: 'lime', ...windowFor('season', today), tasks: [books(5, { owned: true })] }
    case 'quickReads':
      return { icon: 'feather', colour: 'teal', ...windowFor('month', today), tasks: [books(3, { maxPages: 200 })] }
    case 'season': {
      const s = seasonOf(today)
      return { icon: SEASON_ICON[s.season], colour: s.season === 'winter' ? 'sky' : s.season === 'summer' ? 'gold' : s.season === 'autumn' ? 'orange' : 'lime', from: s.from, to: s.to, tasks: [books(5, {})] }
    }
  }
}

// ---------- Editing helpers ----------

/** Which rules a criteria object has set, in display order. */
export function criteriaKeys(c: ChallengeCriteria): CriterionKey[] {
  const out: CriterionKey[] = []
  if (c.genres?.length) out.push('genres')
  if (c.fiction !== undefined) out.push('fiction')
  if (c.languages?.length) out.push('languages')
  if (c.countries?.length) out.push('countries')
  if (c.authors?.length) out.push('authors')
  if (c.translated) out.push('translated')
  if (c.minPages !== undefined || c.maxPages !== undefined) out.push('pages')
  if (c.publishedFrom !== undefined || c.publishedTo !== undefined) out.push('published')
  if (c.owned) out.push('owned')
  if (c.formats?.length) out.push('formats')
  if (c.listId) out.push('listId')
  if (c.reread !== undefined) out.push('reread')
  return out
}

/** Removes one rule from a criteria object. */
export function withoutCriterion(c: ChallengeCriteria, key: CriterionKey): ChallengeCriteria {
  const out = { ...c }
  if (key === 'pages') {
    delete out.minPages
    delete out.maxPages
  } else if (key === 'published') {
    delete out.publishedFrom
    delete out.publishedTo
  } else delete out[key]
  return out
}

/** A new rule's starting value. */
export function defaultCriterion(key: CriterionKey, today: string): ChallengeCriteria {
  switch (key) {
    case 'genres':
      return { genres: [] }
    case 'fiction':
      return { fiction: true }
    case 'languages':
      return { languages: [] }
    case 'countries':
      return { countries: [] }
    case 'authors':
      return { authors: [] }
    case 'translated':
      return { translated: true }
    case 'pages':
      return { minPages: 400 }
    case 'published':
      return { publishedTo: Number(today.slice(0, 4)) - 50 }
    case 'owned':
      return { owned: true }
    case 'formats':
      return { formats: [] }
    case 'listId':
      return { listId: '' }
    case 'reread':
      return { reread: true }
  }
}

/** Problems that stop a challenge from being saved, as string-table keys. */
export type ChallengeProblem = 'name' | 'tasks' | 'taskLabel' | 'count' | 'dates' | 'emptyRule'

export function checkChallenge(c: Pick<Challenge, 'name' | 'from' | 'to' | 'tasks'>): ChallengeProblem | undefined {
  if (!c.name.trim()) return 'name'
  if (c.tasks.length === 0) return 'tasks'
  if (c.from && c.to && c.from > c.to) return 'dates'
  for (const task of c.tasks) {
    if (task.kind === 'manual' && !task.label.trim()) return 'taskLabel'
    if (task.kind === 'books') {
      if (!Number.isInteger(task.count) || task.count < 1 || task.count > 1000) return 'count'
      const r = task.criteria
      if ((r.genres && !r.genres.length) || (r.languages && !r.languages.length) || (r.countries && !r.countries.length) || (r.authors && !r.authors.length) || (r.formats && !r.formats.length) || r.listId === '')
        return 'emptyRule'
    }
  }
  return undefined
}

/** Keeps only known values when reading a stored or imported challenge. */
export function normaliseChallenge(c: Challenge): Challenge {
  return {
    ...c,
    icon: (CHALLENGE_ICONS as readonly string[]).includes(c.icon) ? c.icon : 'trophy',
    colour: (CHALLENGE_COLOURS as readonly string[]).includes(c.colour) ? c.colour : 'gold',
    tasks: Array.isArray(c.tasks) ? c.tasks.filter((t) => t && (t.kind === 'books' || t.kind === 'manual')) : [],
  }
}
