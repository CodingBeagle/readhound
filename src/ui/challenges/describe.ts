import { useLiveQuery } from 'dexie-react-hooks'

import { useServices } from '@/app/services'
import { effectiveAuthorName } from '@/domain/effective'
import type { BooksTask, Challenge, ChallengeCriteria, ChallengeProgress, ChallengeTask } from '@/domain/challenges'
import type { Category, List } from '@/domain/types'
import { t } from '@/i18n'

const c = t.challenges

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' })
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

export function languageName(code: string): string {
  try {
    return languageNames.of(code) ?? code
  } catch {
    return code
  }
}

export function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}

/** Names the rules refer to by id. */
export interface Lookups {
  genres: Category[]
  authors: { id: string; name: string }[]
  lists: List[]
  /** Languages of editions and countries of authors in the library, for the pickers. */
  languages: string[]
  countries: string[]
}

export function useLookups(): Lookups | undefined {
  const { db } = useServices()
  return useLiveQuery(async () => {
    const [categories, authors, lists, editions] = await Promise.all([db.categories.toArray(), db.authors.toArray(), db.lists.orderBy('sortOrder').toArray(), db.editions.toArray()])
    const languages = new Set<string>()
    for (const e of editions) {
      const lang = (e.overrides.language as string | undefined) ?? e.language
      if (lang) languages.add(lang)
    }
    const countries = new Set<string>()
    for (const a of authors) {
      const country = (a.overrides.country as string | undefined) ?? a.country
      if (country) countries.add(country)
    }
    return {
      genres: categories.filter((x) => x.kind === 'genre').sort((x, y) => x.name.localeCompare(y.name)),
      authors: authors.map((a) => ({ id: a.id, name: effectiveAuthorName(a) })).sort((x, y) => x.name.localeCompare(y.name)),
      lists,
      languages: [...languages],
      countries: [...countries],
    }
  }, [db])
}

const join = (names: readonly string[]) => (names.length <= 2 ? names.join(' or ') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`)

/** Short chips describing a task's rules, e.g. "600+ pages", "Danish". */
export function ruleChips(criteria: ChallengeCriteria, lookups?: Lookups): string[] {
  const r = criteria
  const out: string[] = []
  if (r.genres?.length) out.push(join(r.genres.map((id) => lookups?.genres.find((g) => g.id === id)?.name ?? '?')))
  if (r.fiction !== undefined) out.push(r.fiction ? c.chip.fiction : c.chip.nonFiction)
  if (r.languages?.length) out.push(join(r.languages.map(languageName)))
  if (r.countries?.length) out.push(c.chip.countriesOf(join(r.countries.map(countryName))))
  if (r.authors?.length) out.push(c.chip.byAuthors(join(r.authors.map((id) => lookups?.authors.find((a) => a.id === id)?.name ?? '?'))))
  if (r.translated) out.push(c.chip.translated)
  if (r.minPages !== undefined && r.maxPages !== undefined) out.push(c.chip.pageRange(r.minPages, r.maxPages))
  else if (r.minPages !== undefined) out.push(c.chip.minPages(r.minPages))
  else if (r.maxPages !== undefined) out.push(c.chip.maxPages(r.maxPages))
  if (r.publishedFrom !== undefined && r.publishedTo !== undefined) out.push(c.chip.publishedRange(r.publishedFrom, r.publishedTo))
  else if (r.publishedFrom !== undefined) out.push(c.chip.publishedFrom(r.publishedFrom))
  else if (r.publishedTo !== undefined) out.push(c.chip.publishedTo(r.publishedTo))
  if (r.owned) out.push(c.chip.owned)
  if (r.formats?.length) out.push(join(r.formats.map((f) => t.formats[f])))
  if (r.listId) out.push(c.chip.onList(lookups?.lists.find((l) => l.id === r.listId)?.name ?? '?'))
  if (r.reread !== undefined) out.push(r.reread ? c.chip.reread : c.chip.firstRead)
  return out
}

/** A books task's title: its own label, or "3 books" / "5 author countries". */
export function booksTaskTitle(task: BooksTask): string {
  if (task.label?.trim()) return task.label.trim()
  const distinct = task.distinct ?? 'book'
  return c.taskTitle(task.count, distinct === 'book' ? 'book' : c.distinctShort[distinct])
}

export function taskTitle(task: ChallengeTask): string {
  return task.kind === 'manual' ? task.label : booksTaskTitle(task)
}

export const dateLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "1 Jan 2026 – 31 Dec 2026", "No time limit" and so on. */
export function windowLabel(challenge: Pick<Challenge, 'from' | 'to'>): string {
  if (challenge.from && challenge.to) return c.window.range(dateLabel(challenge.from), dateLabel(challenge.to))
  if (challenge.from) return c.window.since(dateLabel(challenge.from))
  if (challenge.to) return c.window.until(dateLabel(challenge.to))
  return c.window.always
}

/** The line under a challenge's name: days left, start date, completion or end. */
export function stateLine(p: ChallengeProgress): string {
  if (p.state === 'complete') return c.completedOn(dateLabel(p.completedOn!))
  if (p.state === 'upcoming') return c.startsOn(dateLabel(p.challenge.from!))
  if (p.state === 'ended') return c.endedOn(dateLabel(p.challenge.to!))
  return p.daysLeft !== undefined ? c.daysLeft(p.daysLeft) : windowLabel(p.challenge)
}

/** "2 of 9 done", or "1 / 3" for a challenge that is a single books task. */
export function progressLine(p: ChallengeProgress): string {
  const only = p.tasks.length === 1 ? p.tasks[0]! : undefined
  if (only?.task.kind === 'books') return c.progress(only.value, only.target)
  return c.tasksDone(p.tasksDone, p.tasks.length)
}
