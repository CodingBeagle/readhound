/**
 * Pages read today, this week, this month and this year (design doc, Pages
 * read), each next to the period before it, with the days or months and the
 * books behind the total. Counted from the same pages-per-date as every
 * other stat, so pages read before a book was added count on no day.
 */
import { addDays, daysBetween, monthsBetween, monthOf, weekdayOf, yearOf } from './calendar'
import type { StatBook, StatsModel } from './model'
import { unloggedPages } from './model'
import { inPeriod } from './period'
import { pagesRead } from './totals'

export const PAGE_WINDOWS = ['today', 'week', 'month', 'year'] as const
export type PageWindowKey = (typeof PAGE_WINDOWS)[number]

interface DateRange {
  from: string
  to: string
}

export interface PageWindow extends DateRange {
  key: PageWindowKey
  pages: number
  /** The period just before: yesterday, last week, last month, last year. */
  previous: DateRange & { pages: number }
}

/** Last day of the month holding `date`. */
const monthEnd = (date: string) => addDays(`${nextMonth(monthOf(date))}-01`, -1)

function nextMonth(month: string): string {
  const y = yearOf(month)
  const m = Number(month.slice(5, 7))
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** The calendar range of a window around `today`. Weeks run Monday to Sunday, like the weekly goal. */
export function windowRange(key: PageWindowKey, today: string): DateRange {
  if (key === 'today') return { from: today, to: today }
  if (key === 'week') {
    const monday = addDays(today, -weekdayOf(today))
    return { from: monday, to: addDays(monday, 6) }
  }
  if (key === 'month') return { from: `${monthOf(today)}-01`, to: monthEnd(today) }
  return { from: `${yearOf(today)}-01-01`, to: `${yearOf(today)}-12-31` }
}

/** The range right before `range`'s window: yesterday, last week, last month or last year. */
function previousRange(key: PageWindowKey, range: DateRange): DateRange {
  if (key === 'today' || key === 'week') {
    const length = daysBetween(range.from, range.to) + 1
    return { from: addDays(range.from, -length), to: addDays(range.to, -length) }
  }
  const dayBefore = addDays(range.from, -1)
  return windowRange(key, dayBefore)
}

/** Today, this week, this month and this year, in that order. */
export function pageWindows(model: StatsModel, today: string): PageWindow[] {
  return PAGE_WINDOWS.map((key) => {
    const range = windowRange(key, today)
    const previous = previousRange(key, range)
    return { key, ...range, pages: pagesRead(model, range), previous: { ...previous, pages: pagesRead(model, previous) } }
  })
}

export interface PagePoint {
  /** `YYYY-MM-DD` for a day, `YYYY-MM` for a month. */
  key: string
  pages: number
}

/** Pages per day of the range, or per month when the range is a whole year. */
export function pagesOverRange(model: StatsModel, range: DateRange, byMonth = false): PagePoint[] {
  if (byMonth) {
    const points = new Map(monthsBetween(range.from, range.to).map((m) => [m, 0]))
    for (const [date, pages] of model.pagesByDate) if (inPeriod(date, range)) points.set(monthOf(date), (points.get(monthOf(date)) ?? 0) + pages)
    return [...points].map(([key, pages]) => ({ key, pages }))
  }
  const days = daysBetween(range.from, range.to) + 1
  return Array.from({ length: days }, (_, i) => {
    const key = addDays(range.from, i)
    return { key, pages: model.pagesByDate.get(key) ?? 0 }
  })
}

export interface BookPages {
  book: StatBook
  pages: number
}

/**
 * The books behind the pages of a range, most pages first: logged sessions
 * by their local date, plus finished reads without sessions on their end
 * date. The parts add up to `pagesRead` for the same range.
 */
export function pagesByBook(model: StatsModel, range: DateRange): BookPages[] {
  const byEntry = new Map<string, BookPages>()
  const add = (book: StatBook, pages: number) => {
    const row = byEntry.get(book.entry.id)
    if (row) row.pages += pages
    else byEntry.set(book.entry.id, { book, pages })
  }
  for (const s of model.sessions) if (inPeriod(s.date, range)) add(s.book, s.pagesRead)
  for (const r of model.reads) if (inPeriod(r.endedOn, range) && unloggedPages(r) > 0) add(r.book, unloggedPages(r))
  return [...byEntry.values()].filter((row) => row.pages > 0).sort((a, b) => b.pages - a.pages || a.book.title.localeCompare(b.book.title))
}
