import type { Note } from '../types'
import { monthOf, monthsBetween, weekdayOf } from './calendar'
import { newVsReturningAuthors } from './content'
import { stackHeight } from './library'
import type { StatsModel } from './model'
import type { Period } from './period'
import { finishedReads } from './totals'
import { yearBook, yearInReview, type YearBook, type YearInReview } from './yearInReview'

/** When in the day most pages were read, by the hour each session started. */
export type ReaderType = 'earlyBird' | 'daytime' | 'evening' | 'nightOwl'

/** The hours of each reader type, as [from, to) on the local clock; night owls wrap past midnight. */
export const READER_TYPE_HOURS: Record<ReaderType, [number, number]> = {
  earlyBird: [5, 11],
  daytime: [11, 17],
  evening: [17, 22],
  nightOwl: [22, 5],
}

export function readerTypeOf(hour: number): ReaderType {
  if (hour >= 5 && hour < 11) return 'earlyBird'
  if (hour >= 11 && hour < 17) return 'daytime'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'nightOwl'
}

export interface WrappedQuote {
  noteId: string
  text: string
  page?: number
  entryId: string
  title: string
  authors: string[]
}

export interface Wrapped extends YearInReview {
  /** The year's finished reads, in the order they were finished. */
  finished: YearBook[]
  /** Books finished the year before, for a comparison (0 when there were none). */
  previousBooks: number
  /** Pages and books for each month of the year, January first. */
  months: { month: string; pages: number; books: number }[]
  /** The month with the most pages; the earliest wins a tie. Undefined without pages. */
  busiestMonth?: { month: string; pages: number }
  /** The single day with the most pages. */
  biggestDay?: { date: string; pages: number }
  /** When in the day the reader read most, from logged sessions. Undefined without sessions. */
  readerType?: ReaderType
  /** Share of the logged pages read in the reader type's hours, 0 to 1. */
  readerTypeShare?: number
  /** Weekday with the most logged pages (0 = Monday). */
  favouriteWeekday?: number
  /** The year's pages stacked as paper. */
  stack: ReturnType<typeof stackHeight>
  /** Authors read this year who were never finished in an earlier year. */
  newAuthors: number
  /** Quotes saved this year, or on books finished this year. */
  quotes: number
  /** The quote Zico reads out: from the best-rated book, the newest one on a tie. */
  quote?: WrappedQuote
}

/**
 * Zico's Wrapped (design doc, Zico's Wrapped): the year in review plus the
 * extras the story shows, such as the reader type, the busiest month and a
 * saved quote. `notes` are all notes; only quotes are used.
 */
export function wrapped(model: StatsModel, year: number, notes: readonly Note[]): Wrapped {
  const review = yearInReview(model, year)
  const period: Period = { from: `${year}-01-01`, to: `${year}-12-31` }

  const byMonth = new Map(monthsBetween(period.from!, period.to!).map((m) => [m, { month: m, pages: 0, books: 0 }]))
  for (const r of finishedReads(model, period)) byMonth.get(monthOf(r.endedOn!))!.books += 1
  for (const [date, pages] of model.pagesByDate) {
    const month = byMonth.get(monthOf(date))
    if (month) month.pages += pages
  }
  const months = [...byMonth.values()]
  const busiest = months.reduce<(typeof months)[number] | undefined>((best, m) => (m.pages > (best?.pages ?? 0) ? m : best), undefined)

  let biggestDay: Wrapped['biggestDay']
  for (const [date, pages] of model.pagesByDate) {
    if (date < period.from! || date > period.to! || pages <= 0) continue
    if (!biggestDay || pages > biggestDay.pages || (pages === biggestDay.pages && date < biggestDay.date)) biggestDay = { date, pages }
  }

  const byType = new Map<ReaderType, number>()
  const weekdays = Array<number>(7).fill(0)
  let logged = 0
  for (const s of model.sessions) {
    if (s.date < period.from! || s.date > period.to! || s.pagesRead <= 0) continue
    const type = readerTypeOf(s.hour)
    byType.set(type, (byType.get(type) ?? 0) + s.pagesRead)
    weekdays[weekdayOf(s.date)]! += s.pagesRead
    logged += s.pagesRead
  }
  const order: ReaderType[] = ['earlyBird', 'daytime', 'evening', 'nightOwl']
  const readerType = logged ? order.reduce((best, type) => ((byType.get(type) ?? 0) > (byType.get(best) ?? 0) ? type : best)) : undefined
  const topWeekday = logged ? weekdays.reduce((best, pages, i) => (pages > weekdays[best]! ? i : best), 0) : undefined

  const newAuthors = newVsReturningAuthors(model, period).new

  const finishedThisYear = new Set(finishedReads(model, period).map((r) => r.book.entry.id))
  const bookByEntry = new Map(model.books.map((b) => [b.entry.id, b]))
  const quotes = notes
    .filter((n) => n.kind === 'quote' && n.text.trim() && bookByEntry.has(n.entryId))
    .filter((n) => n.createdAt.slice(0, 4) === String(year) || finishedThisYear.has(n.entryId))
  const rating = (n: Note) => bookByEntry.get(n.entryId)!.entry.rating ?? 0
  const picked = [...quotes].sort((a, b) => rating(b) - rating(a) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))[0]
  const quoteBook = picked && bookByEntry.get(picked.entryId)!

  return {
    ...review,
    finished: finishedReads(model, period)
      .map(yearBook)
      .sort((a, b) => a.endedOn.localeCompare(b.endedOn)),
    previousBooks: yearInReview(model, year - 1).books,
    months,
    busiestMonth: busiest && { month: busiest.month, pages: busiest.pages },
    biggestDay,
    readerType,
    readerTypeShare: readerType ? (byType.get(readerType) ?? 0) / logged : undefined,
    favouriteWeekday: topWeekday,
    stack: stackHeight(review.pages),
    newAuthors,
    quotes: quotes.length,
    quote: picked && quoteBook && {
      noteId: picked.id,
      text: picked.text.trim(),
      page: picked.page,
      entryId: picked.entryId,
      title: quoteBook.title,
      authors: quoteBook.authors.map((a) => a.name),
    },
  }
}
